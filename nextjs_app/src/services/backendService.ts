import { supabase } from '@/lib/supabase';

const API_BASE_URL = '/api';

// Get auth token from Supabase
async function getAuthToken(): Promise<string | null> {
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    
    console.log('🔑 Auth token debug:');
    console.log('- Session exists:', !!session);
    console.log('- User exists:', !!session?.user);
    console.log('- Access token exists:', !!session?.access_token);
    console.log('- Session error:', error);
    
    if (error) {
      console.error('Supabase session error:', error);
    }
    
    return session?.access_token || null;
  } catch (error) {
    console.error('Error getting auth token:', error);
    return null;
  }
}

// Helper function for authenticated requests
async function authenticatedFetch(endpoint: string, options: RequestInit = {}) {
  const token = await getAuthToken();
  
  if (!token) {
    throw new Error('No authentication token found. Please sign in.');
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Request failed');
  }

  return response.json();
}

// AI Services
export async function detectPlant(imageFile: File) {
  const formData = new FormData();
  formData.append('image', imageFile);

  const response = await fetch(`${API_BASE_URL}/ai/detect-plant`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Plant detection failed');
  }

  const result = await response.json();
  return result.data;
}

export async function chatWithAI(
  plantName: string,
  conversationHistory: Array<{ role: string; message: string }>,
  message: string
): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/ai/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      plantName,
      conversationHistory,
      message,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'AI chat failed');
  }

  const result = await response.json();
  return result.response;
}

// Device Control Services
export async function controlPump(deviceId: string, action: 'start' | 'stop', duration?: number) {
  const response = await fetch(`${API_BASE_URL}/iot/pump`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      deviceId,
      action,
      duration
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Pump control failed');
  }

  return response.json();
}

// Telemetry Services
export async function getTelemetryData(deviceId: string, limit: number = 100) {
  const response = await fetch(`${API_BASE_URL}/iot/telemetry?deviceId=${deviceId}&limit=${limit}`);
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || 'Failed to fetch telemetry data');
  }

  return response.json();
}
