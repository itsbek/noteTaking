import type { Context, NextFunction } from 'grammy';
import { logger } from '../../utils/logger';

const WINDOW_MS = 60_000;  // 1 minute sliding window
const MAX_CALLS = 20;      // max commands per user per window

const windows = new Map<number, number[]>();

/**
 * Per-user rate limit middleware.
 * Allows MAX_CALLS commands per WINDOW_MS. Excess requests get a single warning reply.
 */
export async function rateLimitMiddleware(ctx: Context, next: NextFunction): Promise<void> {
  const userId = ctx.from?.id;
  if (userId === undefined) {
    await next();
    return;
  }

  const now = Date.now();
  const calls = (windows.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);

  if (calls.length >= MAX_CALLS) {
    logger.warn(`Rate limit exceeded for user ${userId}`);
    await ctx.reply('⏳ Too many requests — please wait a moment before trying again.');
    return;
  }

  calls.push(now);
  windows.set(userId, calls);
  await next();
}
