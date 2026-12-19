/**
 * Environment configuration.
 *
 * Every setting the backend needs is read from environment variables
 * (loaded from backend/.env during development) and validated with Zod.
 * If something is missing or malformed, the server refuses to start and
 * prints a clear message — a much better failure than a crash later on.
 */
import { config as loadDotenv } from "dotenv";
import { z } from "zod";

loadDotenv({ quiet: true });

// Used when the settings are missing, but never in production.
const LOCAL_MAILBOX = "smtp://localhost:1025";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().url(),
    TEST_DATABASE_URL: z.string().url().optional(),
    CORS_ORIGINS: z
      .string()
      .default("http://localhost:3000")
      .transform((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    AI_SERVICE_URL: z.string().url().default("http://localhost:8000"),
    AI_SERVICE_API_KEY: z.string().min(16, "AI_SERVICE_API_KEY must be at least 16 characters"),
    AI_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),
    PROXY_SECRET: z.string().min(32, "PROXY_SECRET must be at least 32 characters").optional(),
    APP_URL: z.url().optional(),
    SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
    EMAIL_FROM: z.string().min(3).optional(),
  })
  .superRefine((settings, context) => {
    if (settings.NODE_ENV !== "production") return;
    for (const name of ["APP_URL", "SMTP_URL", "EMAIL_FROM", "PROXY_SECRET"] as const) {
      if (!settings[name]) context.addIssue({ code: "custom", path: [name], message: "is needed in production" });
    }
  })
  .transform((settings) => ({
    ...settings,
    // The address of the website, for links in emails.
    APP_URL: (settings.APP_URL ?? settings.CORS_ORIGINS[0] ?? "http://localhost:3000").replace(/\/+$/, ""),
    SMTP_URL: settings.SMTP_URL ?? LOCAL_MAILBOX,
    EMAIL_FROM: settings.EMAIL_FROM ?? "Bato <no-reply@bato.localhost>",
  }));

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  const env = parsed.data;
  // Tests always run against the separate test database.
  if (env.NODE_ENV === "test" && env.TEST_DATABASE_URL) {
    env.DATABASE_URL = env.TEST_DATABASE_URL;
  }
  return env;
}

export const env = loadEnv();
