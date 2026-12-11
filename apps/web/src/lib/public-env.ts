import { z } from "zod";

const publicEnvSchema = z.object({
  supabaseUrl: z.url(),
  supabasePublishableKey: z.string().min(1),
  apiUrl: z.url(),
  turnstileSiteKey: z.string().min(1).optional(),
});

/**
 * Browser-visible configuration. Each variable is read by its full literal name because Next.js
 * only inlines `process.env.NEXT_PUBLIC_*` references it can see at build time.
 */
export const publicEnv = publicEnvSchema.parse({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  apiUrl: process.env.NEXT_PUBLIC_API_URL,
  turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined,
});
