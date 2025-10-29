import { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDeviceReadings } from '@/hooks/useDeviceReadings';
import { format, subDays } from 'date-fns';

interface SensorTimeSeriesChartProps {
  deviceId: string;
}

type SensorType = 'all' | 'temperature' | 'humidity' | 'light' | 'soilMoisture';

interface ChartDataPoint {
  timestamp: string;
  temperature: number | null;
  humidity: number | null;
  light: number | null;
  soilMoisture: number | null;
  time: string;
}

export default function SensorTimeSeriesChart({ deviceId }: SensorTimeSeriesChartProps) {
  const [selectedSensor, setSelectedSensor] = useState<SensorType>('all');
  const [chartData, setChartData] = useState<ChartDataPoint[]>([]);
  
  const { timeseries, loading: readingsLoading, fetchTimeseries } = useDeviceReadings({ 
    deviceId, 
    autoRefresh: false,
    includeHistory: false
  });

  // Process timeseries data for chart
  useEffect(() => {
    console.log('📊 Processing timeseries data:', timeseries.length, 'points');
    
    if (!timeseries.length) {
      console.log('📊 No timeseries data available');
      setChartData([]);
      return;
    }

    const oneMonthAgo = subDays(new Date(), 30);
    
    // Filter and validate data points (last 30 days)
    const validData = timeseries.filter(point => {
      if (!point.time) return false;
      
      const date = new Date(point.time);
      if (isNaN(date.getTime())) {
        console.warn('📊 Invalid timestamp:', point.time);
        return false;
      }
      
      return date >= oneMonthAgo;
    });

    console.log('📊 Valid data points (last 30 days):', validData.length);

    // Sort by timestamp (oldest first for proper line chart)
    const sortedData = validData.sort((a, b) => {
      const dateA = new Date(a.time);
      const dateB = new Date(b.time);
      return dateA.getTime() - dateB.getTime();
    });

    // Group data by hour to reduce number of points
    const hourlyData = new Map<string, {
      timestamp: string;
      temperature: number[];
      humidity: number[];
      light: number[];
      soilMoisture: number[];
      count: number;
    }>();

    sortedData.forEach(point => {
      const date = new Date(point.time);
      const hourKey = format(date, 'yyyy-MM-dd-HH'); // Group by hour
      
      if (!hourlyData.has(hourKey)) {
        hourlyData.set(hourKey, {
          timestamp: point.time,
          temperature: [],
          humidity: [],
          light: [],
          soilMoisture: [],
          count: 0
        });
      }
      
      const hourData = hourlyData.get(hourKey)!;
      if (point.temp_c !== null && point.temp_c !== undefined) hourData.temperature.push(point.temp_c);
      if (point.humidity_pct !== null && point.humidity_pct !== undefined) hourData.humidity.push(point.humidity_pct);
      if (point.light_pct !== null && point.light_pct !== undefined) hourData.light.push(point.light_pct);
      if (point.soil_pct !== null && point.soil_pct !== undefined) hourData.soilMoisture.push(point.soil_pct);
      hourData.count++;
    });

    // Convert hourly data to chart format with averages
    const processedData: ChartDataPoint[] = Array.from(hourlyData.values()).map(hourData => {
      const date = new Date(hourData.timestamp);
      return {
        timestamp: hourData.timestamp,
        temperature: hourData.temperature.length > 0 ? 
          hourData.temperature.reduce((sum, val) => sum + val, 0) / hourData.temperature.length : null,
        humidity: hourData.humidity.length > 0 ? 
          hourData.humidity.reduce((sum, val) => sum + val, 0) / hourData.humidity.length : null,
        light: hourData.light.length > 0 ? 
          hourData.light.reduce((sum, val) => sum + val, 0) / hourData.light.length : null,
        soilMoisture: hourData.soilMoisture.length > 0 ? 
          hourData.soilMoisture.reduce((sum, val) => sum + val, 0) / hourData.soilMoisture.length : null,
        time: format(date, 'MMM dd HH:mm')
      };
    });

    console.log('📊 Processed chart data (hourly grouped):', processedData.length, 'points');
    setChartData(processedData);
  }, [timeseries]);

  // Fetch data when device changes (always 30 days)
  useEffect(() => {
    if (deviceId) {
      console.log('📊 Fetching timeseries data for device:', deviceId, 'range: 30d');
      fetchTimeseries('telemetry', '30d');
    }
  }, [deviceId, fetchTimeseries]);

  const formatTooltipValue = (value: number | null, unit: string) => {
    if (value === null || value === undefined) return 'N/A';
    return `${value.toFixed(1)}${unit}`;
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      let formattedTime = label;
      try {
        const matchingPoint = chartData.find(point => point.time === label);

        if (matchingPoint) {
          const originalDate = new Date(matchingPoint.timestamp);
          if (!isNaN(originalDate.getTime())) {
            formattedTime = format(originalDate, 'MMM dd, yyyy HH:mm');
          }
        } else {
          const date = new Date(label);
          if (!isNaN(date.getTime())) {
            formattedTime = format(date, 'MMM dd, yyyy HH:mm');
          }
        }
      } catch (error) {
        console.warn('📊 Error formatting tooltip time:', error);
      }

      return (
        <div className="bg-card border border-border rounded-lg p-3 shadow-lg">
          <p className="text-sm font-medium text-muted-foreground mb-2">
            {formattedTime}
          </p>
          <div className="space-y-1">
            {payload.map((entry: any, index: number) => (
              <div key={index} className="flex items-center gap-2">
                <div 
                  className="w-3 h-3 rounded-full" 
                  style={{ backgroundColor: entry.color }}
                />
                <span className="text-sm font-medium">
                  {entry.dataKey === 'temperature' && 'Temperature'}
                  {entry.dataKey === 'humidity' && 'Humidity'}
                  {entry.dataKey === 'light' && 'Light'}
                  {entry.dataKey === 'soilMoisture' && 'Soil Moisture'}
                </span>
                <span className="text-sm text-muted-foreground">
                  {formatTooltipValue(entry.value, 
                    entry.dataKey === 'temperature' ? '°C' : '%'
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }
    return null;
  };

  if (readingsLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Sensor Readings Over Time</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!chartData.length) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Sensor Readings</CardTitle>
            <Select value={selectedSensor} onValueChange={(value: SensorType) => setSelectedSensor(value)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sensors</SelectItem>
                <SelectItem value="temperature">Temperature</SelectItem>
                <SelectItem value="humidity">Humidity</SelectItem>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="soilMoisture">Soil Moisture</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-64 text-muted-foreground">
            <div className="text-center">
              <p className="mb-2">No sensor data available for the last 30 days.</p>
              <p className="text-sm">Check if your device is sending data or try a different sensor type.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Filter chart data based on selected sensor type
  const getFilteredData = () => {
    if (selectedSensor === 'all') {
      return chartData;
    }
    
    return chartData.map(point => {
      const filteredPoint = { ...point };
      if (selectedSensor !== 'temperature') filteredPoint.temperature = null;
      if (selectedSensor !== 'humidity') filteredPoint.humidity = null;
      if (selectedSensor !== 'light') filteredPoint.light = null;
      if (selectedSensor !== 'soilMoisture') filteredPoint.soilMoisture = null;
      return filteredPoint;
    });
  };

  const filteredData = getFilteredData();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Sensor Readings</CardTitle>
          <Select value={selectedSensor} onValueChange={(value: SensorType) => setSelectedSensor(value)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sensors</SelectItem>
              <SelectItem value="temperature">Temperature</SelectItem>
              <SelectItem value="humidity">Humidity</SelectItem>
              <SelectItem value="light">Light</SelectItem>
              <SelectItem value="soilMoisture">Soil Moisture</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={filteredData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
              <XAxis 
                dataKey="time" 
                tick={{ fontSize: 12 }}
                tickLine={{ stroke: 'hsl(var(--muted-foreground))' }}
                axisLine={{ stroke: 'hsl(var(--muted-foreground))' }}
              />
              <YAxis 
                tick={{ fontSize: 12 }}
                tickLine={{ stroke: 'hsl(var(--muted-foreground))' }}
                axisLine={{ stroke: 'hsl(var(--muted-foreground))' }}
                domain={[0, 100]}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              {selectedSensor === 'all' || selectedSensor === 'temperature' ? (
                <Line
                  type="monotone"
                  dataKey="temperature"
                  stroke="#ef4444"
                  strokeWidth={2}
                  dot={{ r: 4 }}
                  connectNulls={false}
                  name="Temperature (°C)"
                />
              ) : null}
              {selectedSensor === 'all' || selectedSensor === 'humidity' ? (
                <Line
                  type="monotone"
                  dataKey="humidity"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={{ r: 4 }}
                  connectNulls={false}
                  name="Humidity (%)"
                />
              ) : null}
              {selectedSensor === 'all' || selectedSensor === 'light' ? (
                <Line
                  type="monotone"
                  dataKey="light"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={{ r: 4 }}
                  connectNulls={false}
                  name="Light (%)"
                />
              ) : null}
              {selectedSensor === 'all' || selectedSensor === 'soilMoisture' ? (
                <Line
                  type="monotone"
                  dataKey="soilMoisture"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 4 }}
                  connectNulls={false}
                  name="Soil Moisture (%)"
                />
              ) : null}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
