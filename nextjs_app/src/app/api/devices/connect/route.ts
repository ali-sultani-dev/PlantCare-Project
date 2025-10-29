import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const EXPRESS_SERVER_URL = process.env.EXPRESS_SERVER_URL || 'http://localhost:3002'

interface ExpressDevice {
  id: string
  status: string
  lastStatusUpdate: string
  latestTelemetry?: {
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
}

interface ConnectDeviceRequest {
  deviceCode: string
  deviceName: string
}

export async function POST(request: NextRequest) {
  try {
    // Create Supabase client with proper headers for server-side auth
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    
    // Get the authorization header from the request
    const authHeader = request.headers.get('authorization')
    const token = authHeader?.replace('Bearer ', '')
    
    console.log('🔐 Auth header:', authHeader)
    console.log('🎫 Token:', token ? 'Present' : 'Missing')
    
    if (!token) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }
    
    // Verify the JWT token
    console.log('🔍 Verifying token...')
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    console.log('👤 User:', user ? 'Found' : 'Not found')
    console.log('❌ Auth error:', authError)
    
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }

    const body: ConnectDeviceRequest = await request.json()
    const { deviceCode, deviceName } = body

    if (!deviceCode || !deviceName) {
      return NextResponse.json(
        { error: 'Device code and name are required' },
        { status: 400 }
      )
    }

    // 1. Check if device exists in Express server (MQTT)
    let expressDevice: ExpressDevice | null = null
    try {
      console.log('🔍 Checking device:', deviceCode, 'at', `${EXPRESS_SERVER_URL}/api/irrigation/devices`)
      const expressResponse = await fetch(`${EXPRESS_SERVER_URL}/api/irrigation/devices`)
      
      if (!expressResponse.ok) {
        throw new Error('Failed to fetch devices from Express server')
      }

      const expressData = await expressResponse.json()
      console.log('📡 Express server response:', expressData)
      expressDevice = expressData.devices.find((device: any) => 
        device.id === deviceCode
      )
      console.log('🎯 Found device:', expressDevice)

      if (!expressDevice) {
        return NextResponse.json(
          { 
            error: 'Device not found',
            message: 'This device code is not connected to the irrigation system. Please check the device code and ensure the device is online.',
            code: 'DEVICE_NOT_FOUND'
          },
          { status: 404 }
        )
      }

      if (expressDevice.status !== 'online') {
        return NextResponse.json(
          { 
            error: 'Device offline',
            message: 'This device is not currently connected to the irrigation system. Please check the device and try again.',
            code: 'DEVICE_OFFLINE'
          },
          { status: 400 }
        )
      }
    } catch (error) {
      console.error('Error fetching devices from Express server:', error)
      return NextResponse.json(
        { 
          error: 'Service unavailable',
          message: 'Unable to connect to the irrigation system. Please try again later.',
          code: 'EXPRESS_SERVER_ERROR'
        },
        { status: 503 }
      )
    }

    // 2. Check if device is already linked to another user in Supabase
    const { data: existingDevice, error: deviceCheckError } = await supabase
      .from('devices')
      .select('id, user_id, name')
      .eq('code', deviceCode)
      .single()

    if (deviceCheckError && deviceCheckError.code !== 'PGRST116') { // PGRST116 = no rows found
      console.error('Error checking existing device:', deviceCheckError)
      return NextResponse.json(
        { 
          error: 'Database error',
          message: 'Unable to verify device availability. Please try again.',
          code: 'DATABASE_ERROR'
        },
        { status: 500 }
      )
    }

    if (existingDevice) {
      if (existingDevice.user_id === user.id) {
        return NextResponse.json(
          { 
            error: 'Device already connected',
            message: 'This device is already connected to your account.',
            code: 'DEVICE_ALREADY_CONNECTED'
          },
          { status: 409 }
        )
      } else {
        return NextResponse.json(
          { 
            error: 'Device unavailable',
            message: 'This device is already connected to another account and cannot be used.',
            code: 'DEVICE_ALREADY_TAKEN'
          },
          { status: 409 }
        )
      }
    }

    // 3. Create device in Supabase
    const { data: newDevice, error: insertError } = await supabase
      .from('devices')
      .insert({
        user_id: user.id,
        name: deviceName,
        code: deviceCode,
        is_connected: true,
        plant_id: null
      })
      .select()
      .single()

    if (insertError) {
      console.error('Error creating device:', insertError)
      return NextResponse.json(
        { 
          error: 'Failed to connect device',
          message: 'Unable to save device to your account. Please try again.',
          code: 'INSERT_ERROR'
        },
        { status: 500 }
      )
    }

    // 4. Return success response
    return NextResponse.json({
      success: true,
      message: 'Device connected successfully',
      device: {
        id: newDevice.id,
        name: newDevice.name,
        code: newDevice.code,
        isConnected: newDevice.is_connected,
        plantId: newDevice.plant_id,
        createdAt: newDevice.created_at
      },
      expressDevice: {
        deviceId: expressDevice.id,
        status: expressDevice.status,
        liveReadings: expressDevice.latestTelemetry
      }
    })

  } catch (error) {
    console.error('Unexpected error in device connection:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: 'An unexpected error occurred. Please try again.',
        code: 'INTERNAL_ERROR'
      },
      { status: 500 }
    )
  }
}
