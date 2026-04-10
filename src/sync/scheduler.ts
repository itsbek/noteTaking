import cron from 'node-cron';
import { Bot } from 'grammy';
import type { Context } from 'grammy';
import { env } from '../utils/env';
import { logger } from '../utils/logger';
import { createDailyNote } from '../obsidian/modules/daily';
import { syncCompletedTasksToObsidian } from './notion-to-obsidian';
import { getOverdueTasks } from '../notion/modules/tasks';
import { getActiveGoals } from '../notion/modules/goals';
import { morningBriefing } from '../claude/summarise';
import { escapeHtml } from '../utils/formatter';

/**
 * Registers all cron jobs. Requires the bot instance to send Telegram messages.
 * Timezone is taken from the TIMEZONE env var (default: Europe/London).
 */
export function startScheduler(bot: Bot<Context>): void {
  const tz = env.TIMEZONE;
  const allowedIds = env.TELEGRAM_ALLOWED_IDS;

  /** Sends a message to all authorised users */
  async function broadcast(text: string, options: Record<string, unknown> = {}): Promise<void> {
    for (const userId of allowedIds) {
      try {
        await bot.api.sendMessage(userId, text, options as Parameters<typeof bot.api.sendMessage>[2]);
      } catch (error) {
        logger.error(`Failed to send broadcast to ${userId}`, { error });
      }
    }
  }

  // ── Daily note creation — 06:00 ──────────────────────────────────────────
  cron.schedule(
    '0 6 * * *',
    async () => {
      logger.info('[Scheduler] Creating daily note');
      try {
        const { created } = await createDailyNote();
        if (created) logger.info('[Scheduler] Daily note created');
      } catch (error) {
        logger.error('[Scheduler] Failed to create daily note', { error });
      }
    },
    { timezone: tz }
  );

  // ── Morning briefing — 08:00 ─────────────────────────────────────────────
  cron.schedule(
    '0 8 * * *',
    async () => {
      logger.info('[Scheduler] Sending morning briefing');
      try {
        const [tasks, goals] = await Promise.all([
          getOverdueTasks(),
          getActiveGoals(),
        ]);

        const briefing = await morningBriefing(tasks, goals);

        const taskLines = tasks.slice(0, 5).map((t) => `  • ${escapeHtml(t.title)}`).join('\n');
        const taskSection = tasks.length > 0
          ? `\n\n<b>📋 Today's tasks</b>\n${taskLines}`
          : '';

        await broadcast(
          `🌅 <b>Good morning!</b>\n\n${escapeHtml(briefing)}${taskSection}`,
          { parse_mode: 'HTML' }
        );
      } catch (error) {
        logger.error('[Scheduler] Morning briefing failed', { error });
      }
    },
    { timezone: tz }
  );

  // ── Evening reflection reminder — 21:00 ──────────────────────────────────
  cron.schedule(
    '0 21 * * *',
    async () => {
      logger.info('[Scheduler] Sending evening reminder');
      try {
        await broadcast(
          `🌙 Time for your evening reflection!\n\nUse /review to log how your day went.`
        );
      } catch (error) {
        logger.error('[Scheduler] Evening reminder failed', { error });
      }
    },
    { timezone: tz }
  );

  // ── Weekly review prompt — Sunday 19:00 ──────────────────────────────────
  cron.schedule(
    '0 19 * * 0',
    async () => {
      logger.info('[Scheduler] Sending weekly review prompt');
      try {
        await broadcast(
          `📅 Ready for your weekly review? Use /review to get started.`
        );
      } catch (error) {
        logger.error('[Scheduler] Weekly review prompt failed', { error });
      }
    },
    { timezone: tz }
  );

  // ── Notion → Obsidian sync — every 6 hours ───────────────────────────────
  cron.schedule(
    '0 */6 * * *',
    async () => {
      logger.info('[Scheduler] Running Notion → Obsidian sync');
      try {
        await syncCompletedTasksToObsidian();
      } catch (error) {
        logger.error('[Scheduler] Sync failed', { error });
      }
    },
    { timezone: tz }
  );

  logger.info(`[Scheduler] All cron jobs registered (timezone: ${tz})`);
}
