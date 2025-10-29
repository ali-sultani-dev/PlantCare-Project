import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { Device } from '@/types/plant'

export function useDevices() {
  const [devices, setDevices] = useState<Device[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchDevices = async () => {
    try {
      setLoading(true)
      const { data: { user } } = await supabase.auth.getUser()
      
      if (!user) {
        setDevices([])
        return
      }

      const { data, error } = await supabase
        .from('devices')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      const formattedDevices: Device[] = data.map(device => ({
        id: device.id,
        name: device.name,
        code: device.code,
        isConnected: device.is_connected,
        plantId: device.plant_id,
        createdAt: new Date(device.created_at),
      }))

      setDevices(formattedDevices)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch devices')
    } finally {
      setLoading(false)
    }
  }

  const addDevice = async (device: Omit<Device, 'id' | 'createdAt'>) => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      const { data, error } = await supabase
        .from('devices')
        .insert({
          user_id: user.id,
          name: device.name,
          code: device.code,
          is_connected: device.isConnected,
          plant_id: device.plantId,
        })
        .select()
        .single()

      if (error) throw error

      const newDevice: Device = {
        id: data.id,
        name: data.name,
        code: data.code,
        isConnected: data.is_connected,
        plantId: data.plant_id,
        createdAt: new Date(data.created_at),
      }

      setDevices(prev => [newDevice, ...prev])
      return { success: true, device: newDevice }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add device')
      return { success: false, error: err instanceof Error ? err.message : 'Failed to add device' }
    }
  }

  const updateDevice = async (id: string, updates: Partial<Omit<Device, 'id' | 'createdAt'>>) => {
    try {
      const { data, error } = await supabase
        .from('devices')
        .update({
          name: updates.name,
          code: updates.code,
          is_connected: updates.isConnected,
          plant_id: updates.plantId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single()

      if (error) throw error

      const updatedDevice: Device = {
        id: data.id,
        name: data.name,
        code: data.code,
        isConnected: data.is_connected,
        plantId: data.plant_id,
        createdAt: new Date(data.created_at),
      }

      setDevices(prev => prev.map(device => device.id === id ? updatedDevice : device))
      return { success: true, device: updatedDevice }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update device')
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update device' }
    }
  }

  const deleteDevice = async (id: string) => {
    try {
      const { error } = await supabase
        .from('devices')
        .delete()
        .eq('id', id)

      if (error) throw error

      setDevices(prev => prev.filter(device => device.id !== id))
      return { success: true }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete device')
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete device' }
    }
  }

  const connectToPlant = async (deviceId: string, plantId: string) => {
    try {
      const { error } = await supabase
        .from('devices')
        .update({ plant_id: plantId })
        .eq('id', deviceId)

      if (error) throw error

      setDevices(prev => prev.map(device => 
        device.id === deviceId ? { ...device, plantId } : device
      ))
      return { success: true }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect device')
      return { success: false, error: err instanceof Error ? err.message : 'Failed to connect device' }
    }
  }

  useEffect(() => {
    fetchDevices()
  }, [])

  return {
    devices,
    loading,
    error,
    addDevice,
    updateDevice,
    deleteDevice,
    connectToPlant,
    refetch: fetchDevices,
  }
}
