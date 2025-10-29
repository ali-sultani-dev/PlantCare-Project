import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { Plant } from '@/types/plant'

export function usePlants() {
  const [plants, setPlants] = useState<Plant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchPlants = async () => {
    try {
      setLoading(true)
      const { data: { user } } = await supabase.auth.getUser()
      
      if (!user) {
        setPlants([])
        return
      }

      const { data, error } = await supabase
        .from('plants')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      const formattedPlants: Plant[] = data.map(plant => ({
        id: plant.id,
        name: plant.name,
        description: plant.description,
        image: plant.image_url,
        scientific_name: plant.scientific_name,
        plant_family: plant.plant_family,
        optimal_temperature: plant.optimal_temperature,
        optimal_humidity: plant.optimal_humidity,
        optimal_light: plant.optimal_light,
        optimal_soil_moisture: plant.optimal_soil_moisture,
        watering_frequency: plant.watering_frequency,
        care_instructions: plant.care_instructions,
        createdAt: new Date(plant.created_at),
      }))

      setPlants(formattedPlants)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch plants')
    } finally {
      setLoading(false)
    }
  }

  const addPlant = async (plant: Omit<Plant, 'id' | 'createdAt'>) => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      const { data, error } = await supabase
        .from('plants')
        .insert({
          user_id: user.id,
          name: plant.name,
          description: plant.description,
          image_url: plant.image,
          scientific_name: plant.scientific_name,
          plant_family: plant.plant_family,
          optimal_temperature: plant.optimal_temperature,
          optimal_humidity: plant.optimal_humidity,
          optimal_light: plant.optimal_light,
          optimal_soil_moisture: plant.optimal_soil_moisture,
          watering_frequency: plant.watering_frequency,
          care_instructions: plant.care_instructions,
        })
        .select()
        .single()

      if (error) throw error

      const newPlant: Plant = {
        id: data.id,
        name: data.name,
        description: data.description,
        image: data.image_url,
        scientific_name: data.scientific_name,
        plant_family: data.plant_family,
        optimal_temperature: data.optimal_temperature,
        optimal_humidity: data.optimal_humidity,
        optimal_light: data.optimal_light,
        optimal_soil_moisture: data.optimal_soil_moisture,
        watering_frequency: data.watering_frequency,
        care_instructions: data.care_instructions,
        createdAt: new Date(data.created_at),
      }

      setPlants(prev => [newPlant, ...prev])
      return { success: true, plant: newPlant }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add plant')
      return { success: false, error: err instanceof Error ? err.message : 'Failed to add plant' }
    }
  }

  const updatePlant = async (id: string, updates: Partial<Omit<Plant, 'id' | 'createdAt'>>) => {
    try {
      const { data, error } = await supabase
        .from('plants')
        .update({
          name: updates.name,
          description: updates.description,
          image_url: updates.image,
          scientific_name: updates.scientific_name,
          plant_family: updates.plant_family,
          optimal_temperature: updates.optimal_temperature,
          optimal_humidity: updates.optimal_humidity,
          optimal_light: updates.optimal_light,
          optimal_soil_moisture: updates.optimal_soil_moisture,
          watering_frequency: updates.watering_frequency,
          care_instructions: updates.care_instructions,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single()

      if (error) throw error

      const updatedPlant: Plant = {
        id: data.id,
        name: data.name,
        description: data.description,
        image: data.image_url,
        scientific_name: data.scientific_name,
        plant_family: data.plant_family,
        optimal_temperature: data.optimal_temperature,
        optimal_humidity: data.optimal_humidity,
        optimal_light: data.optimal_light,
        optimal_soil_moisture: data.optimal_soil_moisture,
        watering_frequency: data.watering_frequency,
        care_instructions: data.care_instructions,
        createdAt: new Date(data.created_at),
      }

      setPlants(prev => prev.map(plant => plant.id === id ? updatedPlant : plant))
      return { success: true, plant: updatedPlant }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update plant')
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update plant' }
    }
  }

  const deletePlant = async (id: string) => {
    try {
      const { error } = await supabase
        .from('plants')
        .delete()
        .eq('id', id)

      if (error) throw error

      setPlants(prev => prev.filter(plant => plant.id !== id))
      return { success: true }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete plant')
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete plant' }
    }
  }

  useEffect(() => {
    fetchPlants()
  }, [])

  return {
    plants,
    loading,
    error,
    addPlant,
    updatePlant,
    deletePlant,
    refetch: fetchPlants,
  }
}
