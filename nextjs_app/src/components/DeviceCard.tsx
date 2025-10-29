import Link from "next/link";
import { Device } from "@/types/plant";
import { Thermometer, Droplets, Sun, Leaf } from "lucide-react";
import { useDeviceReadings } from "@/hooks/useDeviceReadings";

interface DeviceCardProps {
  device: Device;
}

const DeviceCard = ({ device }: DeviceCardProps) => {
  // Fetch real-time readings for this device
  const { telemetry, deviceStatus, loading: readingsLoading, error } = useDeviceReadings({ 
    deviceId: device.id, 
    autoRefresh: true, 
    refreshInterval: 60000, // Refresh every minute for cards
    includeHistory: false
  });

  // Determine if device is online based on Express server status
  const isOnline = deviceStatus?.status === 'online';

  return (
    <Link
      href={`/devices/${device.id}`}
      className="block bg-card border border-border p-4 md:p-6 hover:shadow-lg transition-all hover:scale-[1.02] rounded-lg"
    >
      <div className="flex items-center justify-between mb-3 md:mb-4">
        <h3 className="font-semibold text-lg md:text-xl">{device.name}</h3>
        <span className={`px-2 py-1 text-xs font-medium rounded ${
          isOnline ? "bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400" : "bg-muted text-muted-foreground"
        }`}>
          {isOnline ? "Online" : "Offline"}
        </span>
      </div>
      
      <div className="grid grid-cols-2 gap-3 md:gap-4">
        <div className="flex items-center gap-2 bg-muted p-2 md:p-3 rounded">
          <Thermometer className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm md:text-base">
            {readingsLoading ? "..." : telemetry ? `${telemetry.temp_c}°C` : "N/A"}
          </span>
        </div>
        <div className="flex items-center gap-2 bg-muted p-2 md:p-3 rounded">
          <Droplets className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm md:text-base">
            {readingsLoading ? "..." : telemetry ? `${telemetry.humidity_pct}%` : "N/A"}
          </span>
        </div>
        <div className="flex items-center gap-2 bg-muted p-2 md:p-3 rounded">
          <Sun className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm md:text-base">
            {readingsLoading ? "..." : telemetry ? `${telemetry.light_pct}%` : "N/A"}
          </span>
        </div>
        <div className="flex items-center gap-2 bg-muted p-2 md:p-3 rounded">
          <Leaf className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm md:text-base">
            {readingsLoading ? "..." : telemetry ? `${telemetry.soil_pct}%` : "N/A"}
          </span>
        </div>
      </div>
    </Link>
  );
};

export default DeviceCard;
