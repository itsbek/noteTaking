import type { CommandContext, Context } from 'grammy';
import { getOpenTasks, getOverdueTasks, countTasksByPriority } from '../../notion/modules/tasks';
import { getActiveGoals } from '../../notion/modules/goals';
import { getHabitsToday } from '../../notion/modules/habits';
import { escapeHtml, formatDate } from '../../utils/formatter';
import { logger } from '../../utils/logger';

/**
 * /status — sends a summary of open tasks, overdue items, active goals, and today's habits.
 */
export async function statusCommand(ctx: CommandContext<Context>): Promise<void> {
  await ctx.reply('⏳ Fetching your status...');

  try {
    const [priorityCounts, overdue, goals, habitsToday] = await Promise.all([
      countTasksByPriority(),
      getOverdueTasks(),
      getActiveGoals(),
      getHabitsToday(),
    ]);

    const lines: string[] = [
      `<b>📊 Personal OS Status</b>`,
      `<i>${formatDate()}</i>\n`,
    ];

    // Task counts by priority
    lines.push('<b>📋 Open Tasks</b>');
    const totalOpen =
      priorityCounts['P1-Critical'] +
      priorityCounts['P2-High'] +
      priorityCounts['P3-Medium'] +
      priorityCounts['P4-Low'];

    if (totalOpen === 0) {
      lines.push('  ✅ All clear — no open tasks!');
    } else {
      if (priorityCounts['P1-Critical'] > 0)
        lines.push(`  🔴 P1 Critical: <b>${priorityCounts['P1-Critical']}</b>`);
      if (priorityCounts['P2-High'] > 0)
        lines.push(`  🟠 P2 High: <b>${priorityCounts['P2-High']}</b>`);
      if (priorityCounts['P3-Medium'] > 0)
        lines.push(`  🟡 P3 Medium: <b>${priorityCounts['P3-Medium']}</b>`);
      if (priorityCounts['P4-Low'] > 0)
        lines.push(`  🟢 P4 Low: <b>${priorityCounts['P4-Low']}</b>`);
    }
    lines.push('');

    // Overdue / due today
    if (overdue.length > 0) {
      lines.push(`<b>⚠️ Overdue / Due Today (${overdue.length})</b>`);
      for (const task of overdue.slice(0, 5)) {
        const due = task.dueDate ? ` — <i>${task.dueDate}</i>` : '';
        lines.push(`  • ${escapeHtml(task.title)}${due}`);
      }
      if (overdue.length > 5) lines.push(`  ... and ${overdue.length - 5} more`);
      lines.push('');
    }

    // Active goals
    lines.push('<b>🎯 Active Goals</b>');
    if (goals.length === 0) {
      lines.push('  No active goals set.');
    } else {
      lines.push(`  <b>${goals.length}</b> goal${goals.length !== 1 ? 's' : ''} in progress`);
    }
    lines.push('');

    // Habits today
    lines.push('<b>✅ Habits Today</b>');
    if (habitsToday.length === 0) {
      lines.push('  None logged yet today.');
    } else {
      const done = habitsToday.filter((h) => h.done).length;
      lines.push(`  ${done} / ${habitsToday.length} completed`);
      for (const h of habitsToday) {
        const icon = h.done ? '✅' : '⬜';
        lines.push(`  ${icon} ${escapeHtml(h.habit)}`);
      }
    }

    await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
  } catch (error) {
    logger.error('Failed to generate status', { error });
    await ctx.reply('❌ Failed to load status. Please try again.');
  }
}
