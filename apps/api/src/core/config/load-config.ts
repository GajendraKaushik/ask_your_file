import { z } from "zod";

const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

const webOriginSchema = z.url({ protocol: /^https?$/ }).transform((value) => new URL(value).origin);

/** Browsers send `Origin` without a path or trailing slash, so entries are reduced to that form. */
const commaSeparatedOriginsSchema = z
  .string()
  .transform((value) =>
    value
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(webOriginSchema).min(1));

/** An empty value in .env means the key is not set, so that provider is skipped. */
const optionalSecretSchema = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
  RATE_LIMIT_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(120),
  WEB_ORIGINS: commaSeparatedOriginsSchema,
  SUPABASE_URL: z.url({ protocol: /^https?$/ }).transform((value) => value.replace(/\/+$/, "")),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  GEMINI_API_KEY: optionalSecretSchema,
  GEMINI_FLASH_MODEL: z.string().min(1).default("gemini-2.5-flash"),
  GEMINI_FLASH_LITE_MODEL: z.string().min(1).default("gemini-2.5-flash-lite"),
  OPENAI_COMPATIBLE_API_KEY: optionalSecretSchema,
  OPENAI_COMPATIBLE_BASE_URL: z
    .url({ protocol: /^https$/ })
    .transform((value) => value.replace(/\/+$/, ""))
    .default("https://api.groq.com/openai/v1"),
  OPENAI_COMPATIBLE_MODEL: z.string().min(1).default("llama-3.3-70b-versatile"),
  LLM_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
});

export type AppConfig = z.infer<typeof configSchema>;

export class InvalidConfigError extends Error {
  constructor(readonly invalidVariableNames: string[]) {
    super(`Missing or invalid environment variables: ${invalidVariableNames.join(", ")}`);
    this.name = "InvalidConfigError";
  }
}

/**
 * Reads and validates the environment once at boot. The thrown error names the invalid
 * variables, never their values.
 */
export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = configSchema.safeParse(environment);
  if (!parsed.success) {
    const invalidVariableNames = [
      ...new Set(parsed.error.issues.map((issue) => String(issue.path[0]))),
    ];
    throw new InvalidConfigError(invalidVariableNames);
  }
  return parsed.data;
}
