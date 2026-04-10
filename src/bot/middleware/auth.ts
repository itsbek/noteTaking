import type { Context, NextFunction } from 'grammy';
import { env } from '../../utils/env';
import { logger } from '../../utils/logger';

/**
 * Grammy middleware that enforces a Telegram user ID whitelist.
 * Requests from non-whitelisted users are silently dropped (no response sent).
 */
export async function authMiddleware(ctx: Context, next: NextFunction): Promise<void> {
  const userId = ctx.from?.id;

  if (userId === undefined) {
    logger.warn('Received update with no user ID — dropping');
    return;
  }

  const allowed = env.TELEGRAM_ALLOWED_IDS.includes(String(userId));

  if (!allowed) {
    logger.warn(`Unauthorised access attempt from user ID: ${userId}`);
    return; // Silent drop — do not call next()
  }

  await next();
}
