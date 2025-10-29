interface DeviceTelemetry {
  device_id: string
  soil_mv: number
  soil_pct: number
  light_mv: number
  light_pct: number
  temp_c: number
  humidity_pct: number
  pump_running: boolean
  fw_version: string
  timestamp: string
}

interface DeviceHistoryEntry {
  device_id: string
  soil_mv: number
  soil_pct: number
  light_mv: number
  light_pct: number
  temp_c: number
  humidity_pct: number
  pump_running: boolean
  fw_version: string
  timestamp: string
  time?: string
}

interface TelemetryResponse {
  success: boolean
  device: {
    id: string
    name: string
    code: string
  }
  telemetry: DeviceTelemetry | null
  timestamp: string
}

interface HistoryResponse {
  success: boolean
  device: {
    id: string
    name: string
    code: string
  }
  history: DeviceHistoryEntry[]
  count: number
  pagination?: {
    page: number
    limit: number
    total?: number
    hasMore?: boolean
  }
  meta?: Record<string, any>
  hybrid?: boolean
  timestamp: string
}

interface PumpControlResponse {
  success: boolean
  device: {
    id: string
    name: string
    code: string
  }
  pumpControl: {
    action: 'start' | 'stop'
    duration: number
    result: any
  }
  timestamp: string
}

interface TimeseriesDataPoint {
  time: string
  device_id: string
  soil_mv?: number
  soil_pct?: number
  light_mv?: number
  light_pct?: number
  temp_c?: number
  humidity_pct?: number
  pump_running?: boolean
  fw_version?: string
}

interface TimeseriesQueryOptions {
  page?: number
  limit?: number
  aggregated?: boolean | 'auto'
  hybrid?: boolean
  resolution?: string
  order?: 'asc' | 'desc'
  fields?: string[]
  before?: string
}

interface TimeseriesResponse {
  success: boolean
  device: {
    id: string
    name: string
    code: string
  }
  dataType: 'telemetry' | 'status' | 'pump-events'
  range: string
  count: number
  data: TimeseriesDataPoint[]
  pagination?: {
    page: number
    limit: number
    total?: number
    hasMore?: boolean
  }
  meta?: Record<string, any>
  timestamp: string
}

interface DeviceStatusResponse {
  success: boolean
  device: {
    id: string
    name: string
    code: string
  }
  status: 'online' | 'offline'
  lastStatusUpdate?: string
  latestTelemetry?: DeviceTelemetry
  message?: string
  timestamp: string
}

export class DeviceReadingsService {
  private static baseUrl = '/api/devices'

  /**
   * Get current telemetry for a device
   */
  static async getTelemetry(deviceId: string, sessionToken: string): Promise<TelemetryResponse> {
    try {
      console.log('📊 Fetching telemetry for device:', deviceId)
      
      const response = await fetch(`${this.baseUrl}/${deviceId}/telemetry`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        }
      })

      console.log('📡 Telemetry response status:', response.status)
      const data = await response.json()
      console.log('📦 Telemetry data:', data)

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch telemetry')
      }

      return data
    } catch (error: any) {
      console.error('Error fetching device telemetry:', error)
      throw error
    }
  }

  /**
   * Get history for a device
   */
  static async getHistory(
    deviceId: string,
    sessionToken: string,
    page: number = 1,
    limit: number = 50,
    hybrid: boolean = true,
    resolution?: string
  ): Promise<HistoryResponse> {
    try {
      console.log('📈 Fetching history for device:', deviceId, 'page:', page, 'limit:', limit, 'hybrid:', hybrid, 'resolution:', resolution)
      
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        hybrid: String(hybrid)
      })

      if (resolution) {
        params.set('resolution', resolution)
      }
      
      const response = await fetch(`${this.baseUrl}/${deviceId}/history?${params.toString()}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        }
      })

      console.log('📡 History response status:', response.status)
      const data = await response.json()
      console.log('📦 History data:', data)

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch history')
      }

      return data
    } catch (error: any) {
      console.error('Error fetching device history:', error)
      throw error
    }
  }

  /**
   * Control device pump
   */
  static async controlPump(
    deviceId: string, 
    action: 'start' | 'stop', 
    duration: number = 5000,
    sessionToken: string
  ): Promise<PumpControlResponse> {
    try {
      console.log('🚰 Controlling pump for device:', deviceId, 'action:', action, 'duration:', duration)
      
      const response = await fetch(`${this.baseUrl}/${deviceId}/pump`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action,
          duration
        })
      })

      console.log('📡 Pump control response status:', response.status)
      const data = await response.json()
      console.log('📦 Pump control data:', data)

      if (!response.ok) {
        throw new Error(data.error || 'Failed to control pump')
      }

      return data
    } catch (error: any) {
      console.error('Error controlling device pump:', error)
      throw error
    }
  }

  /**
   * Get timeseries data for a device
   */
  static async getTimeseries(
    deviceId: string, 
    dataType: 'telemetry' | 'status' | 'pump-events' = 'telemetry',
    range: string = '30d',
    sessionToken: string,
    options: TimeseriesQueryOptions = {}
  ): Promise<TimeseriesResponse> {
    try {
      console.log('📈 Fetching timeseries for device:', deviceId, 'type:', dataType, 'range:', range, 'options:', options)
      
      const params = new URLSearchParams({
        type: dataType,
        range
      })

      if (options.page !== undefined) params.set('page', String(options.page))
      if (options.limit !== undefined) params.set('limit', String(options.limit))
      if (options.aggregated !== undefined) params.set('aggregated', String(options.aggregated))
      if (options.hybrid !== undefined) params.set('hybrid', String(options.hybrid))
      if (options.resolution) params.set('resolution', options.resolution)
      if (options.order) params.set('order', options.order)
      if ((options as any).before) params.set('before', String((options as any).before))
      if (options.fields && options.fields.length) {
        options.fields.forEach(field => params.append('fields', field))
      }
      
      const response = await fetch(`${this.baseUrl}/${deviceId}/timeseries?${params.toString()}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        }
      })

      console.log('📡 Timeseries response status:', response.status)
      const data = await response.json()
      console.log('📦 Timeseries data:', data)

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch timeseries data')
      }

      return data
    } catch (error: any) {
      console.error('Error fetching device timeseries:', error)
      throw error
    }
  }

  /**
   * Get device status from Express server
   */
  static async getDeviceStatus(
    deviceId: string,
    sessionToken: string
  ): Promise<DeviceStatusResponse> {
    try {
      console.log('📡 Fetching device status for:', deviceId)
      
      const response = await fetch(`${this.baseUrl}/${deviceId}/status`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        }
      })

      console.log('📡 Device status response:', response.status)
      const data = await response.json()
      console.log('📦 Device status data:', data)

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch device status')
      }

      return data
    } catch (error: any) {
      console.error('Error fetching device status:', error)
      throw error
    }
  }
}

export type { DeviceTelemetry, DeviceHistoryEntry, TelemetryResponse, HistoryResponse, PumpControlResponse, TimeseriesDataPoint, TimeseriesResponse, DeviceStatusResponse, TimeseriesQueryOptions }
