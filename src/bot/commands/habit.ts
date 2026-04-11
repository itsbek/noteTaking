import { InlineKeyboard } from 'grammy';
import type { Context, CommandContext } from 'grammy';
import { writeHabitEntry, readTodayHabitNames } from '../../obsidian/modules/habits';
import { logHabit, getRecentHabitNames } from '../../notion/modules/habits';
import { sanitizeInput, escapeHtml, formatDisplayDate } from '../../utils/formatter';
import { logger } from '../../utils/logger';

/**
 * /habit [name] — logs a habit check-in.
 * Writes to Notion first (primary), mirrors to Obsidian (best-effort).
 */
export async function habitCommand(ctx: CommandContext<Context>): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;

  const habitName = ctx.match?.trim();

  if (habitName) {
    await performHabitLog(ctx, habitName);
  } else {
    await showHabitPicker(ctx);
  }
}

export async function handleHabitCallback(ctx: Context): Promise<boolean> {
  const data = ctx.callbackQuery?.data;
  if (!data?.startsWith('habit_log_')) return false;

  const habitName = decodeURIComponent(data.replace('habit_log_', ''));
  await ctx.answerCallbackQuery();
  await performHabitLog(ctx, habitName);
  return true;
}

async function showHabitPicker(ctx: Context): Promise<void> {
  try {
    // Try Notion first (always reachable), fall back to Obsidian today's log
    let names = await getRecentHabitNames().catch(() => [] as string[]);
    if (names.length === 0) names = await readTodayHabitNames().catch(() => [] as string[]);

    if (names.length === 0) {
      await ctx.reply('No recent habits found. Use <code>/habit Morning run</code> to log one.', {
        parse_mode: 'HTML',
      });
      return;
    }

    const keyboard = new InlineKeyboard();
    for (let i = 0; i < names.length; i++) {
      keyboard.text(names[i]!, `habit_log_${encodeURIComponent(names[i]!)}`);
      if (i % 2 === 1) keyboard.row();
    }

    await ctx.reply('Which habit did you complete?', { reply_markup: keyboard });
  } catch (error) {
    logger.error('Failed to load habit picker', { error });
    await ctx.reply('❌ Failed to load habits. Try: <code>/habit Morning run</code>', {
      parse_mode: 'HTML',
    });
  }
}

async function performHabitLog(ctx: Context, raw: string): Promise<void> {
  const habitName = sanitizeInput(raw);
  try {
    // Primary — Notion (always reachable)
    await logHabit(habitName, true);

    // Secondary — Obsidian (best-effort)
    writeHabitEntry(habitName, true).catch((err) =>
      logger.warn('Obsidian habit write failed (data safe in Notion)', { err })
    );

    await ctx.reply(
      `✅ Habit logged: <b>${escapeHtml(habitName)}</b>\n📅 ${formatDisplayDate()}`,
      { parse_mode: 'HTML' }
    );
  } catch (error) {
    logger.error('Failed to log habit', { error, habitName });
    await ctx.reply('❌ Failed to log habit. Please try again.');
  }
}
