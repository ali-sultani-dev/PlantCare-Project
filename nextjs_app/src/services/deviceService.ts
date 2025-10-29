interface ConnectDeviceRequest {
  deviceCode: string
  deviceName: string
}

interface ConnectDeviceResponse {
  success: boolean
  message: string
  device?: {
    id: string
    name: string
    code: string
    isConnected: boolean
    plantId: string | null
    createdAt: string
  }
  expressDevice?: {
    deviceId: string
    status: string
    liveReadings?: any
  }
  error?: string
  code?: string
}

export class DeviceService {
  private static baseUrl = '/api/devices'

  /**
   * Connect a device using device code
   */
  static async connectDevice(request: ConnectDeviceRequest, sessionToken?: string): Promise<ConnectDeviceResponse> {
    try {
      console.log('🌐 Making request to:', `${this.baseUrl}/connect`, 'with:', request);
      
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      
      if (sessionToken) {
        headers['Authorization'] = `Bearer ${sessionToken}`
      }
      
      const response = await fetch(`${this.baseUrl}/connect`, {
        method: 'POST',
        headers,
        body: JSON.stringify(request)
      })

      console.log('📡 Response status:', response.status);
      const data = await response.json()
      console.log('📦 Response data:', data);

      if (!response.ok) {
        return {
          success: false,
          error: data.error || 'Failed to connect device',
          message: data.message,
          code: data.code
        }
      }

      return {
        success: true,
        message: data.message,
        device: data.device,
        expressDevice: data.expressDevice
      }
    } catch (error) {
      console.error('Error connecting device:', error)
      return {
        success: false,
        error: 'Network error',
        message: 'Unable to connect to the server. Please check your internet connection.',
        code: 'NETWORK_ERROR'
      }
    }
  }

  /**
   * Get user-friendly error message based on error code
   */
  static getErrorMessage(code?: string, defaultMessage?: string): string {
    const errorMessages: Record<string, string> = {
      'DEVICE_NOT_FOUND': 'Device not found. Please check the device code and ensure the device is online.',
      'DEVICE_OFFLINE': 'Device is offline. Please check the device and ensure it\'s connected to the irrigation system.',
      'DEVICE_ALREADY_CONNECTED': 'This device is already connected to your account.',
      'DEVICE_ALREADY_TAKEN': 'This device is already connected to another account and cannot be used.',
      'EXPRESS_SERVER_ERROR': 'Unable to connect to the irrigation system. Please try again later.',
      'DATABASE_ERROR': 'Unable to save device. Please try again.',
      'INSERT_ERROR': 'Failed to connect device. Please try again.',
      'NETWORK_ERROR': 'Network error. Please check your internet connection.',
      'INTERNAL_ERROR': 'An unexpected error occurred. Please try again.'
    }

    return errorMessages[code || ''] || defaultMessage || 'An error occurred. Please try again.'
  }
}
