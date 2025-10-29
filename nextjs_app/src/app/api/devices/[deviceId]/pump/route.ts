import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const EXPRESS_SERVER_URL = process.env.EXPRESS_SERVER_URL || 'http://localhost:3002'

interface PumpControlRequest {
  action: 'start' | 'stop'
  duration?: number // in milliseconds
}

export async function POST(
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
    const body: PumpControlRequest = await request.json()
    const { action, duration } = body

    if (!action || !['start', 'stop'].includes(action)) {
      return NextResponse.json(
        { error: 'Action must be "start" or "stop"' },
        { status: 400 }
      )
    }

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

    // Send pump control command to Express server
    const expressResponse = await fetch(`${EXPRESS_SERVER_URL}/api/irrigation/pump/${device.code}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action,
        duration: action === 'start' ? (duration || 5000) : 0
      })
    })

    if (!expressResponse.ok) {
      throw new Error(`Express server error: ${expressResponse.statusText}`)
    }

    const pumpResult = await expressResponse.json()

    return NextResponse.json({
      success: true,
      device: {
        id: device.id,
        name: device.name,
        code: device.code
      },
      pumpControl: {
        action,
        duration: action === 'start' ? (duration || 5000) : 0,
        result: pumpResult
      },
      timestamp: new Date().toISOString()
    })

  } catch (error: any) {
    console.error('Error controlling device pump:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: error.message || 'Failed to control device pump'
      },
      { status: 500 }
    )
  }
}
