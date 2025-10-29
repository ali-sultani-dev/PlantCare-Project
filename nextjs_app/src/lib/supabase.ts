import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY

console.log('🔧 Supabase Config:', {
  url: supabaseUrl ? 'Present' : 'Missing',
  key: supabaseAnonKey ? 'Present' : 'Missing'
})

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('❌ Missing Supabase environment variables:', {
    url: supabaseUrl,
    key: supabaseAnonKey ? 'Present' : 'Missing'
  })
  throw new Error('Missing Supabase environment variables')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Database types
export interface Database {
  public: {
    Tables: {
      plants: {
        Row: {
          id: string
          user_id: string
          name: string
          description: string
          image_url: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          description: string
          image_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          description?: string
          image_url?: string | null
          updated_at?: string
        }
      }
      devices: {
        Row: {
          id: string
          user_id: string
          name: string
          code: string
          is_connected: boolean
          plant_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          code: string
          is_connected?: boolean
          plant_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          code?: string
          is_connected?: boolean
          plant_id?: string | null
          updated_at?: string
        }
      }
      watering_schedules: {
        Row: {
          id: string
          device_id: string
          interval: number
          unit: 'minute' | 'hour' | 'day' | 'week' | 'month'
          duration: number
          is_active: boolean
          is_paused: boolean
          last_executed: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          device_id: string
          interval: number
          unit: 'minute' | 'hour' | 'day' | 'week' | 'month'
          duration: number
          is_active?: boolean
          is_paused?: boolean
          last_executed?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          device_id?: string
          interval?: number
          unit?: 'minute' | 'hour' | 'day' | 'week' | 'month'
          duration?: number
          is_active?: boolean
          is_paused?: boolean
          last_executed?: string | null
          updated_at?: string
        }
      }
      sensor_readings: {
        Row: {
          id: string
          device_id: string
          timestamp: string
          temperature: number | null
          humidity: number | null
          light: number | null
          soil_moisture: number | null
          pump_status: boolean
          pump_duration: number | null
          created_at: string
        }
        Insert: {
          id?: string
          device_id: string
          timestamp: string
          temperature?: number | null
          humidity?: number | null
          light?: number | null
          soil_moisture?: number | null
          pump_status?: boolean
          pump_duration?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          device_id?: string
          timestamp?: string
          temperature?: number | null
          humidity?: number | null
          light?: number | null
          soil_moisture?: number | null
          pump_status?: boolean
          pump_duration?: number | null
        }
      }
    }
  }
}

export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
