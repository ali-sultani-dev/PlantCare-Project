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

    const { searchParams } = new URL(request.url)
    const page = searchParams.get('page') || '1'
    const limit = searchParams.get('limit') || '50'
    const hybrid = searchParams.get('hybrid') || 'true'
    const range = searchParams.get('range') || '30d'
    const resolution = searchParams.get('resolution') || undefined

    const expressParams = new URLSearchParams({
      page,
      limit,
      hybrid,
      range
    })

    if (resolution) {
      expressParams.set('resolution', resolution)
    }

    // Fetch history from Express server (telemetry endpoint with pagination)
    const expressResponse = await fetch(
      `${EXPRESS_SERVER_URL}/api/timeseries/${device.code}/telemetry?${expressParams.toString()}`
    )
    
    if (!expressResponse.ok) {
      if (expressResponse.status === 404) {
        return NextResponse.json(
          { error: 'No history found for this device' },
          { status: 404 }
        )
      }
      throw new Error(`Express server error: ${expressResponse.statusText}`)
    }

    const historyData = await expressResponse.json()

    const response = NextResponse.json({
      success: true,
      device: {
        id: device.id,
        name: device.name,
        code: device.code
      },
      history: historyData.data,
      count: historyData.count,
      pagination: historyData.pagination,
      meta: historyData.meta,
      hybrid: historyData.hybrid,
      timestamp: historyData.timestamp
    })

    response.headers.set('Cache-Control', 'private, max-age=60')

    return response

  } catch (error: any) {
    console.error('Error fetching device history:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: error.message || 'Failed to fetch device history'
      },
      { status: 500 }
    )
  }
}
