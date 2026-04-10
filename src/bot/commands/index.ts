import type { Bot, Context } from 'grammy';
import { captureCommand, handleCaptureReply } from './capture';
import { taskCommand, handleTaskReply, handleTaskCallback } from './task';
import { noteCommand, handleNoteReply } from './note';
import { goalCommand, handleGoalReply, handleGoalCallback } from './goal';
import { habitCommand, handleHabitCallback } from './habit';
import { sportCommand, handleSportReply, handleSportCallback } from './sport';
import { statusCommand } from './status';
import { reviewCommand, handleReviewReply, handleReviewCallback } from './review';
import { searchCommand, handleSearchReply } from './search';
import { helpCommand } from './help';

/**
 * Registers all bot commands and their associated message/callback handlers.
 */
export function registerCommands(bot: Bot<Context>): void {
  // Commands
  bot.command('start', async (ctx) => {
    await ctx.reply(
      `👋 <b>Welcome to Personal OS</b>\n\nYour self-hosted life management system.\n\nUse /help to see all available commands.`,
      { parse_mode: 'HTML' }
    );
  });
  bot.command('help', helpCommand);
  bot.command('capture', captureCommand);
  bot.command('task', taskCommand);
  bot.command('note', noteCommand);
  bot.command('goal', goalCommand);
  bot.command('habit', habitCommand);
  bot.command('sport', sportCommand);
  bot.command('status', statusCommand);
  bot.command('review', reviewCommand);
  bot.command('search', searchCommand);

  // Text message routing — try each interactive handler in priority order
  bot.on('message:text', async (ctx) => {
    if (await handleCaptureReply(ctx)) return;
    if (await handleTaskReply(ctx)) return;
    if (await handleNoteReply(ctx)) return;
    if (await handleGoalReply(ctx)) return;
    if (await handleSportReply(ctx)) return;
    if (await handleReviewReply(ctx)) return;
    if (await handleSearchReply(ctx)) return;
  });

  // Callback query routing
  bot.on('callback_query:data', async (ctx) => {
    if (await handleTaskCallback(ctx)) return;
    if (await handleGoalCallback(ctx)) return;
    if (await handleHabitCallback(ctx)) return;
    if (await handleSportCallback(ctx)) return;
    if (await handleReviewCallback(ctx)) return;
    await ctx.answerCallbackQuery();
  });
}
