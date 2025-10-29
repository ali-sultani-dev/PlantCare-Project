import { useState, useEffect, useCallback, useRef } from 'react'
import { DeviceReadingsService, DeviceTelemetry, DeviceHistoryEntry, TimeseriesDataPoint, DeviceStatusResponse } from '@/services/deviceReadingsService'
import { useAuth } from './useAuth'

interface UseDeviceReadingsProps {
  deviceId: string
  autoRefresh?: boolean
  refreshInterval?: number // in milliseconds
  includeHistory?: boolean
}

const HISTORY_PAGE_SIZE = 50
const AGGREGATED_RESOLUTION = '3h'

export function useDeviceReadings({
  deviceId,
  autoRefresh = true,
  refreshInterval = 30000, // 30 seconds
  includeHistory = true
}: UseDeviceReadingsProps) {
  const { session } = useAuth()
  const [telemetry, setTelemetry] = useState<DeviceTelemetry | null>(null)
  const [history, setHistory] = useState<DeviceHistoryEntry[]>([])
  const [timeseries, setTimeseries] = useState<TimeseriesDataPoint[]>([])
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatusResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [historyPage, setHistoryPage] = useState(1)
  const [historyHasMore, setHistoryHasMore] = useState(true)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [hasAggregatedHistory, setHasAggregatedHistory] = useState(false)
  const [rawHistoryCutoff, setRawHistoryCutoff] = useState<string | null>(null)
  const historyRef = useRef<DeviceHistoryEntry[]>([])

  const fetchTelemetry = useCallback(async () => {
    if (!session?.access_token) {
      setError('Authentication required')
      return
    }

    if (!deviceId || deviceId.trim() === '') {
      // Don't fetch if no device ID is provided
      return
    }

    setLoading(true)
    setError(null)

    try {
      console.log('🔄 Fetching telemetry for device:', deviceId)
      const response = await DeviceReadingsService.getTelemetry(deviceId, session.access_token)

      if (response.success && response.telemetry) {
        setTelemetry(response.telemetry)
        setLastUpdated(new Date())
        console.log('✅ Telemetry updated:', response.telemetry)
      } else {
        setError('No telemetry data available')
      }
    } catch (error: any) {
      console.error('❌ Error fetching telemetry:', error)
      setError(error.message || 'Failed to fetch telemetry')
    } finally {
      setLoading(false)
    }
  }, [deviceId, session?.access_token])

  const fetchHistory = useCallback(async (page: number = 1, append: boolean = false) => {
    if (!session?.access_token) {
      setError('Authentication required')
      return
    }

    if (!deviceId || deviceId.trim() === '') {
      return
    }

    setHistoryLoading(true)
    if (!append) {
      setError(null)
    }

    try {
      const isAggregated = page > 1

      let before: string | undefined
      if (isAggregated && historyRef.current.length) {
        const oldestExisting = historyRef.current[historyRef.current.length - 1]
        const rawTime = oldestExisting?.timestamp || (oldestExisting as any)?.time
        if (rawTime) {
          const oldestDate = new Date(rawTime)
          if (!Number.isNaN(oldestDate.getTime())) {
            before = oldestDate.toISOString()
          }
        }
      }

      const response = await DeviceReadingsService.getTimeseries(
        deviceId,
        'telemetry',
        '30d',
        session.access_token,
        {
          page: isAggregated ? 1 : page,
          limit: HISTORY_PAGE_SIZE,
          aggregated: isAggregated,
          hybrid: false,
          resolution: isAggregated ? AGGREGATED_RESOLUTION : 'raw',
          order: 'desc',
          fields: ['temp_c', 'humidity_pct', 'light_pct', 'soil_pct', 'pump_running'],
          before
        }
      )

      if (response.success && response.data) {
        const historyEntries: DeviceHistoryEntry[] = response.data.map(entry => {
          const pumpValue = (entry as any).pump_running
          const pumpOn = pumpValue === true
            || pumpValue === 'true'
            || pumpValue === 1
            || pumpValue === '1'
            || pumpValue === 'on'
            || pumpValue === 'running'

          return {
            device_id: entry.device_id,
            soil_mv: entry.soil_mv ?? 0,
            soil_pct: entry.soil_pct ?? 0,
            light_mv: entry.light_mv ?? 0,
            light_pct: entry.light_pct ?? 0,
            temp_c: entry.temp_c ?? 0,
            humidity_pct: entry.humidity_pct ?? 0,
            pump_running: pumpOn,
            fw_version: entry.fw_version ?? '',
            timestamp: entry.time
          }
        })

        historyEntries.sort((a, b) => {
          const timeA = new Date(a.timestamp).getTime()
          const timeB = new Date(b.timestamp).getTime()
          return timeB - timeA
        })

        if (page === 1) {
          setHasAggregatedHistory(false)
          setRawHistoryCutoff(historyEntries.length ? historyEntries[historyEntries.length - 1].timestamp : null)
          historyRef.current = historyEntries
          setHistory(historyEntries)
        } else {
          historyRef.current = [...historyRef.current, ...historyEntries]
          setHistory(prev => [...prev, ...historyEntries])
          setHasAggregatedHistory(true)
        }

        if (response.pagination) {
          const hasMore = response.pagination.hasMore ?? (historyEntries.length === HISTORY_PAGE_SIZE)
          setHistoryHasMore(hasMore)
        } else {
          setHistoryHasMore(historyEntries.length === HISTORY_PAGE_SIZE)
        }

        setHistoryPage(page)
        console.log('✅ History updated:', historyEntries.length, 'entries', append ? '(appended)' : '(replaced)')
      } else if (!append) {
        setHistory([])
        historyRef.current = []
        setHistoryHasMore(false)
        setError('No history data available')
      }
    } catch (error: any) {
      console.error('❌ Error fetching history:', error)
      if (!append) {
        setHistory([])
        historyRef.current = []
      }
      setError(error.message || 'Failed to fetch history')
    } finally {
      setHistoryLoading(false)
    }
  }, [deviceId, session?.access_token])

  const fetchTimeseries = useCallback(async (
    dataType: 'telemetry' | 'status' | 'pump-events' = 'telemetry',
    range: string = '30d'
  ) => {
    if (!session?.access_token) {
      setError('Authentication required')
      return
    }

    setLoading(true)
    setError(null)

    try {
      console.log('🔄 Fetching timeseries for device:', deviceId, 'type:', dataType, 'range:', range)
      const response = await DeviceReadingsService.getTimeseries(deviceId, dataType, range, session.access_token)

      if (response.success && response.data) {
        setTimeseries(response.data)
        console.log('✅ Timeseries updated:', response.data.length, 'data points')
      } else {
        setError('No timeseries data available')
      }
    } catch (error: any) {
      console.error('❌ Error fetching timeseries:', error)
      setError(error.message || 'Failed to fetch timeseries')
    } finally {
      setLoading(false)
    }
  }, [deviceId, session?.access_token])

  const fetchDeviceStatus = useCallback(async () => {
    if (!session?.access_token) {
      setError('Authentication required')
      return
    }

    if (!deviceId || deviceId.trim() === '') {
      // Don't fetch if no device ID is provided
      return
    }

    setLoading(true)
    setError(null)

    try {
      console.log('🔄 Fetching device status for:', deviceId)
      const response = await DeviceReadingsService.getDeviceStatus(deviceId, session.access_token)

      if (response.success) {
        setDeviceStatus(response)
        console.log('✅ Device status updated:', response.status)
      } else {
        setError('No device status available')
      }
    } catch (error: any) {
      console.error('❌ Error fetching device status:', error)
      setError(error.message || 'Failed to fetch device status')
    } finally {
      setLoading(false)
    }
  }, [deviceId, session?.access_token])

  const controlPump = useCallback(async (action: 'start' | 'stop', duration: number = 5000) => {
    if (!session?.access_token) {
      setError('Authentication required')
      return false
    }

    setLoading(true)
    setError(null)

    try {
      console.log('🚰 Controlling pump:', action, 'duration:', duration)
      const response = await DeviceReadingsService.controlPump(deviceId, action, duration, session.access_token)

      if (response.success) {
        console.log('✅ Pump control successful:', response.pumpControl)
        // Refresh telemetry to get updated pump status
        await fetchTelemetry()
        return true
      } else {
        setError('Failed to control pump')
        return false
      }
    } catch (error: any) {
      console.error('❌ Error controlling pump:', error)
      setError(error.message || 'Failed to control pump')
      return false
    } finally {
      setLoading(false)
    }
  }, [deviceId, session?.access_token, fetchTelemetry])

  const loadMoreHistory = useCallback(async () => {
    if (!includeHistory || !historyHasMore || historyLoading) {
      return
    }

    await fetchHistory(historyPage + 1, true)
  }, [fetchHistory, historyHasMore, historyLoading, historyPage, includeHistory])

  // Auto-refresh telemetry and device status
  useEffect(() => {
    if (!autoRefresh || !session?.access_token || !deviceId || deviceId.trim() === '') return

    // Initial fetch
    fetchTelemetry()
    fetchDeviceStatus()
    if (includeHistory) {
      fetchHistory(1, false)
    }

    // Set up interval for both telemetry and device status
    const interval = setInterval(() => {
      fetchTelemetry()
      fetchDeviceStatus()
    }, refreshInterval)

    return () => clearInterval(interval)
  }, [autoRefresh, refreshInterval, fetchTelemetry, fetchDeviceStatus, fetchHistory, session?.access_token, deviceId, includeHistory])

  // Fetch timeseries for charts when device changes
  useEffect(() => {
    if (deviceId && deviceId.trim() !== '') {
      fetchTimeseries('telemetry', '30d')
    }
  }, [deviceId, fetchTimeseries])

  const refresh = useCallback(async () => {
    await Promise.all([
      fetchTelemetry(),
      fetchDeviceStatus(),
      includeHistory ? fetchHistory(1, false) : Promise.resolve()
    ])
  }, [fetchTelemetry, fetchDeviceStatus, fetchHistory, includeHistory])

  return {
    telemetry,
    history,
    timeseries,
    deviceStatus,
    loading,
    error,
    lastUpdated,
    fetchTelemetry,
    fetchHistory,
    fetchTimeseries,
    fetchDeviceStatus,
    controlPump,
    refresh,
    historyPage,
    historyHasMore,
    hasAggregatedHistory,
    rawHistoryCutoff,
    historyLoading,
    loadMoreHistory
  }
}
