import { createOpenAI } from '@ai-sdk/openai'
import { streamText } from 'ai'

export const maxDuration = 30

export async function POST(req: Request) {
  try {
    const { messages, plantName, plantInfo } = await req.json()

    if (!process.env.OPENAI_API_KEY) {
      return new Response(
        JSON.stringify({ error: 'OPENAI_API_KEY not configured' }),
        { status: 500 }
      )
    }

    // Initialize OpenAI using AI SDK
    const openai = createOpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    })

    const model = openai('gpt-4o')

    // Build system prompt with plant context
    let systemPrompt = 'You are an expert plant care assistant and botanist. You help users with comprehensive plant care advice, troubleshooting, and gardening questions. '
    
    if (plantName) {
      systemPrompt += `The user is asking about their ${plantName}. `
    }
    
    if (plantInfo) {
      systemPrompt += `\n\nPlant Information:\n${JSON.stringify(plantInfo, null, 2)}\n\n`
    }
    
    systemPrompt += `Provide detailed, expert advice covering plant care and maintenance, watering schedules and techniques, light requirements and positioning, soil and fertilizer needs, common problems and solutions, seasonal care adjustments, propagation methods, pest and disease identification, and optimal growing conditions.

    Keep responses friendly, practical, and scientifically accurate. Use emojis occasionally to make responses engaging. If you need more specific information about the plant, ask clarifying questions.

    IMPORTANT FORMATTING RULES:
    Respond in plain text only; do not use Markdown headings, bullet lists, bold/italic text, or code blocks.
    Separate ideas with full sentences and blank lines when helpful.
    You may still include emojis inline with sentences.`

    const result = await streamText({
      model,
      system: systemPrompt,
      messages,
    })

    return result.toTextStreamResponse()
  } catch (error: any) {
    console.error('AI chat error:', error)
    return new Response(
      JSON.stringify({ error: error.message || 'Failed to get AI response' }),
      { status: 500 }
    )
  }
}
