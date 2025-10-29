import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const EXPRESS_SERVER_URL = process.env.EXPRESS_SERVER_URL || 'http://localhost:3002'

export async function GET(
  request: NextRequest,
  { params }: { params: { deviceId: string } }
) {
  try {
    // Create Supabase client with proper headers for server-side auth
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    
    // Get the authorization header from the request
    const authHeader = request.headers.get('authorization')
    const token = authHeader?.replace('Bearer ', '')
    
    if (!token) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }
    
    // Verify the JWT token
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }

    const { deviceId } = params

    // Verify the device belongs to the authenticated user
    const { data: device, error: deviceError } = await supabase
      .from('devices')
      .select('id, code, name, user_id')
      .eq('id', deviceId)
      .eq('user_id', user.id)
      .single()

    if (deviceError || !device) {
      return NextResponse.json(
        { error: 'Device not found or access denied' },
        { status: 404 }
      )
    }

    // Fetch device status from Express server
    const expressResponse = await fetch(`${EXPRESS_SERVER_URL}/api/irrigation/devices/${device.code}`)
    
    if (!expressResponse.ok) {
      if (expressResponse.status === 404) {
        return NextResponse.json({
          success: true,
          device: {
            id: device.id,
            name: device.name,
            code: device.code
          },
          status: 'offline',
          message: 'Device not found in irrigation system'
        })
      }
      throw new Error(`Express server error: ${expressResponse.statusText}`)
    }

    const deviceData = await expressResponse.json()

    return NextResponse.json({
      success: true,
      device: {
        id: device.id,
        name: device.name,
        code: device.code
      },
      status: deviceData.device?.status || 'offline',
      lastStatusUpdate: deviceData.device?.lastStatusUpdate,
      latestTelemetry: deviceData.device?.latestTelemetry,
      timestamp: deviceData.timestamp
    })

  } catch (error: any) {
    console.error('Error fetching device status:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: error.message || 'Failed to fetch device status'
      },
      { status: 500 }
    )
  }
}
