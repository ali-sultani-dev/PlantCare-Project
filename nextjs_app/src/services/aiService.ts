// Re-export from backend service for consistency
export { detectPlant, chatWithAI } from './backendService';

// Export types
export interface PlantDetectionResult {
  plantName: string;
  description: string;
  optimalTemperature: string;
  optimalHumidity: string;
  lightRequirement: string;
  wateringFrequency: string;
  careTips: string[];
  confidence: 'low' | 'medium' | 'high';
}

// // Legacy functions for backward compatibility
// export async function testGeminiConnection(): Promise<{ success: boolean; error?: string }> {
//   try {
//     // Simple test to check if AI services are available
//     const response = await fetch('/api/ai/chat', {
//       method: 'POST',
//       headers: { 'Content-Type': 'application/json' },
//       body: JSON.stringify({
//         plantName: 'test',
//         conversationHistory: [],
//         message: 'test'
//       })
//     });
// 
//     return { success: response.status !== 404 };
//   } catch (error: any) {
//     return { success: false, error: error.message };
//   }
// }