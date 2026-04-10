import { Bot } from 'grammy';
import type { Context } from 'grammy';
import { env } from '../utils/env';
import { logger } from '../utils/logger';
import { authMiddleware } from './middleware/auth';
import { loggerMiddleware } from './middleware/logger';
import { rateLimitMiddleware } from './middleware/rateLimit';
import { registerCommands } from './commands/index';

let botInstance: Bot<Context> | null = null;

/**
 * Creates and configures the Grammy bot with middleware and all commands.
 * Returns the singleton bot instance.
 */
export function createBot(): Bot<Context> {
  if (botInstance) return botInstance;

  const bot = new Bot<Context>(env.TELEGRAM_BOT_TOKEN);

  // Middleware order: log → auth (drop unknown) → rate limit → commands
  bot.use(loggerMiddleware);
  bot.use(authMiddleware);
  bot.use(rateLimitMiddleware);

  // Register all commands and handlers
  registerCommands(bot);

  // Global error handler
  bot.catch((err) => {
    const ctx = err.ctx;
    logger.error(`Grammy error for update ${ctx.update.update_id}`, {
      error: err.error,
      userId: ctx.from?.id,
    });
  });

  botInstance = bot;
  logger.info('Bot configured and ready');
  return bot;
}
