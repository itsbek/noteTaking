import { InlineKeyboard } from 'grammy';
import type { CommandContext, Context } from 'grammy';
import { createDailyNote, appendToDailyNote } from '../../obsidian/modules/daily';
import { createWeeklyReview, appendSummaryToWeekly, formatWeekRange } from '../../obsidian/modules/weekly';
import { getCompletedTasksThisWeek } from '../../notion/modules/tasks';
import { countHabitsThisWeek } from '../../notion/modules/habits';
import { getSportSessionsThisWeek } from '../../notion/modules/sport';
import { getActiveGoals } from '../../notion/modules/goals';
import { summariseWeek } from '../../claude/summarise';
import { formatDate } from '../../utils/formatter';
import { logger } from '../../utils/logger';

const REVIEW_KEYBOARD = new InlineKeyboard()
  .text('🌅 Daily review', 'review_daily')
  .text('📅 Weekly review', 'review_weekly');

// Tracks users in a daily reflection Q&A flow
const dailyReflectionSessions = new Map<number, { step: number; answers: string[] }>();

const DAILY_QUESTIONS = [
  '🌅 What is the one thing that would make today great?',
  '🌙 What went well today?',
  '🔄 What could be better?',
  '🙏 What are you grateful for?',
];

/**
 * /review — presents daily or weekly review options.
 */
export async function reviewCommand(ctx: CommandContext<Context>): Promise<void> {
  await ctx.reply('What kind of review would you like to do?', {
    reply_markup: REVIEW_KEYBOARD,
  });
}

/**
 * Handles text messages for users in the daily reflection flow.
 */
export async function handleReviewReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const session = dailyReflectionSessions.get(userId);
  if (!session) return false;

  const answer = ctx.message?.text?.trim() ?? '';
  session.answers.push(answer);

  const nextStep = session.step + 1;

  if (nextStep < DAILY_QUESTIONS.length) {
    session.step = nextStep;
    await ctx.reply(DAILY_QUESTIONS[nextStep]!);
    return true;
  }

  // All questions answered — save to daily note
  dailyReflectionSessions.delete(userId);
  await saveReflectionToDailyNote(ctx, session.answers);
  return true;
}

/**
 * Handles inline keyboard callbacks for review type selection.
 */
export async function handleReviewCallback(ctx: Context): Promise<boolean> {
  const data = ctx.callbackQuery?.data;
  if (!data?.startsWith('review_')) return false;

  await ctx.answerCallbackQuery();

  if (data === 'review_daily') {
    await startDailyReview(ctx);
    return true;
  }

  if (data === 'review_weekly') {
    await startWeeklyReview(ctx);
    return true;
  }

  return false;
}

async function startDailyReview(ctx: Context): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;

  try {
    const { created } = await createDailyNote();
    const noteStatus = created ? 'Created today\'s daily note.' : 'Daily note already exists.';

    dailyReflectionSessions.set(userId, { step: 0, answers: [] });
    await ctx.reply(`📓 ${noteStatus}\n\nLet's do your daily review. Answer each question:\n\n${DAILY_QUESTIONS[0]}`);
  } catch (error) {
    logger.error('Failed to start daily review', { error });
    await ctx.reply('❌ Failed to start daily review. Please try again.');
  }
}

async function startWeeklyReview(ctx: Context): Promise<void> {
  await ctx.reply('⏳ Generating your weekly review...');

  try {
    const [completedTasks, habitCount, sportSessions, goals] = await Promise.all([
      getCompletedTasksThisWeek(),
      countHabitsThisWeek(),
      getSportSessionsThisWeek(),
      getActiveGoals(),
    ]);

    const stats = {
      tasksCompleted: completedTasks.length,
      habitsLogged: habitCount,
      sportSessions: sportSessions.length,
    };

    const { path } = await createWeeklyReview(stats);

    // Generate AI summary
    const weekData = {
      ...stats,
      topTasks: completedTasks.slice(0, 5).map((t) => t.title),
      goals: goals.slice(0, 3).map((g) => g.title),
    };
    const summary = await summariseWeek(weekData);
    await appendSummaryToWeekly(summary);

    const weekRange = formatWeekRange();
    const lines = [
      `📅 <b>Weekly Review — ${weekRange}</b>\n`,
      `📋 Tasks completed: <b>${stats.tasksCompleted}</b>`,
      `✅ Habits logged: <b>${stats.habitsLogged}</b>`,
      `💪 Sport sessions: <b>${stats.sportSessions}</b>\n`,
      `🤖 <b>AI Summary</b>`,
      summary,
      `\n<i>Full review saved to: ${path}</i>`,
    ];

    await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
  } catch (error) {
    logger.error('Failed to generate weekly review', { error });
    await ctx.reply('❌ Failed to generate weekly review. Please try again.');
  }
}

async function saveReflectionToDailyNote(ctx: Context, answers: string[]): Promise<void> {
  try {
    const today = formatDate();
    const sections = DAILY_QUESTIONS.map((q, i) => `### ${q}\n${answers[i] ?? ''}`).join('\n\n');
    const content = `\n\n---\n## 📝 Review — ${today}\n\n${sections}`;

    await appendToDailyNote(content);
    await ctx.reply('✅ Daily reflection saved to your Obsidian note!');
  } catch (error) {
    logger.error('Failed to save reflection to daily note', { error });
    await ctx.reply('❌ Failed to save reflection. Please try again.');
  }
}
