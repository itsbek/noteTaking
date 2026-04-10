import { createBot } from './bot/bot';
import { startScheduler } from './sync/scheduler';
import { logger } from './utils/logger';

/**
 * Entry point for Personal OS.
 * Initialises the bot and scheduler, then starts polling.
 */
async function main(): Promise<void> {
  logger.info('Starting Personal OS...');

  const bot = createBot();

  // Start the scheduler (cron jobs)
  startScheduler(bot);

  // Graceful shutdown
  process.once('SIGINT', () => {
    logger.info('SIGINT received — shutting down');
    bot.stop();
    process.exit(0);
  });
  process.once('SIGTERM', () => {
    logger.info('SIGTERM received — shutting down');
    bot.stop();
    process.exit(0);
  });

  logger.info('Starting Telegram bot polling...');
  await bot.start({
    onStart: (info) => {
      logger.info(`Bot @${info.username} is running`);
    },
  });
}

main().catch((error) => {
  logger.error('Fatal startup error', { error });
  process.exit(1);
});
