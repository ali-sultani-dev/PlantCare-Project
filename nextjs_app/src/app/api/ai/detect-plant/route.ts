import { NextRequest, NextResponse } from 'next/server'
import { createOpenAI } from '@ai-sdk/openai'
import { generateObject } from 'ai'
import { z } from 'zod'

const plantSchema = z.object({
  name: z.string().describe('The common name of the plant'),
  scientificName: z.string().describe('The scientific/botanical name'),
  description: z.string().describe('A brief description of the plant (2-3 sentences)'),
  plantFamily: z.string().describe('The plant family classification'),
  optimalTemperature: z.string().describe('Optimal temperature range (e.g., "18-24°C")'),
  optimalHumidity: z.string().describe('Optimal humidity range (e.g., "40-60%")'),
  optimalLight: z.string().describe('Light requirements (e.g., "Bright indirect light")'),
  optimalSoilMoisture: z.string().describe('Soil moisture preference (e.g., "Keep soil evenly moist")'),
  wateringFrequency: z.string().describe('How often to water (e.g., "Every 3-5 days" or "When top 2cm of soil is dry")'),
  careInstructions: z.string().describe('General care tips and instructions (3-5 sentences)'),
})

export const maxDuration = 30

export async function POST(request: NextRequest) {
  try {
    const { name, description, imageBase64 } = await request.json()

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: 'OPENAI_API_KEY not configured' },
        { status: 500 }
      )
    }

    // Initialize OpenAI using AI SDK
    const openai = createOpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    })

    const model = openai('gpt-4o')

    // Build the prompt
    let prompt = 'Analyze this plant and provide detailed information:\n\n'
    
    if (name) {
      prompt += `Plant name provided: ${name}\n`
    }
    if (description) {
      prompt += `Description: ${description}\n`
    }
    
    prompt += '\nProvide accurate botanical information, optimal growing conditions, and care instructions.'

    // Generate structured plant data using AI SDK
    const result = await generateObject({
      model,
      schema: plantSchema,
      ...(imageBase64 ? {
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image', image: imageBase64 },
            ],
          },
        ],
      } : {
        prompt,
      }),
    })

    return NextResponse.json({ plant: result.object })
  } catch (error: any) {
    console.error('AI detection error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to detect plant' },
      { status: 500 }
    )
  }
}
