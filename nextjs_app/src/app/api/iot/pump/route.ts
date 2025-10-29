import { NextRequest, NextResponse } from 'next/server'

const EXPRESS_SERVER_URL = process.env.EXPRESS_SERVER_URL || 'http://localhost:3002'

export async function POST(request: NextRequest) {
  try {
    const { deviceId, action, duration } = await request.json()

    if (!deviceId || !action) {
      return NextResponse.json(
        { error: 'Device ID and action are required' },
        { status: 400 }
      )
    }

    // Proxy to Express server
    const response = await fetch(`${EXPRESS_SERVER_URL}/api/irrigation/pump/${deviceId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Add authentication header if needed
        'Authorization': request.headers.get('authorization') || '',
      },
      body: JSON.stringify({ action, duration })
    })

    const data = await response.json()

    if (!response.ok) {
      return NextResponse.json(data, { status: response.status })
    }

    return NextResponse.json(data)

  } catch (error: any) {
    console.error('Pump control error:', error)
    return NextResponse.json(
      { 
        error: 'Pump control failed',
        message: error.message 
      },
      { status: 500 }
    )
  }
}
