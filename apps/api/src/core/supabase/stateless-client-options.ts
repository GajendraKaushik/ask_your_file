/** Server-side Supabase clients never store, refresh or read a session from the URL. */
export const STATELESS_CLIENT_OPTIONS = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;
