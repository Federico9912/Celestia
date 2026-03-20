import { createClient } from '@supabase/supabase-js'

// Robust environment variable accessor
const getEnv = (key: string) => {
  // 1. Try import.meta.env (Vite standard)
  if (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env[key]) {
    return (import.meta as any).env[key];
  }
  // 2. Try process.env (Webpack/Node standard)
  if (typeof process !== 'undefined' && process.env && process.env[key]) {
    return process.env[key];
  }
  return '';
};

const supabaseUrl = getEnv('VITE_SUPABASE_URL');
const supabaseAnonKey = getEnv('VITE_SUPABASE_ANON_KEY');

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Missing Supabase environment variables. Auth features will be disabled.');
}

// Fallback to a valid-looking but dummy URL if missing to prevent immediate URL parsing errors,
// but fetch will still fail if used.
const url = supabaseUrl || 'https://placeholder.supabase.co';
const key = supabaseAnonKey || 'placeholder';

export const supabase = createClient(url, key, {
  auth: {
    storage: window.localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    flowType: 'pkce'
  }
});

// Database Types
export interface Profile {
  id: string
  email: string
  full_name?: string
  birth_date?: string
  birth_city?: string
  birth_latitude?: number
  birth_longitude?: number
  subscription_tier: 'free' | 'monthly' | 'annual'
  subscription_status: 'active' | 'trialing' | 'expired' | 'cancelled' | 'unknown'
  stripe_customer_id?: string
  subscription_id?: string
  messages_used: number
  message_limit: number
  reset_date: string
  created_at: string
  updated_at: string
}

export interface PartnerProfile {
  id: string
  user_id: string
  partner_name: string
  birth_date: string
  birth_city: string
  birth_latitude: number
  birth_longitude: number
  created_at: string
}

export interface ChatSession {
  id: string
  user_id: string
  chart_mode: string
  session_data: any
  created_at: string
  last_message_at: string
}

export interface Message {
  id: string
  session_id: string
  role: 'user' | 'model'
  content: string
  created_at: string
}