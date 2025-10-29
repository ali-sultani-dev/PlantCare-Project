import { useState, useEffect, useCallback } from 'react'
import { ScheduleService, WateringSchedule, CreateScheduleRequest, UpdateScheduleRequest } from '@/services/scheduleService'

interface UseSchedulesProps {
  deviceId?: string
  autoRefresh?: boolean
  refreshInterval?: number
}

export function useSchedules({ 
  deviceId, 
  autoRefresh = true, 
  refreshInterval = 30000 
}: UseSchedulesProps = {}) {
  const [schedules, setSchedules] = useState<WateringSchedule[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchSchedules = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      let fetchedSchedules: WateringSchedule[]
      
      if (deviceId) {
        fetchedSchedules = await ScheduleService.getSchedulesForDevice(deviceId)
      } else {
        fetchedSchedules = await ScheduleService.getSchedules()
      }
      
      setSchedules(fetchedSchedules)
    } catch (error: any) {
      console.error('Error fetching schedules:', error)
      setError(error.message || 'Failed to fetch schedules')
    } finally {
      setLoading(false)
    }
  }, [deviceId])

  const createSchedule = useCallback(async (scheduleData: CreateScheduleRequest) => {
    try {
      const newSchedule = await ScheduleService.createSchedule(scheduleData)
      // Re-fetch from server to ensure UI matches DB state
      await fetchSchedules()
      return newSchedule
    } catch (error: any) {
      console.error('Error creating schedule:', error)
      setError(error.message || 'Failed to create schedule')
      throw error
    }
  }, [fetchSchedules])

  const updateSchedule = useCallback(async (scheduleId: string, updateData: UpdateScheduleRequest) => {
    try {
      const updatedSchedule = await ScheduleService.updateSchedule(scheduleId, updateData)
      // Re-fetch to ensure we have the latest data from server
      await fetchSchedules()
      return updatedSchedule
    } catch (error: any) {
      console.error('Error updating schedule:', error)
      setError(error.message || 'Failed to update schedule')
      throw error
    }
  }, [fetchSchedules])

  const deleteSchedule = useCallback(async (scheduleId: string) => {
    try {
      await ScheduleService.deleteSchedule(scheduleId)
      setSchedules(prev => prev.filter(schedule => schedule.id !== scheduleId))
    } catch (error: any) {
      console.error('Error deleting schedule:', error)
      setError(error.message || 'Failed to delete schedule')
      throw error
    }
  }, [])

  const toggleSchedule = useCallback(async (scheduleId: string) => {
    const schedule = schedules.find(s => s.id === scheduleId)
    if (!schedule) return

    return updateSchedule(scheduleId, { is_active: !schedule.is_active })
  }, [schedules, updateSchedule])

  // Auto-refresh
  useEffect(() => {
    if (!autoRefresh) return

    fetchSchedules()
    const interval = setInterval(fetchSchedules, refreshInterval)
    return () => clearInterval(interval)
  }, [autoRefresh, refreshInterval, fetchSchedules])

  return {
    schedules,
    loading,
    error,
    fetchSchedules,
    createSchedule,
    updateSchedule,
    deleteSchedule,
    toggleSchedule
  }
}