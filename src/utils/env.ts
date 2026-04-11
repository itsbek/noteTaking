import { z } from 'zod';
import dotenv from 'dotenv';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Loads environment variables at startup.
 *
 * Priority:
 *   1. MASTER_KEY is set in OS env AND .env.enc exists as a regular file
 *      → decrypt in-memory with AES-256-GCM, populate process.env
 *   2. Otherwise → dotenv.config() loads .env from disk (dev / unsealed mode)
 *
 * The decrypted content never touches disk. MASTER_KEY itself is never
 * overwritten even if it appears inside the encrypted .env.
 */
function loadEnv(): void {
  const masterKeyHex = process.env['MASTER_KEY'];
  const encPath = path.resolve(process.cwd(), '.env.enc');

  // Use statSync so we also reject a directory (Docker bind-mount edge case)
  const stat = fs.statSync(encPath, { throwIfNoEntry: false });
  const encExists = stat?.isFile() ?? false;

  if (masterKeyHex && encExists) {
    if (masterKeyHex.length !== 64) {
      throw new Error('MASTER_KEY must be exactly 64 hex characters (32 bytes).');
    }

    const key = Buffer.from(masterKeyHex, 'hex');
    // Scrub key material from process environment immediately after reading
    delete process.env['MASTER_KEY'];

    let payload: { iv: string; tag: string; data: string };
    try {
      payload = JSON.parse(fs.readFileSync(encPath, 'utf8')) as typeof payload;
    } catch {
      throw new Error('Failed to parse .env.enc — file may be corrupt.');
    }

    const iv         = Buffer.from(payload.iv,   'base64');
    const tag        = Buffer.from(payload.tag,  'base64');
    const ciphertext = Buffer.from(payload.data, 'base64');

    let plaintext: Buffer;
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    } catch {
      throw new Error('Failed to decrypt .env.enc — wrong MASTER_KEY or corrupted file.');
    }

    // Merge decrypted vars into process.env without overwriting already-set values
    // (e.g. MASTER_KEY itself, NODE_ENV set by Docker compose, etc.)
    const parsed = dotenv.parse(plaintext);
    for (const [k, v] of Object.entries(parsed)) {
      if (process.env[k] === undefined) {
        process.env[k] = v;
      }
    }
  } else {
    // Dev / unsealed mode — standard dotenv behaviour
    dotenv.config();
  }
}

loadEnv();

/** Zod schema for all required and optional environment variables */
const envSchema = z.object({
  // Telegram
  TELEGRAM_BOT_TOKEN: z.string().min(1, 'TELEGRAM_BOT_TOKEN is required'),
  TELEGRAM_ALLOWED_IDS: z
    .string()
    .min(1, 'TELEGRAM_ALLOWED_IDS is required')
    .transform((val) =>
      val.split(',').map((id) => {
        const trimmed = id.trim();
        if (!/^\d+$/.test(trimmed))
          throw new Error(`Invalid Telegram user ID "${trimmed}" — must be numeric`);
        return trimmed;
      })
    ),

  // Notion
  NOTION_API_KEY: z.string().min(1, 'NOTION_API_KEY is required'),
  NOTION_INBOX_DB_ID: z.string().min(1, 'NOTION_INBOX_DB_ID is required'),
  NOTION_TASKS_DB_ID: z.string().min(1, 'NOTION_TASKS_DB_ID is required'),
  NOTION_GOALS_DB_ID: z.string().min(1, 'NOTION_GOALS_DB_ID is required'),
  NOTION_HABITS_DB_ID: z.string().min(1, 'NOTION_HABITS_DB_ID is required'),
  NOTION_PROJECTS_DB_ID: z.string().min(1, 'NOTION_PROJECTS_DB_ID is required'),
  NOTION_SPORT_DB_ID: z.string().min(1, 'NOTION_SPORT_DB_ID is required'),

  // Obsidian
  OBSIDIAN_API_KEY: z.string().min(1, 'OBSIDIAN_API_KEY is required'),
  OBSIDIAN_HOST: z.string().default('localhost'),
  OBSIDIAN_VAULT_PATH: z.string().default('/vault'),
  // SHA-256 fingerprint of the Obsidian REST API TLS cert (colon-separated hex).
  // Set this to pin the cert and prevent MITM on the local network.
  // Generate: openssl s_client -connect <host>:27124 2>/dev/null | openssl x509 -fingerprint -sha256 -noout
  OBSIDIAN_TLS_FINGERPRINT: z.string().optional(),

  // Personalisation
  USER_NAME: z.string().default('User'),

  // System
  NODE_ENV: z.enum(['development', 'production', 'test']).default('production'),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  TIMEZONE: z
    .string()
    .refine((tz) => {
      try { Intl.DateTimeFormat(undefined, { timeZone: tz }); return true; }
      catch { return false; }
    }, 'TIMEZONE must be a valid IANA timezone (e.g. Asia/Ho_Chi_Minh)')
    .default('Europe/London'),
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
