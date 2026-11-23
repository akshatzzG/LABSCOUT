import { z } from 'zod';

/**
 * Environment configuration.
 *
 * Vite only exposes variables prefixed with `VITE_` to the browser. Those values
 * are public by definition — the Supabase anon key is safe to ship because every
 * request it authorises is still constrained by Row Level Security.
 *
 * Anything privileged (service role key, email provider keys) must never appear
 * here; it belongs in Edge Function secrets.
 */

const absoluteHttpUrl = z.string().refine(
  (value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  },
  { message: 'must be an absolute http(s) URL' },
);

const envSchema = z.object({
  VITE_SUPABASE_URL: absoluteHttpUrl,
  VITE_SUPABASE_ANON_KEY: z
    .string()
    .min(20, 'must be a Supabase anon key (JWT), not a placeholder'),
  VITE_APP_ENV: z.enum(['local', 'staging', 'production']).default('local'),
  /**
   * Public support address. Optional because the local stack has no mailbox;
   * the contact page says so rather than inventing an address that bounces.
   */
  VITE_SUPPORT_EMAIL: z.email().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Parses a raw environment bag. Exported separately from `env` so it can be
 * unit tested without touching `import.meta.env`.
 */
export function parseEnv(source: Record<string, unknown>): AppEnv {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(
      `Invalid environment configuration — ${issues}. Copy .env.example to .env.local and fill in the values.`,
    );
  }

  return result.data;
}

/** Validated at module load: the app fails fast instead of calling `undefined`. */
export const env: AppEnv = parseEnv(import.meta.env);

export const isProduction = env.VITE_APP_ENV === 'production';
export const isLocal = env.VITE_APP_ENV === 'local';
