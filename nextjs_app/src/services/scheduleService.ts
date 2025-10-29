export interface WateringSchedule {
    id: string
    device_id: string
    duration: number
    frequency: number
    frequency_unit: 'minutes' | 'hours' | 'days' | 'weeks'
    is_active: boolean
    last_executed?: string
    created_at: string
    updated_at?: string
  }
  
  export interface CreateScheduleRequest {
    device_id: string
    duration: number
    frequency: number
    frequency_unit: 'minutes' | 'hours' | 'days' | 'weeks'
    is_active?: boolean
  }
  
  export interface UpdateScheduleRequest {
    duration?: number
    frequency?: number
    frequency_unit?: 'minutes' | 'hours' | 'days' | 'weeks'
    is_active?: boolean
  }
  
  export class ScheduleService {
    private static baseUrl = '/api/schedules'
  
  static async getSchedules(): Promise<WateringSchedule[]> {
    const response = await fetch(this.baseUrl)
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to fetch schedules');
    }
    const data = await response.json()
    return data.schedules || []
  }

  static async getSchedulesForDevice(deviceId: string): Promise<WateringSchedule[]> {
    const response = await fetch(`${this.baseUrl}/device/${deviceId}`)
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to fetch schedules for device');
    }
    const data = await response.json()
    return data.schedules || []
  }
  
    static async createSchedule(scheduleData: CreateScheduleRequest): Promise<WateringSchedule> {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scheduleData)
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Failed to create schedule')
      }
      return data.schedule
    }
  
  static async updateSchedule(scheduleId: string, updateData: UpdateScheduleRequest): Promise<WateringSchedule> {
    const response = await fetch(`${this.baseUrl}/${scheduleId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updateData)
    })
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to update schedule');
    }
    const data = await response.json()
    return data.schedule
  }

  static async deleteSchedule(scheduleId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${scheduleId}`, {
      method: 'DELETE'
    })
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to delete schedule');
    }
  }
  }