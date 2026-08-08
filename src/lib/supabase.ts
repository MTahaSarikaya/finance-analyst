import 'react-native-url-polyfill/auto';
import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const authBypassedForDev = true;

if (!supabaseUrl || !supabasePublishableKey) {
  console.warn('Missing Supabase environment variables. Copy .env.example to .env and fill in your project values.');
}

export const supabase = createClient(supabaseUrl ?? '', supabasePublishableKey ?? '', {
  auth: {
    storage: localStorage,
    autoRefreshToken: !authBypassedForDev,
    persistSession: !authBypassedForDev,
    detectSessionInUrl: !authBypassedForDev && Platform.OS === 'web',
    skipAutoInitialize: authBypassedForDev,
  },
});
