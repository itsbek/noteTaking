import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

/** Zod schema for all required and optional environment variables */
const envSchema = z.object({
  // Telegram
  TELEGRAM_BOT_TOKEN: z.string().min(1, 'TELEGRAM_BOT_TOKEN is required'),
  TELEGRAM_ALLOWED_IDS: z
    .string()
    .min(1, 'TELEGRAM_ALLOWED_IDS is required')
    .transform((val) => val.split(',').map((id) => id.trim())),

  // Notion
  NOTION_API_KEY: z.string().min(1, 'NOTION_API_KEY is required'),
  NOTION_INBOX_DB_ID: z.string().min(1, 'NOTION_INBOX_DB_ID is required'),
  NOTION_TASKS_DB_ID: z.string().min(1, 'NOTION_TASKS_DB_ID is required'),
  NOTION_GOALS_DB_ID: z.string().min(1, 'NOTION_GOALS_DB_ID is required'),
  NOTION_HABITS_DB_ID: z.string().min(1, 'NOTION_HABITS_DB_ID is required'),
  NOTION_PROJECTS_DB_ID: z.string().min(1, 'NOTION_PROJECTS_DB_ID is required'),
  NOTION_SPORT_DB_ID: z.string().min(1, 'NOTION_SPORT_DB_ID is required'),

  // Obsidian
  OBSIDIAN_VAULT_PATH: z.string().min(1, 'OBSIDIAN_VAULT_PATH is required'),

  // LLM (provider-agnostic)
  LLM_PROVIDER: z.enum(['anthropic', 'openai']).default('anthropic'),
  LLM_MODEL: z.string().default('claude-sonnet-4-20250514'),
  LLM_API_KEY: z.string().min(1, 'LLM_API_KEY is required'),
  // Base URL for OpenAI-compatible APIs (Ollama: http://localhost:11434/v1, Groq, Together, etc.)
  LLM_BASE_URL: z.string().default('https://api.openai.com/v1'),

  // Personalisation
  USER_NAME: z.string().default('User'),

  // System
  NODE_ENV: z.enum(['development', 'production', 'test']).default('production'),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  TIMEZONE: z.string().default('Europe/London'),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates and parses environment variables using Zod.
 * Throws a descriptive error if any required variable is missing or invalid.
 */
function validateEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const errors = result.error.errors
      .map((e) => `  ${e.path.join('.')}: ${e.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${errors}`);
  }
  return result.data;
}

export const env = validateEnv();
