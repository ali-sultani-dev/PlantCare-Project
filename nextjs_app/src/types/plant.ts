export interface Plant {
  id: string;
  name: string;
  description: string;
  image?: string;
  deviceId?: string;
  scientific_name?: string;
  plant_family?: string;
  optimal_temperature?: string;
  optimal_humidity?: string;
  optimal_light?: string;
  optimal_soil_moisture?: string;
  watering_frequency?: string;
  care_instructions?: string;
  createdAt: Date;
}

export interface Device {
  id: string;
  name: string;
  code: string;
  plantId?: string;
  temperature?: number;
  humidity?: number;
  lightExposure?: number;
  soilMoisture?: number;
  isConnected: boolean;
  createdAt: Date;
}

export interface WateringSchedule {
  id: string;
  deviceId: string;
  interval: number;
  unit: 'minute' | 'hour' | 'day' | 'week' | 'month';
  duration: number; // Duration in seconds
  isActive: boolean;
  isPaused: boolean;
  createdAt: Date;
}
