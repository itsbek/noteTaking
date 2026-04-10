import type { Context, NextFunction } from 'grammy';
import { logger } from '../../utils/logger';

/**
 * Grammy middleware that logs all incoming messages and callback queries.
 * Never logs the full message text for privacy — only command name and user ID.
 */
export async function loggerMiddleware(ctx: Context, next: NextFunction): Promise<void> {
  const userId = ctx.from?.id;
  const messageText = ctx.message?.text ?? '';
  const label = messageText.startsWith('/')
    ? (messageText.split(' ')[0] ?? '/unknown')
    : ctx.callbackQuery ? '[callback]' : '[message]';

  logger.info(`[Bot] User ${userId}: ${label}`);

  const start = Date.now();
  await next();
  const elapsed = Date.now() - start;

  logger.debug(`[Bot] Response for user ${userId} sent in ${elapsed}ms`);
}
