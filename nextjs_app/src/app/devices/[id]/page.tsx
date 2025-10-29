'use client'

import { useState, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Thermometer, Droplets, Sun, Leaf, Droplet, RefreshCw, Edit3, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import WateringScheduleList from "@/components/WateringScheduleList";
import SensorTimeSeriesChart from "@/components/SensorTimeSeriesChart";
import { useDevices } from "@/hooks/useDevices";
import { useDeviceReadings } from "@/hooks/useDeviceReadings";
import { useAuth } from "@/hooks/useAuth";
import { Device } from "@/types/plant";
import { useToast } from "@/hooks/use-toast";

// Types for historic readings
interface HistoricReading {
  id: string
  timestamp: Date
  type: 'watering' | 'temperature' | 'humidity' | 'light' | 'soil'
  value: string
}

interface GroupedReading {
  id: string
  timestamp: Date
  temperature?: string | null
  humidity?: string | null
  light?: string | null
  soil?: string | null
  pump?: boolean
  readings: HistoricReading[]
}

type ReadingType = "all" | "watering" | "temperature" | "humidity" | "light" | "soil";

// Transform timeseries data into historic readings format
function transformTimeseriesToHistoricReadings(
  timeseriesData: any[]
): HistoricReading[] {
  const readings: HistoricReading[] = []

  timeseriesData.forEach((dataPoint, index) => {
    const timestamp = new Date(dataPoint.time)
    const baseId = `${dataPoint.device_id}_${timestamp.getTime()}`

    // Add temperature reading
    if (dataPoint.temp_c !== undefined) {
      readings.push({
        id: `${baseId}_temp`,
        timestamp,
        type: 'temperature',
        value: `${dataPoint.temp_c}°C`
      })
    }

    // Add humidity reading
    if (dataPoint.humidity_pct !== undefined) {
      readings.push({
        id: `${baseId}_humidity`,
        timestamp,
        type: 'humidity',
        value: `${dataPoint.humidity_pct}%`
      })
    }

    // Add light reading
    if (dataPoint.light_pct !== undefined) {
      readings.push({
        id: `${baseId}_light`,
        timestamp,
        type: 'light',
        value: `${dataPoint.light_pct}%`
      })
    }

    // Add soil moisture reading
    if (dataPoint.soil_pct !== undefined) {
      readings.push({
        id: `${baseId}_soil`,
        timestamp,
        type: 'soil',
        value: `${dataPoint.soil_pct}%`
      })
    }

    // Add watering event if pump was running
    if (dataPoint.pump_running === true) {
      readings.push({
        id: `${baseId}_watering`,
        timestamp,
        type: 'watering',
        value: 'On'
      })
    }
  })

  // Sort by timestamp (newest first)
  return readings.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
}

export default function DeviceDetailPage() {
  const { user, loading: authLoading } = useAuth();
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { devices, loading, updateDevice, deleteDevice } = useDevices();
  
  // All state hooks must be called before any conditional returns
  const [device, setDevice] = useState<Device | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<ReadingType>("all");
  const [waterDuration, setWaterDuration] = useState("30");
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editName, setEditName] = useState("");

  // Use device readings hook
  const { 
    telemetry, 
    history, 
    timeseries,
    deviceStatus,
    loading: readingsLoading, 
    error: readingsError, 
    lastUpdated,
    controlPump,
    refresh,
    fetchTimeseries,
    historyHasMore,
    historyLoading,
    loadMoreHistory,
    hasAggregatedHistory,
    rawHistoryCutoff
  } = useDeviceReadings({ 
    deviceId: (params?.id as string) || '', 
    autoRefresh: true, 
    refreshInterval: 30000 
  });

  // All useEffect hooks must be called before any conditional returns
  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/');
    }
  }, [user, authLoading, router]);

  // Find the specific device
  useEffect(() => {
    if (!loading && devices.length > 0 && params?.id) {
      const foundDevice = devices.find(d => d.id === params?.id);
      if (foundDevice) {
        setDevice(foundDevice);
      }
    }
  }, [params?.id, devices, loading]);

  // Fetch timeseries data when component mounts
  useEffect(() => {
    if (device) {
      fetchTimeseries('telemetry', '30d');
    }
  }, [device, fetchTimeseries]);

  // Transform history data into readings (raw + aggregated)
  const historyAsTimeseries = useMemo(() => history
    .map(entry => {
      const timeValue = entry.timestamp || (entry as any).time;
      if (!timeValue) return null;

      const formatNumeric = (value: any, decimals: number = 1) => {
        const numeric = Number(value)
        if (Number.isNaN(numeric)) {
          return null
        }
        return Number(numeric.toFixed(decimals))
      }

      return {
        device_id: entry.device_id,
        time: timeValue,
        temp_c: formatNumeric(entry.temp_c),
        humidity_pct: formatNumeric(entry.humidity_pct),
        light_pct: formatNumeric(entry.light_pct),
        soil_pct: formatNumeric(entry.soil_pct),
        pump_running: entry.pump_running
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null), [history]);

  const transformedHistory: HistoricReading[] = useMemo(() => historyAsTimeseries.length
    ? transformTimeseriesToHistoricReadings(historyAsTimeseries)
    : [], [historyAsTimeseries]);

  const cutoffDate = useMemo(() => rawHistoryCutoff ? new Date(rawHistoryCutoff) : null, [rawHistoryCutoff]);

  const { rawHistoricReadings, aggregatedHistoricReadings } = useMemo(() => {
    if (!cutoffDate) {
      return { rawHistoricReadings: transformedHistory, aggregatedHistoricReadings: [] as HistoricReading[] };
    }

    const raw: HistoricReading[] = [];
    const aggregated: HistoricReading[] = [];

    transformedHistory.forEach(reading => {
      if (!reading.timestamp || Number.isNaN(reading.timestamp.getTime())) {
        raw.push(reading);
        return;
      }

      if (reading.timestamp >= cutoffDate) {
        raw.push(reading);
      } else {
        aggregated.push(reading);
      }
    });

    return { rawHistoricReadings: raw, aggregatedHistoricReadings: aggregated };
  }, [transformedHistory, cutoffDate]);

  const filteredRawReadings = useMemo(() => selectedFilter === "all"
    ? rawHistoricReadings
    : rawHistoricReadings.filter(reading => reading.type === selectedFilter), [rawHistoricReadings, selectedFilter]);

  const filteredAggregatedReadings = useMemo(() => selectedFilter === "all"
    ? aggregatedHistoricReadings
    : aggregatedHistoricReadings.filter(reading => reading.type === selectedFilter), [aggregatedHistoricReadings, selectedFilter]);

  const groupByTimestamp = (readings: HistoricReading[]): GroupedReading[] => {
    const map = new Map<string, GroupedReading>();

    readings.forEach(reading => {
      const key = reading.timestamp.toISOString();
      if (!map.has(key)) {
        map.set(key, {
          id: reading.id,
          timestamp: reading.timestamp,
          pump: false,
          temperature: null,
          humidity: null,
          light: null,
          soil: null,
          readings: []
        });
      }

      const grouped = map.get(key)!;
      grouped.readings.push(reading);

      switch (reading.type) {
        case 'watering':
          grouped.pump = reading.value === 'On';
          break;
        case 'temperature':
          grouped.temperature = reading.value;
          break;
        case 'humidity':
          grouped.humidity = reading.value;
          break;
        case 'light':
          grouped.light = reading.value;
          break;
        case 'soil':
          grouped.soil = reading.value;
          break;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  };

  const groupedRawReadings = useMemo(() => groupByTimestamp(filteredRawReadings), [filteredRawReadings]);
  const groupedAggregatedReadings = useMemo(() => groupByTimestamp(filteredAggregatedReadings), [filteredAggregatedReadings]);

  const sortedRawReadings = useMemo(() => [...filteredRawReadings].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()), [filteredRawReadings]);
  const sortedAggregatedReadings = useMemo(() => [...filteredAggregatedReadings].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()), [filteredAggregatedReadings]);

  const hasMoreReadings = historyHasMore;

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

  const handleFilterChange = (filter: ReadingType) => {
    if (selectedFilter !== filter) {
      setSelectedFilter(filter);
    }
  };

  const handleWaterNow = async () => {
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

  const handleEditDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!device) return;
    
    setIsEditing(true);
    try {
      const result = await updateDevice(device.id, {
        name: editName,
      });

      if (result.success) {
        toast({
          title: "Device updated",
          description: `${editName} has been updated successfully.`,
        });
        setIsEditModalOpen(false);
        // Update the local device state
        if (result.device) {
          setDevice(result.device);
        }
      } else {
        toast({
          title: "Update failed",
          description: result.error || "Failed to update device. Please try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Update failed",
        description: "An error occurred while updating the device.",
        variant: "destructive",
      });
    } finally {
      setIsEditing(false);
    }
  };

  const handleDeleteDevice = async () => {
    if (!device) return;
    
    setIsDeleting(true);
    try {
      const result = await deleteDevice(device.id);
      if (result.success) {
        toast({
          title: "Device deleted",
          description: `${device.name} has been removed from your devices.`,
        });
        router.push('/devices');
      } else {
        toast({
          title: "Delete failed",
          description: result.error || "Failed to delete device. Please try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Delete failed",
        description: "An error occurred while deleting the device.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setIsDeleteModalOpen(false);
    }
  };

  const openEditModal = () => {
    if (!device) return;
    
    // Populate form with current device data
    setEditName(device.name);
    
    setIsEditModalOpen(true);
  };

  const formatDate = (date: any) => {
    // Check if date exists and convert to Date object if needed
    if (!date) {
      return 'Invalid date';
    }
    
    // Convert to Date object if it's not already one
    const dateObj = date instanceof Date ? date : new Date(date);
    
    // Check if the resulting date is valid
    if (isNaN(dateObj.getTime())) {
      return 'Invalid date';
    }
    
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(dateObj);
  };

  const getReadingIcon = (type: string) => {
    switch (type) {
      case "watering":
        return <Droplet className="h-4 w-4" />;
      case "temperature":
        return <Thermometer className="h-4 w-4" />;
      case "humidity":
        return <Droplets className="h-4 w-4" />;
      case "light":
        return <Sun className="h-4 w-4" />;
      case "soil":
        return <Leaf className="h-4 w-4" />;
      default:
        return null;
    }
  };

  const getReadingLabel = (type: string) => {
    switch (type) {
      case "watering":
        return "Watering";
      case "temperature":
        return "Temperature";
      case "humidity":
        return "Humidity";
      case "light":
        return "Light Exposure";
      case "soil":
        return "Soil Moisture";
      default:
        return type;
    }
  };

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center pb-20 md:pb-0">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading device details...</p>
        </div>
      </div>
    );
  }

  // Not found state
  if (!device) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center pb-20 md:pb-0">
        <div className="text-center space-y-4">
          <h2 className="text-2xl font-bold">Device not found</h2>
          <p className="text-muted-foreground">This device doesn't exist or may have been deleted.</p>
          <Button onClick={() => router.push("/devices")}>Go back to devices</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      <header className="bg-card border-b border-border sticky top-0 z-40">
        <div className="container mx-auto px-4 md:px-6 lg:px-8 py-4 md:py-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button size="icon" variant="ghost" onClick={() => router.back()}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-xl md:text-2xl font-bold">{device.name}</h1>
          </div>
          <Button 
            size="sm" 
            variant="outline" 
            onClick={openEditModal}
            className="text-primary hover:text-primary-foreground"
          >
            <Edit3 className="h-4 w-4 mr-2" />
            Edit Device
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8 max-w-4xl">
        <div className="space-y-6">
          <div className="bg-card border border-border p-4 md:p-6 rounded-lg">
            <div className="flex items-center justify-between mb-4 md:mb-6">
              <h3 className="font-semibold text-lg md:text-xl">Current Readings</h3>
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
                  {telemetry ? `${telemetry.temp_c}°C` : (readingsLoading ? "Loading..." : "N/A")}
                </p>
              </div>
              
              <div className="bg-muted p-3 md:p-4 space-y-2 rounded-lg">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Droplets className="h-4 w-4 md:h-5 md:w-5" />
                  <span className="text-xs md:text-sm font-medium">Humidity</span>
                </div>
                <p className="text-2xl md:text-3xl font-bold">
                  {telemetry ? `${telemetry.humidity_pct}%` : (readingsLoading ? "Loading..." : "N/A")}
                </p>
              </div>
              
              <div className="bg-muted p-3 md:p-4 space-y-2 rounded-lg">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Sun className="h-4 w-4 md:h-5 md:w-5" />
                  <span className="text-xs md:text-sm font-medium">Light</span>
                </div>
                <p className="text-2xl md:text-3xl font-bold">
                  {telemetry ? `${telemetry.light_pct}%` : (readingsLoading ? "Loading..." : "N/A")}
                </p>
              </div>
              
              <div className="bg-muted p-3 md:p-4 space-y-2 rounded-lg">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Leaf className="h-4 w-4 md:h-5 md:w-5" />
                  <span className="text-xs md:text-sm font-medium">Soil Moisture</span>
                </div>
                <p className="text-2xl md:text-3xl font-bold">
                  {telemetry ? `${telemetry.soil_pct}%` : (readingsLoading ? "Loading..." : "N/A")}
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
                {lastUpdated && !isNaN(lastUpdated.getTime()) ? `Last updated: ${lastUpdated.toLocaleTimeString()}` : "No data available"}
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

            {/* Error Display */}
            {readingsError && (
              <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 mt-4">
                <p className="text-destructive text-sm">
                  Error loading device data: {readingsError}
                </p>
              </div>
            )}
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

          <WateringScheduleList deviceId={(params?.id as string) || ""} />

          {/* Time Series Chart */}
          <SensorTimeSeriesChart deviceId={(params?.id as string) || ""} />

          {/* Historic Readings Section */}
          <div className="bg-card border border-border p-4 md:p-6 rounded-lg">
            <h3 className="font-semibold text-lg md:text-xl mb-2">Historic Readings</h3>
            {history.length > 0 && (
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 text-sm text-muted-foreground mb-4">
                <span>Showing {history.length} record{history.length === 1 ? '' : 's'}</span>
                <span>{hasAggregatedHistory ? 'Entries below include 3-hour averages for older data.' : 'Latest entries are raw readings.'}</span>
              </div>
            )}
            {/* Filter Buttons */}
            <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-4 md:mb-6">
              <Button
                size="sm"
                variant={selectedFilter === "all" ? "default" : "outline"}
                onClick={() => handleFilterChange("all")}
                className="text-xs md:text-sm w-full"
              >
                All
              </Button>
              <Button
                size="sm"
                variant={selectedFilter === "watering" ? "default" : "outline"}
                onClick={() => handleFilterChange("watering")}
                className="text-xs md:text-sm w-full"
              >
                <Droplet className="h-3 w-3 md:h-4 md:w-4 mr-1" />
                <span className="hidden sm:inline">Watering</span>
                <span className="sm:hidden">Water</span>
              </Button>
              <Button
                size="sm"
                variant={selectedFilter === "temperature" ? "default" : "outline"}
                onClick={() => handleFilterChange("temperature")}
                className="text-xs md:text-sm w-full"
              >
                <Thermometer className="h-3 w-3 md:h-4 md:w-4 mr-1" />
                <span className="hidden sm:inline">Temperature</span>
                <span className="sm:hidden">Temp</span>
              </Button>
              <Button
                size="sm"
                variant={selectedFilter === "humidity" ? "default" : "outline"}
                onClick={() => handleFilterChange("humidity")}
                className="text-xs md:text-sm w-full"
              >
                <Droplets className="h-3 w-3 md:h-4 md:w-4 mr-1" />
                <span className="hidden sm:inline">Humidity</span>
                <span className="sm:hidden">Humid</span>
              </Button>
              <Button
                size="sm"
                variant={selectedFilter === "light" ? "default" : "outline"}
                onClick={() => handleFilterChange("light")}
                className="text-xs md:text-sm w-full"
              >
                <Sun className="h-3 w-3 md:h-4 md:w-4 mr-1" />
                Light
              </Button>
              <Button
                size="sm"
                variant={selectedFilter === "soil" ? "default" : "outline"}
                onClick={() => handleFilterChange("soil")}
                className="text-xs md:text-sm w-full"
              >
                <Leaf className="h-3 w-3 md:h-4 md:w-4 mr-1" />
                Soil
              </Button>
            </div>

            <div className="overflow-x-auto -mx-4 md:mx-0">
              <div className="inline-block min-w-full align-middle px-4 md:px-0">
                {selectedFilter === "all" ? (
                  <table className="min-w-full w-full">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-3 px-2 md:px-4 text-sm md:text-base font-semibold text-muted-foreground whitespace-nowrap">Pump</th>
                        <th className="text-left py-3 px-2 md:px-4 text-sm md:text-base font-semibold text-muted-foreground whitespace-nowrap">Temp</th>
                        <th className="text-left py-3 px-2 md:px-4 text-sm md:text-base font-semibold text-muted-foreground whitespace-nowrap">Humidity</th>
                        <th className="text-left py-3 px-2 md:px-4 text-sm md:text-base font-semibold text-muted-foreground whitespace-nowrap">Light</th>
                        <th className="text-left py-3 px-2 md:px-4 text-sm md:text-base font-semibold text-muted-foreground whitespace-nowrap">Soil</th>
                        <th className="text-left py-3 px-2 md:px-4 text-sm md:text-base font-semibold text-muted-foreground whitespace-nowrap">Date & Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyLoading && groupedRawReadings.length === 0 && groupedAggregatedReadings.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-8 text-muted-foreground">
                            <div className="flex items-center justify-center gap-2">
                              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current"></div>
                              Loading history...
                            </div>
                          </td>
                        </tr>
                      ) : groupedRawReadings.length === 0 && groupedAggregatedReadings.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-8 text-muted-foreground">
                            No readings found
                          </td>
                        </tr>
                      ) : (
                        <>
                          {groupedRawReadings.map(reading => (
                            <tr key={reading.id} className="border-b border-border last:border-0 hover:bg-muted/50 transition-colors">
                              <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                <span className={`text-sm md:text-base font-semibold ${reading.pump ? 'text-primary' : ''}`}>
                                  {reading.pump ? 'On' : 'Off'}
                                </span>
                              </td>
                              <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                <span className="text-sm md:text-base font-semibold">{reading.temperature || '-'}</span>
                              </td>
                              <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                <span className="text-sm md:text-base font-semibold">{reading.humidity || '-'}</span>
                              </td>
                              <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                <span className="text-sm md:text-base font-semibold">{reading.light || '-'}</span>
                              </td>
                              <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                <span className="text-sm md:text-base font-semibold">{reading.soil || '-'}</span>
                              </td>
                              <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                <span className="text-sm md:text-base text-muted-foreground">{formatDate(reading.timestamp)}</span>
                              </td>
                            </tr>
                          ))}
                          {groupedAggregatedReadings.length > 0 && (
                            <>
                              <tr>
                                <td colSpan={6} className="py-3 px-2 md:px-4 text-xs md:text-sm font-medium text-muted-foreground bg-muted/40">
                                  Older entries below are averaged every 3 hours
                                </td>
                              </tr>
                              {groupedAggregatedReadings.map(reading => (
                                <tr key={reading.id} className="border-b border-border last:border-0 bg-muted/20 hover:bg-muted/40 transition-colors">
                                  <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                    <span className={`text-sm md:text-base font-semibold ${reading.pump ? 'text-primary' : ''}`}>
                                      {reading.pump ? 'On' : 'Off'}
                                    </span>
                                  </td>
                                  <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                    <span className="text-sm md:text-base font-semibold">{reading.temperature || '-'}</span>
                                  </td>
                                  <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                    <span className="text-sm md:text-base font-semibold">{reading.humidity || '-'}</span>
                                  </td>
                                  <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                    <span className="text-sm md:text-base font-semibold">{reading.light || '-'}</span>
                                  </td>
                                  <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                    <span className="text-sm md:text-base font-semibold">{reading.soil || '-'}</span>
                                  </td>
                                  <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                    <span className="text-sm md:text-base text-muted-foreground">{formatDate(reading.timestamp)}</span>
                                  </td>
                                </tr>
                              ))}
                            </>
                          )}
                        </>
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="min-w-full w-full">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-3 px-2 md:px-4 text-sm md:text-base font-semibold text-muted-foreground whitespace-nowrap">Type</th>
                        <th className="text-left py-3 px-2 md:px-4 text-sm md:text-base font-semibold text-muted-foreground whitespace-nowrap">Value</th>
                        <th className="text-left py-3 px-2 md:px-4 text-sm md:text-base font-semibold text-muted-foreground whitespace-nowrap">Date & Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyLoading && sortedRawReadings.length === 0 && sortedAggregatedReadings.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="text-center py-8 text-muted-foreground">
                            <div className="flex items-center justify-center gap-2">
                              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current"></div>
                              Loading history...
                            </div>
                          </td>
                        </tr>
                      ) : sortedRawReadings.length === 0 && sortedAggregatedReadings.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="text-center py-8 text-muted-foreground">
                            No readings found
                          </td>
                        </tr>
                      ) : (
                        <>
                          {sortedRawReadings.map(reading => (
                            <tr key={reading.id} className="border-b border-border last:border-0 hover:bg-muted/50 transition-colors">
                              <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="text-muted-foreground">{getReadingIcon(reading.type)}</span>
                                  <span className="text-sm md:text-base font-medium">{getReadingLabel(reading.type)}</span>
                                </div>
                              </td>
                              <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                <span className="text-sm md:text-base font-semibold">{reading.value}</span>
                              </td>
                              <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                <span className="text-sm md:text-base text-muted-foreground">{formatDate(reading.timestamp)}</span>
                              </td>
                            </tr>
                          ))}
                          {sortedAggregatedReadings.length > 0 && (
                            <>
                              <tr>
                                <td colSpan={3} className="py-3 px-2 md:px-4 text-xs md:text-sm font-medium text-muted-foreground bg-muted/40">
                                  Older entries below are averaged every 3 hours
                                </td>
                              </tr>
                              {sortedAggregatedReadings.map(reading => (
                                <tr key={reading.id} className="border-b border-border last:border-0 bg-muted/20 hover:bg-muted/40 transition-colors">
                                  <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                      <span className="text-muted-foreground">{getReadingIcon(reading.type)}</span>
                                      <span className="text-sm md:text-base font-medium">{getReadingLabel(reading.type)}</span>
                                    </div>
                                  </td>
                                  <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                    <span className="text-sm md:text-base font-semibold">{reading.value}</span>
                                  </td>
                                  <td className="py-3 px-2 md:px-4 whitespace-nowrap">
                                    <span className="text-sm md:text-base text-muted-foreground">{formatDate(reading.timestamp)}</span>
                                  </td>
                                </tr>
                              ))}
                            </>
                          )}
                        </>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Load More Button */}
            {hasMoreReadings && (
              <div className="flex justify-center mt-4">
                <Button 
                  variant="outline" 
                  onClick={loadMoreHistory}
                  disabled={historyLoading}
                  className="w-full md:w-auto"
                >
                  {historyLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2"></div>
                      Loading...
                    </>
                  ) : (
                    'Load More'
                  )}
                </Button>
              </div>
            )}
          </div>

          {/* Delete Device Section */}
          <div className="mt-6 pt-4 border-t border-border">
            <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-destructive mb-1">Danger Zone</h3>
                  <p className="text-xs text-muted-foreground">
                    Permanently delete this device and all associated data.
                  </p>
                </div>
                <Button 
                  variant="destructive" 
                  size="sm"
                  onClick={() => setIsDeleteModalOpen(true)}
                  className="bg-red-600 hover:bg-red-700 text-white border-red-600 hover:border-red-700"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Device
                </Button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Edit Device Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Device</DialogTitle>
          </DialogHeader>
          
          <form onSubmit={handleEditDevice} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Device Name</Label>
              <Input
                id="edit-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="e.g., Living Room Sensor"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="device-code">Device Code</Label>
              <Input
                id="device-code"
                value={device?.code || ''}
                disabled
                className="bg-muted text-muted-foreground"
                placeholder="Device code cannot be changed"
              />
              <p className="text-xs text-muted-foreground">
                Device code is unique and cannot be modified
              </p>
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
                  'Update Device'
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
            <DialogTitle className="text-red-600">Delete Device</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-muted-foreground">
              Are you sure you want to delete <strong>{device?.name}</strong>? This action cannot be undone.
            </p>
            <p className="text-sm text-muted-foreground">
              This will also remove any watering schedules and historic data associated with this device.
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
                onClick={handleDeleteDevice}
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
                    Delete Device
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
