import { NextRequest, NextResponse } from 'next/server'

const EXPRESS_SERVER_URL = process.env.EXPRESS_SERVER_URL || 'http://localhost:3002'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const deviceId = searchParams.get('deviceId')
    const limit = searchParams.get('limit') || '100'

    if (!deviceId) {
      return NextResponse.json(
        { error: 'Device ID is required' },
        { status: 400 }
      )
    }

    // Proxy to Express server
    const response = await fetch(`${EXPRESS_SERVER_URL}/api/timeseries/telemetry?deviceId=${deviceId}&limit=${limit}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': request.headers.get('authorization') || '',
      }
    })

    const data = await response.json()

    if (!response.ok) {
      return NextResponse.json(data, { status: response.status })
    }

    return NextResponse.json(data)

  } catch (error: any) {
    console.error('Telemetry fetch error:', error)
    return NextResponse.json(
      { 
        error: 'Failed to fetch telemetry data',
        message: error.message 
      },
      { status: 500 }
    )
  }
}
