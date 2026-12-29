import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabasePublishableKey) &&
  !supabaseUrl.includes('YOUR_PROJECT_REF') &&
  !supabasePublishableKey.includes('YOUR_SUPABASE_');

// Guard against accidentally passing a secret/service_role key into frontend bundles.
if (
  import.meta.env.DEV &&
  supabasePublishableKey &&
  supabasePublishableKey.startsWith('sb_secret_')
) {
  throw new Error(
    'SECURITY ERROR: Do not use a Supabase secret/service_role key in frontend code.'
  );
}

// Always create a single client instance; when unconfigured we show a clear setup banner
// instead of crashing at module load time.
export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? supabasePublishableKey : 'placeholder-publishable-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
