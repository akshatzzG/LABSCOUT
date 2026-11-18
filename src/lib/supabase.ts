import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/shared/types/database';

import { env } from './env';

/**
 * The single Supabase client for the browser.
 *
 * The anon key is public by design: it only unlocks requests that Row Level
 * Security then filters. No service-role key may ever be referenced from here.
 *
 * `flowType: 'pkce'` keeps password-reset and email-confirmation links from
 * exposing tokens in the URL fragment where they could leak via referrers.
 */
export const supabase = createClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // Email links are exchanged explicitly by /auth/callback and
    // /reset-password so the recovery flow can be told apart from a normal
    // signed-in visit.
    detectSessionInUrl: false,
    flowType: 'pkce',
    storageKey: 'labscout.auth',
  },
  db: {
    schema: 'public',
  },
  global: {
    headers: {
      'x-application-name': 'labscout-web',
    },
  },
});
