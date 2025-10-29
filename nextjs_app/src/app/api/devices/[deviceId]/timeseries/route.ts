import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const EXPRESS_SERVER_URL = process.env.EXPRESS_SERVER_URL || 'http://localhost:3002'

export async function GET(
  request: NextRequest,
  { params }: { params: { deviceId: string } }
) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey)
    
    const authHeader = request.headers.get('authorization')
    const token = authHeader?.replace('Bearer ', '')
    
    if (!token) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }
    
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }

    const { deviceId } = params
    const { searchParams } = new URL(request.url)
    const dataType = searchParams.get('type') || 'telemetry'
    const range = searchParams.get('range') || '30d'
    const page = searchParams.get('page')
    const limit = searchParams.get('limit')
    const aggregated = searchParams.get('aggregated')
    const hybrid = searchParams.get('hybrid')
    const resolution = searchParams.get('resolution')
    const order = searchParams.get('order')
    const before = searchParams.get('before')
    const fields = searchParams.getAll('fields')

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

    const expressParams = new URLSearchParams({ range })
    if (page) expressParams.set('page', page)
    if (limit) expressParams.set('limit', limit)
    if (aggregated) expressParams.set('aggregated', aggregated)
    if (hybrid) expressParams.set('hybrid', hybrid)
    if (resolution) expressParams.set('resolution', resolution)
    if (order) expressParams.set('order', order)
    if (before) expressParams.set('before', before)
    if (fields.length) {
      fields.forEach(field => expressParams.append('fields', field))
    }

    const expressResponse = await fetch(
      `${EXPRESS_SERVER_URL}/api/timeseries/${device.code}/${dataType}?${expressParams.toString()}`
    )
    
    if (!expressResponse.ok) {
      if (expressResponse.status === 404) {
        return NextResponse.json(
          { error: 'No timeseries data found for this device' },
          { status: 404 }
        )
      }
      throw new Error(`Express server error: ${expressResponse.statusText}`)
    }

    const timeseriesData = await expressResponse.json()

    return NextResponse.json({
      success: timeseriesData.success ?? true,
      device: {
        id: device.id,
        name: device.name,
        code: device.code
      },
      dataType,
      range,
      count: timeseriesData.count,
      data: timeseriesData.data,
      pagination: timeseriesData.pagination,
      meta: timeseriesData.meta,
      timestamp: timeseriesData.timestamp
    })

  } catch (error: any) {
    console.error('Error fetching timeseries data:', error)
    return NextResponse.json(
      { 
        error: 'Internal server error',
        message: error.message || 'Failed to fetch timeseries data'
      },
      { status: 500 }
    )
  }
}
