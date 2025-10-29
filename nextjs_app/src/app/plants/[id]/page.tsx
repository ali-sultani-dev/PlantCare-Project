'use client'

import { useState, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ImageIcon, Link2, Thermometer, Droplets, Sun, Leaf, Droplet, Send, Bot, RefreshCw, Trash2, Edit3, Upload, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import WateringScheduleList from "@/components/WateringScheduleList";
import { usePlants } from "@/hooks/usePlants";
import { useDevices } from "@/hooks/useDevices";
import { useDeviceReadings } from "@/hooks/useDeviceReadings";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Plant } from "@/types/plant";
import { chatWithAI } from "@/services/backendService";
import { DeviceHistoryEntry, TimeseriesDataPoint } from "@/services/deviceReadingsService";

export default function PlantDetailPage() {
  const { user, loading: authLoading } = useAuth();
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { plants, loading: plantsLoading, deletePlant, updatePlant } = usePlants();
  const { devices, loading: devicesLoading, connectToPlant } = useDevices();
  
  const [plant, setPlant] = useState<Plant | null>(null);
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  const [isChatModalOpen, setIsChatModalOpen] = useState(false);
  const [connectedDevice, setConnectedDevice] = useState<string | null>(null);
  const [waterDuration, setWaterDuration] = useState("30");
  const [chatMessage, setChatMessage] = useState("");
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'bot', message: string }>>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  // Edit form state
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editImage, setEditImage] = useState<string>("");
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [editScientificName, setEditScientificName] = useState("");
  const [editPlantFamily, setEditPlantFamily] = useState("");
  const [editOptimalTemperature, setEditOptimalTemperature] = useState("");
  const [editOptimalHumidity, setEditOptimalHumidity] = useState("");
  const [editOptimalLight, setEditOptimalLight] = useState("");
  const [editOptimalSoilMoisture, setEditOptimalSoilMoisture] = useState("");
  const [editWateringFrequency, setEditWateringFrequency] = useState("");
  const [editCareInstructions, setEditCareInstructions] = useState("");

  // Use device readings hook for connected device (only when device is connected)
  const { 
    telemetry, 
    deviceStatus,
    loading: readingsLoading, 
    error: readingsError, 
    lastUpdated,
    history,
    timeseries,
    controlPump,
    refresh
  } = useDeviceReadings({ 
    deviceId: connectedDevice || '', 
    autoRefresh: connectedDevice ? true : false, 
    refreshInterval: 30000 
  });

  const parseOptimalValue = (value?: string | null) => {
    if (!value) {
      return null;
    }

    const raw = value.trim();
    if (!raw) {
      return null;
    }

    const numericMatches = raw.match(/-?\d+(\.\d+)?/g) ?? [];
    const numericValues = numericMatches.map(match => Number(match)).filter(num => !Number.isNaN(num));

    let min: number | null = null;
    let max: number | null = null;
    if (numericValues.length >= 2) {
      min = numericValues[0];
      max = numericValues[1];
    } else if (numericValues.length === 1) {
      min = numericValues[0];
    }

    const unitMatch = raw.match(/(°[CF]|%|lux|fc|ppm|[a-zA-Z]+(?:\/[a-zA-Z%°]+)?)/g);
    const unit = unitMatch ? unitMatch[unitMatch.length - 1] : null;

    const lowerRaw = raw.toLowerCase();
    const preferredDirection = lowerRaw.includes('below') || lowerRaw.includes('under') || lowerRaw.includes('max')
      ? 'max'
      : lowerRaw.includes('above') || lowerRaw.includes('over') || lowerRaw.includes('min')
      ? 'min'
      : lowerRaw.includes('at least')
      ? 'min'
      : lowerRaw.includes('at most')
      ? 'max'
      : null;

    return {
      raw,
      values: numericValues,
      min,
      max,
      unit,
      preferredDirection,
    };
  };

  const optimalTargets = useMemo(() => {
    if (!plant) {
      return null;
    }

    return {
      temperature: parseOptimalValue(plant.optimal_temperature),
      humidity: parseOptimalValue(plant.optimal_humidity),
      light: parseOptimalValue(plant.optimal_light),
      soilMoisture: parseOptimalValue(plant.optimal_soil_moisture),
      wateringFrequency: plant.watering_frequency?.trim() || null,
    };
  }, [plant]);

  const weeklyHistorySummary = useMemo(() => {
    type MetricKey = 'temp_c' | 'humidity_pct' | 'light_pct' | 'soil_pct';
    type WeeklyMetricKey = 'temperature' | 'humidity' | 'light' | 'soilMoisture';
    type DayPeriod = 'day' | 'night';

    interface MetricAccumulator {
      sum: number;
      count: number;
      min: number;
      minAt: string;
      max: number;
      maxAt: string;
      firstValue: number;
      firstAt: string;
      lastValue: number;
      lastAt: string;
    }

    interface DayPeriodAccumulator {
      dateKey: string;
      period: DayPeriod;
      readingsCount: number;
      startTimestamp: string | null;
      endTimestamp: string | null;
      metrics: Partial<Record<MetricKey, MetricAccumulator>>;
      pump: {
        activations: number;
        lastStatus: boolean | null;
        lastActiveAt: string | null;
        activeSampleCount: number;
      };
    }

    type WeeklyMetricStats = {
      unit: string;
      average: number | null;
      min: { value: number; at: string } | null;
      max: { value: number; at: string } | null;
      change: number | null;
    };

    type DayPeriodMetricStats = {
      unit: string;
      average: number | null;
      min: { value: number; at: string } | null;
      max: { value: number; at: string } | null;
      change: number | null;
    };

    type DayPeriodReading = {
      date: string;
      period: DayPeriod;
      localTimeWindow: string;
      start: string | null;
      end: string | null;
      readingsCount: number;
      metrics: Partial<Record<WeeklyMetricKey, DayPeriodMetricStats>>;
      pumpEvents: {
        activations: number;
        activeSampleCount: number;
        lastActiveAt: string | null;
      };
      summaryText: string;
    };

    interface WeeklyHistorySummaryResult {
      rangeStart: string | null;
      rangeEnd: string | null;
      readingsCount: number;
      metrics: Partial<Record<WeeklyMetricKey, WeeklyMetricStats>>;
      pumpEvents: { count: number; activeSampleCount: number; lastActiveAt: string | null };
      summaryText: string;
      timeZone: string;
      dayNightReadings: DayPeriodReading[];
    }

    interface NormalizedSensorEntry {
      rawTimestamp: string;
      date: Date;
      dayKey: string;
      values: Partial<Record<MetricKey, number>>;
    }

    interface NormalizedPumpEntry {
      rawTimestamp: string;
      date: Date;
      dayKey: string;
      running: boolean;
    }

    const DAY_START_HOUR = 6;
    const NIGHT_START_HOUR = 18;
    const getPeriod = (date: Date): DayPeriod => {
      const hours = date.getHours();
      return hours >= DAY_START_HOUR && hours < NIGHT_START_HOUR ? 'day' : 'night';
    };

    const metricsConfig: Array<{ key: MetricKey; label: WeeklyMetricKey; unit: string }> = [
      { key: 'temp_c', label: 'temperature', unit: '°C' },
      { key: 'humidity_pct', label: 'humidity', unit: '%' },
      { key: 'light_pct', label: 'light', unit: '%' },
      { key: 'soil_pct', label: 'soilMoisture', unit: '%' },
    ];

    const metricDisplayNames: Record<WeeklyMetricKey, string> = {
      temperature: 'Temperature',
      humidity: 'Humidity',
      light: 'Light exposure',
      soilMoisture: 'Soil moisture',
    };

    const formatDateKey = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const oneDayMs = 24 * 60 * 60 * 1000;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayKeys = Array.from({ length: 7 }, (_, index) => {
      const dayDate = new Date(todayStart.getTime() - (6 - index) * oneDayMs);
      return formatDateKey(dayDate);
    });
    const dayKeySet = new Set(dayKeys);
    const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    const buildEmptyReadings = (): DayPeriodReading[] =>
      dayKeys.flatMap<DayPeriodReading>((dayKey) => {
        const buildSummary = (period: DayPeriod): DayPeriodReading => ({
          date: dayKey,
          period,
          localTimeWindow: period === 'day' ? '06:00-18:00' : '18:00-06:00',
          start: null,
          end: null,
          readingsCount: 0,
          metrics: {},
          pumpEvents: { activations: 0, activeSampleCount: 0, lastActiveAt: null },
          summaryText: `No telemetry captured during ${period === 'day' ? 'daylight' : 'nighttime'} hours on ${dayKey}.`,
        });

        return [buildSummary('day'), buildSummary('night')];
      });

    const createEmptySummary = (): WeeklyHistorySummaryResult => ({
      rangeStart: null,
      rangeEnd: null,
      readingsCount: 0,
      metrics: {} as Partial<Record<WeeklyMetricKey, WeeklyMetricStats>>,
      pumpEvents: { count: 0, activeSampleCount: 0, lastActiveAt: null as string | null },
      summaryText: 'No telemetry data recorded for the last seven days.',
      timeZone: localTimeZone,
      dayNightReadings: buildEmptyReadings(),
    });

    const normalizeSensorEntry = (
      sample: DeviceHistoryEntry | TimeseriesDataPoint
    ): NormalizedSensorEntry | null => {
      const rawTimestamp = (sample as any)?.time ?? (sample as DeviceHistoryEntry)?.timestamp;
      if (!rawTimestamp) return null;

      const date = new Date(rawTimestamp);
      if (Number.isNaN(date.getTime())) return null;

      const values: Partial<Record<MetricKey, number>> = {
        temp_c:
          typeof (sample as any).temp_c === 'number'
            ? (sample as any).temp_c
            : undefined,
        humidity_pct:
          typeof (sample as any).humidity_pct === 'number'
            ? (sample as any).humidity_pct
            : undefined,
        light_pct:
          typeof (sample as any).light_pct === 'number'
            ? (sample as any).light_pct
            : undefined,
        soil_pct:
          typeof (sample as any).soil_pct === 'number'
            ? (sample as any).soil_pct
            : undefined,
      };

      const hasAnyMetric = Object.values(values).some(
        (value) => typeof value === 'number' && !Number.isNaN(value)
      );
      if (!hasAnyMetric) {
        return null;
      }

      return {
        rawTimestamp,
        date,
        dayKey: formatDateKey(date),
        values,
      };
    };

    const normalizePumpEntry = (entry: DeviceHistoryEntry): NormalizedPumpEntry | null => {
      const rawTimestamp = entry.timestamp || (entry as any)?.time;
      if (!rawTimestamp) return null;

      const date = new Date(rawTimestamp);
      if (Number.isNaN(date.getTime())) return null;

      const running = Boolean(entry.pump_running);

      return {
        rawTimestamp,
        date,
        dayKey: formatDateKey(date),
        running,
      };
    };

    const sensorSource = (timeseries?.length ? timeseries : history) ?? [];
    const normalizedSensorEntries = sensorSource
      .map(normalizeSensorEntry)
      .filter(
        (entry): entry is NormalizedSensorEntry =>
          entry !== null && dayKeySet.has(entry.dayKey)
      );

    const normalizedPumpEntries = (history ?? [])
      .map(normalizePumpEntry)
      .filter(
        (entry): entry is NormalizedPumpEntry => entry !== null && dayKeySet.has(entry.dayKey)
      );

    if (!normalizedSensorEntries.length && !normalizedPumpEntries.length) {
      return createEmptySummary();
    }

    const sensorEntriesAscending = [...normalizedSensorEntries].sort(
      (a, b) => a.date.getTime() - b.date.getTime()
    );
    const pumpEntriesAscending = [...normalizedPumpEntries].sort(
      (a, b) => a.date.getTime() - b.date.getTime()
    );

    const dayPeriodMap = new Map<string, DayPeriodAccumulator>();
    const ensureDayPeriod = (dateKey: string, period: DayPeriod) => {
      const key = `${dateKey}-${period}`;
      if (!dayPeriodMap.has(key)) {
        dayPeriodMap.set(key, {
          dateKey,
          period,
          readingsCount: 0,
          startTimestamp: null,
          endTimestamp: null,
          metrics: {},
          pump: {
            activations: 0,
            lastStatus: null,
            lastActiveAt: null,
            activeSampleCount: 0,
          },
        });
      }
      return dayPeriodMap.get(key)!;
    };

    const roundValue = (value: number) => Number(value.toFixed(2));

    const updateMetricAccumulator = (
      accumulator: MetricAccumulator | undefined,
      value: number,
      timestamp: string
    ): MetricAccumulator => {
      if (!accumulator) {
        return {
          sum: value,
          count: 1,
          min: value,
          minAt: timestamp,
          max: value,
          maxAt: timestamp,
          firstValue: value,
          firstAt: timestamp,
          lastValue: value,
          lastAt: timestamp,
        };
      }

      const updated: MetricAccumulator = {
        sum: accumulator.sum + value,
        count: accumulator.count + 1,
        min: value < accumulator.min ? value : accumulator.min,
        minAt: value < accumulator.min ? timestamp : accumulator.minAt,
        max: value > accumulator.max ? value : accumulator.max,
        maxAt: value > accumulator.max ? timestamp : accumulator.maxAt,
        firstValue: accumulator.firstValue,
        firstAt: accumulator.firstAt,
        lastValue: value,
        lastAt: timestamp,
      };

      return updated;
    };

    sensorEntriesAscending.forEach(({ rawTimestamp, date, dayKey, values }) => {
      const period = getPeriod(date);
      const periodSummary = ensureDayPeriod(dayKey, period);

      periodSummary.readingsCount += 1;
      if (!periodSummary.startTimestamp) {
        periodSummary.startTimestamp = rawTimestamp;
      }
      periodSummary.endTimestamp = rawTimestamp;

      metricsConfig.forEach(({ key }) => {
        const value = values[key];
        if (typeof value === 'number' && !Number.isNaN(value)) {
          periodSummary.metrics[key] = updateMetricAccumulator(periodSummary.metrics[key], value, rawTimestamp);
        }
      });
    });

    pumpEntriesAscending.forEach(({ rawTimestamp, date, dayKey, running }) => {
      const period = getPeriod(date);
      const periodSummary = ensureDayPeriod(dayKey, period);

      if (running) {
        periodSummary.pump.activeSampleCount += 1;
        periodSummary.pump.lastActiveAt = rawTimestamp;
      }

      if (running && periodSummary.pump.lastStatus !== true) {
        periodSummary.pump.activations += 1;
      }

      periodSummary.pump.lastStatus = running;
    });

    const overallMetrics: Partial<Record<WeeklyMetricKey, WeeklyMetricStats>> = {};

    metricsConfig.forEach(({ key, label, unit }) => {
      const measurements = sensorEntriesAscending
        .map(({ values, rawTimestamp }) => {
          const value = values[key];
          if (typeof value !== 'number' || Number.isNaN(value)) {
            return null;
          }
          return { value, timestamp: rawTimestamp };
        })
        .filter((measurement): measurement is { value: number; timestamp: string } => measurement !== null);

      if (!measurements.length) {
        overallMetrics[label] = {
          unit,
          average: null,
          min: null,
          max: null,
          change: null,
        };
        return;
      }

      const sum = measurements.reduce((total, measurement) => total + measurement.value, 0);
      const average = roundValue(sum / measurements.length);
      const minMeasurement = measurements.reduce((min, measurement) =>
        measurement.value < min.value ? measurement : min
      );
      const maxMeasurement = measurements.reduce((max, measurement) =>
        measurement.value > max.value ? measurement : max
      );
      const firstMeasurement = measurements[0];
      const lastMeasurement = measurements[measurements.length - 1];
      const change = roundValue(lastMeasurement.value - firstMeasurement.value);

      overallMetrics[label] = {
        unit,
        average,
        min: { value: roundValue(minMeasurement.value), at: minMeasurement.timestamp },
        max: { value: roundValue(maxMeasurement.value), at: maxMeasurement.timestamp },
        change,
      };
    });

    const pumpStats = pumpEntriesAscending.reduce(
      (acc, item, index) => {
        const previousRunning = index > 0 ? pumpEntriesAscending[index - 1].running : false;
        if (item.running && !previousRunning) {
          acc.count += 1;
          acc.lastActiveAt = item.rawTimestamp;
        }
        if (item.running) {
          acc.activeSampleCount += 1;
        }
        return acc;
      },
      { count: 0, activeSampleCount: 0, lastActiveAt: null as string | null }
    );

    const metricSummaries = (Object.entries(overallMetrics) as Array<
      [WeeklyMetricKey, WeeklyMetricStats | undefined]
    >)
      .filter(([, stats]) => Boolean(stats))
      .map(([key, stats]) => {
        if (!stats || stats.average === null) {
          return `${metricDisplayNames[key]} had no valid telemetry samples.`;
        }
        const changeValue =
          stats.change === null
            ? 'change N/A'
            : `change ${stats.change > 0 ? `+${stats.change}` : stats.change}${stats.unit}`;
        return `${metricDisplayNames[key]} avg ${stats.average}${stats.unit} (min ${
          stats.min?.value ?? 'N/A'
        }${stats.unit}, max ${stats.max?.value ?? 'N/A'}${stats.unit}, ${changeValue}).`;
      })
      .filter(Boolean) as string[];

    const coverageSource = sensorEntriesAscending.length
      ? sensorEntriesAscending
      : pumpEntriesAscending;
    const coverageStart = coverageSource[0]?.rawTimestamp ?? null;
    const coverageEnd = coverageSource[coverageSource.length - 1]?.rawTimestamp ?? null;

    const finalizeDayPeriodReading = (
      periodSummary: DayPeriodAccumulator | undefined,
      dateKey: string,
      period: DayPeriod
    ): DayPeriodReading => {
      if (!periodSummary) {
        return {
          date: dateKey,
          period,
          localTimeWindow: period === 'day' ? '06:00-18:00' : '18:00-06:00',
          start: null,
          end: null,
          readingsCount: 0,
          metrics: {},
          pumpEvents: { activations: 0, activeSampleCount: 0, lastActiveAt: null },
          summaryText: `No telemetry captured during ${period === 'day' ? 'daylight' : 'nighttime'} hours on ${dateKey}.`,
        };
      }

      const metricsSummary: Partial<Record<WeeklyMetricKey, DayPeriodMetricStats>> = {};
      metricsConfig.forEach(({ key, label, unit }) => {
        const metricData = periodSummary.metrics[key];
        if (!metricData || !metricData.count) {
          return;
        }

        metricsSummary[label] = {
          unit,
          average: roundValue(metricData.sum / metricData.count),
          min: { value: roundValue(metricData.min), at: metricData.minAt },
          max: { value: roundValue(metricData.max), at: metricData.maxAt },
          change: roundValue(metricData.lastValue - metricData.firstValue),
        };
      });

      const metricTexts = (Object.entries(metricsSummary) as Array<
        [WeeklyMetricKey, DayPeriodMetricStats]
      >).map(([key, stats]) => {
        const readableName = metricDisplayNames[key];
        const averageText =
          stats.average === null ? 'avg N/A' : `avg ${stats.average}${stats.unit}`;
        const minText = stats.min ? `min ${stats.min.value}${stats.unit}` : 'min N/A';
        const maxText = stats.max ? `max ${stats.max.value}${stats.unit}` : 'max N/A';
        const changeText =
          stats.change === null
            ? 'change N/A'
            : `change ${stats.change > 0 ? `+${stats.change}` : stats.change}${stats.unit}`;

        return `${readableName}: ${averageText}, ${minText}, ${maxText}, ${changeText}.`;
      });

      const pumpSummary =
        periodSummary.pump.activations > 0
          ? `Pump ran ${periodSummary.pump.activations} time${periodSummary.pump.activations === 1 ? '' : 's'}${periodSummary.pump.lastActiveAt ? ` (last at ${periodSummary.pump.lastActiveAt})` : ''}.`
          : 'Pump idle in this period.';

      const summaryParts: string[] = [];
      if (!metricTexts.length) {
        summaryParts.push(
          `No sensor readings available for the ${period === 'day' ? 'daytime' : 'nighttime'} window on ${dateKey}.`
        );
      } else {
        summaryParts.push(...metricTexts);
      }
      summaryParts.push(pumpSummary);

        return {
          date: dateKey,
          period,
          localTimeWindow: period === 'day' ? '06:00-18:00' : '18:00-06:00',
          start: periodSummary.startTimestamp,
          end: periodSummary.endTimestamp,
          readingsCount: periodSummary.readingsCount,
          metrics: metricsSummary,
          pumpEvents: {
            activations: periodSummary.pump.activations,
            activeSampleCount: periodSummary.pump.activeSampleCount,
            lastActiveAt: periodSummary.pump.lastActiveAt,
          },
          summaryText: summaryParts.join(' '),
        };
    };

    const dayNightReadings: DayPeriodReading[] = dayKeys.flatMap<DayPeriodReading>((dayKey) => {
      const dayReading = finalizeDayPeriodReading(dayPeriodMap.get(`${dayKey}-day`), dayKey, 'day');
      const nightReading = finalizeDayPeriodReading(dayPeriodMap.get(`${dayKey}-night`), dayKey, 'night');
      return [dayReading, nightReading];
    });

    const summaryTextParts = [
      `Last 7 days summary (${coverageStart ?? 'N/A'} → ${coverageEnd ?? 'N/A'}, ${sensorEntriesAscending.length} sensor samples, timezone ${localTimeZone}).`,
      ...metricSummaries,
      `Prepared ${dayNightReadings.length} day/night reading windows (7 days × 2 periods).`,
      pumpStats.count > 0
        ? `Irrigation pump reported ${pumpStats.count} activation${pumpStats.count === 1 ? '' : 's'}${pumpStats.lastActiveAt ? ` (last seen running at ${pumpStats.lastActiveAt})` : ''}.`
        : 'No irrigation activity detected in the last week.',
    ];

    return {
      rangeStart: coverageStart,
      rangeEnd: coverageEnd,
      readingsCount: sensorEntriesAscending.length,
      metrics: overallMetrics,
      pumpEvents: pumpStats,
      summaryText: summaryTextParts.join(' '),
      timeZone: localTimeZone,
      dayNightReadings,
    } satisfies WeeklyHistorySummaryResult;
  }, [history, timeseries]);

  // All useEffect hooks must be called before any conditional returns
  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/');
    }
  }, [user, authLoading, router]);

  // Find the specific plant and its connected device
  useEffect(() => {
    if (!plantsLoading && plants.length > 0) {
      const foundPlant = plants.find(p => p.id === params.id);
      if (foundPlant) {
        setPlant(foundPlant);
            setChatMessages([
              { 
                role: 'bot', 
                message: `🌱 Hi! I'm your plant care assistant for ${foundPlant.name}. I can help you with watering schedules, light requirements, troubleshooting, and general care tips. What would you like to know about your plant?` 
              }
            ]);
      }
    }
  }, [params.id, plants, plantsLoading]);

  // Find connected device
  useEffect(() => {
    if (!devicesLoading && devices.length > 0 && plant) {
      const connectedDev = devices.find(d => d.plantId === plant.id);
      if (connectedDev) {
        setConnectedDevice(connectedDev.id);
      }
    }
  }, [devices, devicesLoading, plant]);

  // Show loading while checking authentication
  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Don't render anything if not authenticated (will redirect)
  if (!user) {
    return null;
  }

  const handleConnectDevice = async (deviceId: string) => {
    if (!plant) return;
    
    const result = await connectToPlant(deviceId, plant.id);
    if (result.success) {
      setConnectedDevice(deviceId);
      setIsConnectModalOpen(false);
      toast({
        title: "Device connected",
        description: "Device has been connected to your plant.",
      });
    }
  };

  const handleWaterNow = async () => {
    if (!connectedDevice) {
      toast({
        title: "No device connected",
        description: "Please connect a device first.",
        variant: "destructive",
      });
      return;
    }

    const duration = parseInt(waterDuration) * 1000; // Convert to milliseconds
    
    try {
      const success = await controlPump('start', duration);
      
      if (success) {
        toast({
          title: "Watering started",
          description: `Pump will run for ${waterDuration} seconds.`,
        });
      } else {
        toast({
          title: "Watering failed",
          description: "Failed to start the pump. Please try again.",
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error('Error starting pump:', error);
      toast({
        title: "Watering failed",
        description: error.message || "Failed to start the pump. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (chatMessage.trim() && plant && !isChatLoading) {
      const userMessage = chatMessage.trim();
      setChatMessage("");
      
      // Add user message
      const newMessages = [...chatMessages, { role: 'user' as const, message: userMessage }];
      setChatMessages(newMessages);
      setIsChatLoading(true);

      try {
        // Prepare messages for Vercel AI format
        const aiMessages = newMessages.map(msg => ({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: msg.message
        }));

        const chatPayload = {
          messages: aiMessages,
          plantName: plant.name,
          plantInfo: {
            name: plant.name,
            description: plant.description,
            scientificName: plant.scientific_name,
            plantFamily: plant.plant_family,
            optimalTemperature: plant.optimal_temperature,
            optimalHumidity: plant.optimal_humidity,
            optimalLight: plant.optimal_light,
            optimalSoilMoisture: plant.optimal_soil_moisture,
            wateringFrequency: plant.watering_frequency,
            careInstructions: plant.care_instructions,
            optimalTargets: optimalTargets,
            connectedDevice: connectedDeviceData ? {
              name: connectedDeviceData.name,
              status: deviceStatus,
              lastUpdate: lastUpdated
            } : null,
            weeklyHistorySummary: weeklyHistorySummary ? {
              rangeStart: weeklyHistorySummary.rangeStart,
              rangeEnd: weeklyHistorySummary.rangeEnd,
              readingsCount: weeklyHistorySummary.readingsCount,
              metrics: weeklyHistorySummary.metrics,
              pumpEvents: weeklyHistorySummary.pumpEvents,
              summaryText: weeklyHistorySummary.summaryText,
              timeZone: weeklyHistorySummary.timeZone,
              dayNightReadings: weeklyHistorySummary.dayNightReadings
            } : null
          }
        };

        console.log('🧪 [AI Chat] history samples available:', history?.length ?? 0);
        console.log('🧪 [AI Chat] timeseries samples available:', timeseries?.length ?? 0);
        if (optimalTargets) {
          console.log('🧪 [AI Chat] optimal targets parsed:', optimalTargets);
        }
        if (weeklyHistorySummary) {
          console.log('🧪 [AI Chat] weekly history summary overview:', {
            readingsCount: weeklyHistorySummary.readingsCount,
            timeZone: weeklyHistorySummary.timeZone,
            dayNightReadingCount: weeklyHistorySummary.dayNightReadings.length,
            readingWindows: weeklyHistorySummary.dayNightReadings.map(reading => ({
              date: reading.date,
              period: reading.period,
              readings: reading.readingsCount,
              temperatureAvg: reading.metrics.temperature?.average ?? null,
              humidityAvg: reading.metrics.humidity?.average ?? null,
              lightAvg: reading.metrics.light?.average ?? null,
              soilMoistureAvg: reading.metrics.soilMoisture?.average ?? null,
            }))
          });
        } else {
          console.log('🧪 [AI Chat] weekly history summary is not available.');
        }
        console.log('🧪 [AI Chat] request payload preview:', {
          plantName: chatPayload.plantName,
          plantInfoKeys: Object.keys(chatPayload.plantInfo),
          hasWeeklySummary: Boolean(chatPayload.plantInfo.weeklyHistorySummary),
          includesOptimalTargets: Boolean(chatPayload.plantInfo.optimalTargets),
        });

        const response = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(chatPayload),
        });

        if (!response.ok) {
          throw new Error('Failed to get AI response');
        }

        // Stream the response
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        let aiResponse = '';

        // Add initial bot message
        setChatMessages(prev => [...prev, { role: 'bot' as const, message: '' }]);

        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            const chunk = decoder.decode(value);
            aiResponse += chunk;
            
            // Update the last message with streaming text
            setChatMessages(prev => {
              const updated = [...prev];
              updated[updated.length - 1] = { role: 'bot', message: aiResponse };
              return updated;
            });
          }
        }
      } catch (error: any) {
        console.error('Chat error:', error);
        setChatMessages(prev => [...prev, { 
          role: 'bot' as const, 
          message: 'Sorry, I encountered an error. Please try again.' 
        }]);
        
        toast({
          title: "Chat Error",
          description: error.message || "Failed to get AI response. Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsChatLoading(false);
      }
    }
  };

  const handleDeletePlant = async () => {
    if (!plant) return;
    
    setIsDeleting(true);
    try {
      const result = await deletePlant(plant.id);
      if (result.success) {
        toast({
          title: "Plant deleted",
          description: `${plant.name} has been removed from your collection.`,
        });
        router.push('/plants');
      } else {
        toast({
          title: "Delete failed",
          description: result.error || "Failed to delete plant. Please try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Delete failed",
        description: "An error occurred while deleting the plant.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setIsDeleteModalOpen(false);
    }
  };

  const handleEditImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plant) return;
    
    setIsEditing(true);
    try {
      const result = await updatePlant(plant.id, {
        name: editName,
        description: editDescription,
        image: editImage || undefined,
        scientific_name: editScientificName,
        plant_family: editPlantFamily,
        optimal_temperature: editOptimalTemperature,
        optimal_humidity: editOptimalHumidity,
        optimal_light: editOptimalLight,
        optimal_soil_moisture: editOptimalSoilMoisture,
        watering_frequency: editWateringFrequency,
        care_instructions: editCareInstructions,
      });

      if (result.success) {
        toast({
          title: "Plant updated",
          description: `${editName} has been updated successfully.`,
        });
        setIsEditModalOpen(false);
        // Update the local plant state
        if (result.plant) {
          setPlant(result.plant);
        }
      } else {
        toast({
          title: "Update failed",
          description: result.error || "Failed to update plant. Please try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Update failed",
        description: "An error occurred while updating the plant.",
        variant: "destructive",
      });
    } finally {
      setIsEditing(false);
    }
  };

  const openEditModal = () => {
    if (!plant) return;
    
    // Populate form with current plant data
    setEditName(plant.name);
    setEditDescription(plant.description);
    setEditImage(plant.image || "");
    setEditScientificName(plant.scientific_name || "");
    setEditPlantFamily(plant.plant_family || "");
    setEditOptimalTemperature(plant.optimal_temperature || "");
    setEditOptimalHumidity(plant.optimal_humidity || "");
    setEditOptimalLight(plant.optimal_light || "");
    setEditOptimalSoilMoisture(plant.optimal_soil_moisture || "");
    setEditWateringFrequency(plant.watering_frequency || "");
    setEditCareInstructions(plant.care_instructions || "");
    
    setIsEditModalOpen(true);
  };

  // Loading state
  if (plantsLoading || devicesLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center pb-20 md:pb-0">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading plant details...</p>
        </div>
      </div>
    );
  }

  // Not found state
  if (!plant) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center pb-20 md:pb-0">
        <div className="text-center space-y-4">
          <h2 className="text-2xl font-bold">Plant not found</h2>
          <p className="text-muted-foreground">This plant doesn't exist or may have been deleted.</p>
          <Button onClick={() => router.push("/plants")}>Go back to plants</Button>
        </div>
      </div>
    );
  }

  const connectedDeviceData = connectedDevice ? devices.find(d => d.id === connectedDevice) : null;

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      <header className="bg-card border-b border-border sticky top-0 z-40">
        <div className="container mx-auto px-4 md:px-6 lg:px-8 py-4 md:py-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button size="icon" variant="ghost" onClick={() => router.back()}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-xl md:text-2xl font-bold">{plant.name}</h1>
          </div>
          <Button 
            size="sm" 
            variant="outline" 
            onClick={openEditModal}
            className="text-primary hover:text-primary-foreground"
          >
            <Edit3 className="h-4 w-4 mr-2" />
            Edit Plant
          </Button>
        </div>
      </header>

      <main className="container mx-auto md:px-6 lg:px-8">
        <div className="md:flex md:gap-6 lg:gap-8">
          <div className="md:w-2/5 lg:w-1/3">
            {plant.image ? (
              <img 
                src={plant.image} 
                alt={plant.name}
                className="w-full h-64 md:h-96 object-cover mt-4 md:mt-10 md:rounded-lg md:mx-6 md:mb-6"
              />
            ) : (
              <div className="bg-muted h-64 md:h-96 flex items-center justify-center mt-4 md:mt-10 md:rounded-lg md:mx-6 md:mb-6">
                <ImageIcon className="h-16 w-16 md:h-24 md:w-24 text-muted-foreground" />
              </div>
            )}
          </div>

          <div className="md:w-3/5 lg:w-2/3 p-4 md:py-6 space-y-6">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold mb-2">{plant.name}</h2>
              <p className="text-muted-foreground md:text-lg">
                {plant.description || "No description provided yet."}
              </p>
            </div>

            {!connectedDevice ? (
              <Button 
                className="w-full md:w-auto md:min-w-[200px]" 
                variant="outline"
                onClick={() => setIsConnectModalOpen(true)}
              >
                <Link2 className="h-4 w-4 mr-2" />
                Connect Device
              </Button>
            ) : (
              <div className="space-y-4 md:space-y-6">
                <div 
                  className="bg-card border border-border p-4 md:p-6 rounded-lg cursor-pointer hover:bg-muted/50 transition-colors group"
                  onClick={() => router.push(`/devices/${connectedDevice}`)}
                >
                  <div className="flex items-center justify-between mb-4 md:mb-6">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-lg md:text-xl">Current Readings</h3>
                      <ExternalLink className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                    <span className={`px-2 py-1 text-xs font-medium rounded ${
                      deviceStatus?.status === 'online' ? "bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400" : "bg-muted text-muted-foreground"
                    }`}>
                      {deviceStatus?.status === 'online' ? "Online" : "Offline"}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-muted p-3 md:p-4 space-y-2 rounded-lg">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Thermometer className="h-4 w-4 md:h-5 md:w-5" />
                        <span className="text-xs md:text-sm font-medium">Temperature</span>
                      </div>
                      <p className="text-2xl md:text-3xl font-bold">
                        {telemetry ? `${telemetry.temp_c}°C` : (readingsLoading ? "..." : "N/A")}
                      </p>
                    </div>
                    
                    <div className="bg-muted p-3 md:p-4 space-y-2 rounded-lg">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Droplets className="h-4 w-4 md:h-5 md:w-5" />
                        <span className="text-xs md:text-sm font-medium">Humidity</span>
                      </div>
                      <p className="text-2xl md:text-3xl font-bold">
                        {telemetry ? `${telemetry.humidity_pct}%` : (readingsLoading ? "..." : "N/A")}
                      </p>
                    </div>
                    
                    <div className="bg-muted p-3 md:p-4 space-y-2 rounded-lg">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Sun className="h-4 w-4 md:h-5 md:w-5" />
                        <span className="text-xs md:text-sm font-medium">Light</span>
                      </div>
                      <p className="text-2xl md:text-3xl font-bold">
                        {telemetry ? `${telemetry.light_pct}%` : (readingsLoading ? "..." : "N/A")}
                      </p>
                    </div>
                    
                    <div className="bg-muted p-3 md:p-4 space-y-2 rounded-lg">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Leaf className="h-4 w-4 md:h-5 md:w-5" />
                        <span className="text-xs md:text-sm font-medium">Soil Moisture</span>
                      </div>
                      <p className="text-2xl md:text-3xl font-bold">
                        {telemetry ? `${telemetry.soil_pct}%` : (readingsLoading ? "..." : "N/A")}
                      </p>
                    </div>
                  </div>

                  {/* Pump Status */}
                  {telemetry && (
                    <div className="mt-4 p-3 rounded-lg bg-muted/50 border">
                      <div className="flex items-center gap-2">
                        <Droplet className={`h-4 w-4 ${telemetry.pump_running ? 'text-blue-500 animate-pulse' : 'text-muted-foreground'}`} />
                        <span className="text-sm font-medium">
                          Pump Status: {telemetry.pump_running ? 'Running' : 'Stopped'}
                        </span>
                        {telemetry.pump_running && (
                          <span className="text-xs text-blue-500 animate-pulse">●</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Last Updated & Refresh */}
                  <div className="flex items-center justify-between mt-4">
                    <div className="text-sm text-muted-foreground">
                      {lastUpdated && !isNaN(lastUpdated.getTime()) ? `Last updated: ${lastUpdated.toLocaleTimeString()}` : (readingsLoading ? "Connecting..." : "No data available")}
                    </div>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={refresh}
                      disabled={readingsLoading}
                    >
                      <RefreshCw className={`h-4 w-4 mr-2 ${readingsLoading ? 'animate-spin' : ''}`} />
                      Refresh
                    </Button>
                  </div>

                  {/* Error Display - only show if we have a connected device and there's an actual error */}
                  {readingsError && connectedDevice && !readingsLoading && (
                    <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 mt-4">
                      <p className="text-destructive text-sm">
                        Error loading device data: {readingsError}
                      </p>
                    </div>
                  )}

                  {/* Click hint */}
                  <div className="mt-4 pt-3 border-t border-border">
                    <p className="text-xs text-muted-foreground text-center group-hover:text-primary transition-colors">
                      Click to view detailed device readings and charts
                    </p>
                  </div>
                </div>

                <div className="bg-card border border-border p-4 md:p-6 rounded-lg">
                  <h3 className="font-semibold text-lg md:text-xl mb-4">Manual Watering</h3>
                  <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
                    <div className="flex-1 space-y-2">
                      <Label htmlFor="water-duration" className="text-sm md:text-base font-medium">
                        Duration (seconds)
                      </Label>
                      <Input
                        id="water-duration"
                        type="number"
                        min="1"
                        max="300"
                        value={waterDuration}
                        onChange={(e) => setWaterDuration(e.target.value)}
                        className="w-full"
                        placeholder="30"
                      />
                    </div>
                    <Button 
                      className="w-full sm:w-auto sm:min-w-[180px]" 
                      size="lg"
                      onClick={handleWaterNow}
                    >
                      <Droplet className="h-5 w-5 mr-2" />
                      Water Now
                    </Button>
                  </div>
                  <p className="text-xs md:text-sm text-muted-foreground mt-3">
                    Set the duration and click "Water Now" to manually activate the pump
                  </p>
                </div>

                <WateringScheduleList deviceId={connectedDevice} />
              </div>
            )}

            {/* Plant Care Details Section */}
            <div className="bg-card border border-border p-4 md:p-6 rounded-lg">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-lg md:text-xl">Optimal Environment</h3>
                <Button 
                  size="sm"
                  variant="outline"
                  onClick={() => setIsChatModalOpen(true)}
                >
                  <Bot className="h-4 w-4 mr-2" />
                  AI Assistant
                </Button>
              </div>
              
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3 p-3 bg-muted rounded-lg">
                    <Thermometer className="h-5 w-5 text-primary mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-muted-foreground">Temperature</p>
                      <p className="text-base md:text-lg font-semibold">
                        {plant?.optimal_temperature || 'Not specified'}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-start gap-3 p-3 bg-muted rounded-lg">
                    <Droplets className="h-5 w-5 text-primary mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-muted-foreground">Humidity</p>
                      <p className="text-base md:text-lg font-semibold">
                        {plant?.optimal_humidity || 'Not specified'}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-start gap-3 p-3 bg-muted rounded-lg">
                    <Sun className="h-5 w-5 text-primary mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-muted-foreground">Light</p>
                      <p className="text-base md:text-lg font-semibold">
                        {plant?.optimal_light || 'Not specified'}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-start gap-3 p-3 bg-muted rounded-lg">
                    <Droplet className="h-5 w-5 text-primary mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-muted-foreground">Watering</p>
                      <p className="text-base md:text-lg font-semibold">
                        {plant?.watering_frequency || 'Not specified'}
                      </p>
                    </div>
                  </div>
                </div>

                {plant?.care_instructions && (
                  <div className="pt-2 border-t border-border">
                    <h4 className="text-sm font-semibold mb-2">Care Instructions</h4>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {plant.care_instructions}
                    </p>
                  </div>
                )}
                
                {(plant?.scientific_name || plant?.plant_family) && (
                  <div className="pt-2 border-t border-border">
                    <h4 className="text-sm font-semibold mb-2">Plant Information</h4>
                    <div className="space-y-2 text-sm">
                      {plant?.scientific_name && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Scientific Name:</span>
                          <span className="font-medium text-primary">{plant.scientific_name}</span>
                        </div>
                      )}
                      {plant?.plant_family && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Family:</span>
                          <span className="font-medium">{plant.plant_family}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
                </div>

                {/* Delete Plant Section */}
                <div className="mt-6 pt-4 border-t border-border">
                  <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-destructive mb-1">Danger Zone</h3>
                        <p className="text-xs text-muted-foreground">
                          Permanently delete this plant and all associated data.
                        </p>
                      </div>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={() => setIsDeleteModalOpen(true)}
                        className="bg-red-600 hover:bg-red-700 text-white border-red-600 hover:border-red-700"
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete Plant
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </main>

      <Dialog open={isConnectModalOpen} onOpenChange={setIsConnectModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Connect Device</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            {devices.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-muted-foreground mb-4">No devices available</p>
                <Button onClick={() => router.push("/devices")}>
                  Add Device First
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Select Device</Label>
                <Select onValueChange={handleConnectDevice}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a device" />
                  </SelectTrigger>
                  <SelectContent>
                    {devices
                      .filter(device => !device.plantId || device.plantId === plant?.id)
                      .map((device) => (
                        <SelectItem key={device.id} value={device.id}>
                          {device.name} {device.plantId ? "(Already connected)" : ""}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* AI Chat Assistant Modal */}
      <Dialog open={isChatModalOpen} onOpenChange={setIsChatModalOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-primary" />
              🌱 Plant Care Assistant
            </DialogTitle>
          </DialogHeader>
          
          <div className="flex-1 flex flex-col min-h-0">
            {/* Chat Messages */}
            <div className="flex-1 space-y-3 overflow-y-auto p-3 bg-muted/30 rounded-lg mb-4">
              {chatMessages.map((msg, index) => (
                <div 
                  key={index} 
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div 
                    className={`max-w-[80%] p-3 rounded-lg ${
                      msg.role === 'user' 
                        ? 'bg-primary text-primary-foreground' 
                        : 'bg-card border border-border'
                    }`}
                  >
                    <p className="text-sm">{msg.message}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Chat Input */}
            <form onSubmit={handleSendMessage} className="flex gap-2">
              <Input
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                placeholder="Ask about watering, light, problems, or care tips..."
                className="flex-1"
                disabled={isChatLoading}
              />
              <Button type="submit" size="icon" disabled={isChatLoading || !chatMessage.trim()}>
                {isChatLoading ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Plant Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Plant</DialogTitle>
          </DialogHeader>
          
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Plant Name</Label>
              <Input
                id="edit-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="e.g., Monstera Deliciosa"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Add notes about your plant..."
                rows={3}
              />
            </div>

            {/* Plant Care Information */}
            <div className="space-y-4 p-4 bg-green-50 border border-green-200 rounded-lg">
              <h3 className="text-sm font-medium text-green-800">🌱 Plant Care Information</h3>
              
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs text-green-700">Scientific Name</Label>
                  <Input
                    value={editScientificName}
                    onChange={(e) => setEditScientificName(e.target.value)}
                    className="text-xs"
                    placeholder="Scientific name"
                  />
                </div>
                
                <div className="space-y-1">
                  <Label className="text-xs text-green-700">Plant Family</Label>
                  <Input
                    value={editPlantFamily}
                    onChange={(e) => setEditPlantFamily(e.target.value)}
                    className="text-xs"
                    placeholder="Plant family"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs text-green-700">Temperature</Label>
                  <Input
                    value={editOptimalTemperature}
                    onChange={(e) => setEditOptimalTemperature(e.target.value)}
                    className="text-xs"
                    placeholder="e.g., 18-24°C"
                  />
                </div>
                
                <div className="space-y-1">
                  <Label className="text-xs text-green-700">Humidity</Label>
                  <Input
                    value={editOptimalHumidity}
                    onChange={(e) => setEditOptimalHumidity(e.target.value)}
                    className="text-xs"
                    placeholder="e.g., 40-60%"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs text-green-700">Light</Label>
                  <Input
                    value={editOptimalLight}
                    onChange={(e) => setEditOptimalLight(e.target.value)}
                    className="text-xs"
                    placeholder="e.g., Bright indirect light"
                  />
                </div>
                
                <div className="space-y-1">
                  <Label className="text-xs text-green-700">Soil Moisture</Label>
                  <Input
                    value={editOptimalSoilMoisture}
                    onChange={(e) => setEditOptimalSoilMoisture(e.target.value)}
                    className="text-xs"
                    placeholder="e.g., Keep soil evenly moist"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-green-700">Watering Frequency</Label>
                <Input
                  value={editWateringFrequency}
                  onChange={(e) => setEditWateringFrequency(e.target.value)}
                  className="text-xs"
                  placeholder="e.g., Every 3-5 days"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-green-700">Care Instructions</Label>
                <Textarea
                  value={editCareInstructions}
                  onChange={(e) => setEditCareInstructions(e.target.value)}
                  className="text-xs"
                  rows={2}
                  placeholder="Care tips and instructions..."
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Plant Image</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => document.getElementById('edit-image-upload')?.click()}
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Upload
                </Button>
                <input
                  id="edit-image-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleEditImageUpload}
                  className="hidden"
                />
              </div>
              {editImage && (
                <div className="mt-2">
                  <img 
                    src={editImage} 
                    alt="Plant preview" 
                    className="w-32 h-32 object-cover rounded-lg border"
                  />
                </div>
              )}
            </div>

            <div className="flex gap-3 justify-end pt-4">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setIsEditModalOpen(false)}
                disabled={isEditing}
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={isEditing}
              >
                {isEditing ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Updating...
                  </>
                ) : (
                  'Update Plant'
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-red-600">Delete Plant</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-muted-foreground">
              Are you sure you want to delete <strong>{plant?.name}</strong>? This action cannot be undone.
            </p>
            <p className="text-sm text-muted-foreground">
              This will also remove any connected devices and watering schedules associated with this plant.
            </p>
            <div className="flex gap-3 justify-end">
              <Button 
                variant="outline" 
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button 
                variant="destructive" 
                onClick={handleDeletePlant}
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Plant
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
