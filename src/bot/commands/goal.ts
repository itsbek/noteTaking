import { InlineKeyboard } from 'grammy';
import type { Context } from 'grammy';
import { writeGoal } from '../../obsidian/modules/goals';
import {
  createGoal,
  getActiveGoals,
  groupGoalsByArea,
  type GoalArea,
  type GoalTimeframe,
} from '../../notion/modules/goals';
import { sanitizeInput, escapeHtml } from '../../utils/formatter';
import { SessionStore } from '../../utils/session';
import { logger } from '../../utils/logger';

const VALID_AREAS = new Set<GoalArea>(['Career', 'Health', 'Finance', 'Relationships', 'Learning', 'Creativity']);
const VALID_TIMEFRAMES = new Set<GoalTimeframe>(['Weekly', 'Monthly', 'Quarterly', 'Annual', '5-year']);

type GoalStep = 'text' | 'area' | 'timeframe';

interface GoalSession {
  step: GoalStep;
  text?: string;
  area?: GoalArea;
}

const goalSessions = new SessionStore<GoalSession>();

const GOAL_AREA_KEYBOARD = new InlineKeyboard()
  .text('Career', 'goal_area_Career').text('Health', 'goal_area_Health').row()
  .text('Finance', 'goal_area_Finance').text('Relationships', 'goal_area_Relationships').row()
  .text('Learning', 'goal_area_Learning').text('Creativity', 'goal_area_Creativity').row()
  .text('✖ Cancel', 'goal_cancel');

const GOAL_TIMEFRAME_KEYBOARD = new InlineKeyboard()
  .text('Weekly', 'goal_tf_Weekly').text('Monthly', 'goal_tf_Monthly').row()
  .text('Quarterly', 'goal_tf_Quarterly').text('Annual', 'goal_tf_Annual').row()
  .text('5-year', 'goal_tf_5-year').row()
  .text('✖ Cancel', 'goal_cancel');

const GOAL_ACTION_KEYBOARD = new InlineKeyboard()
  .text('➕ Add goal', 'goal_action_add')
  .text('📋 List goals', 'goal_action_list');

export async function goalCommand(ctx: Context): Promise<void> {
  await ctx.reply('🎯 What would you like to do?', { reply_markup: GOAL_ACTION_KEYBOARD });
}

export async function handleGoalReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const session = goalSessions.get(userId);
  if (!session || session.step !== 'text') return false;

  const text = ctx.message?.text?.trim();
  if (!text) return false;

  session.text = sanitizeInput(text);
  session.step = 'area';
  await ctx.reply('Which area does this goal belong to?', { reply_markup: GOAL_AREA_KEYBOARD });
  return true;
}

export async function handleGoalCallback(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const data = ctx.callbackQuery?.data;
  if (!data) return false;

  if (data === 'goal_cancel') {
    goalSessions.delete(userId);
    await ctx.answerCallbackQuery();
    await ctx.reply('Goal creation cancelled.');
    return true;
  }

  if (data === 'goal_action_add') {
    goalSessions.set(userId, { step: 'text' });
    await ctx.answerCallbackQuery();
    await ctx.reply('✍️ What is your goal?');
    return true;
  }

  if (data === 'goal_action_list') {
    await ctx.answerCallbackQuery();
    await sendGoalsList(ctx);
    return true;
  }

  const session = goalSessions.get(userId);
  if (!session) return false;

  if (data.startsWith('goal_area_') && session.step === 'area') {
    const area = data.replace('goal_area_', '') as GoalArea;
    if (!VALID_AREAS.has(area)) {
      await ctx.answerCallbackQuery('Invalid selection');
      return true;
    }
    session.area = area;
    session.step = 'timeframe';
    await ctx.answerCallbackQuery();
    await ctx.reply('What is the timeframe?', { reply_markup: GOAL_TIMEFRAME_KEYBOARD });
    return true;
  }

  if (data.startsWith('goal_tf_') && session.step === 'timeframe') {
    const timeframe = data.replace('goal_tf_', '') as GoalTimeframe;
    if (!VALID_TIMEFRAMES.has(timeframe)) {
      await ctx.answerCallbackQuery('Invalid selection');
      return true;
    }
    await ctx.answerCallbackQuery();
    await finishGoalCreation(ctx, session, timeframe);
    goalSessions.delete(userId);
    return true;
  }

  return false;
}

async function finishGoalCreation(ctx: Context, session: GoalSession, timeframe: GoalTimeframe): Promise<void> {
  const input = { title: session.text!, area: session.area!, timeframe };

  try {
    // Primary — Notion (always reachable)
    const goal = await createGoal(input);

    // Secondary — Obsidian (best-effort; embeds notion_id to prevent double-sync)
    writeGoal({ ...input, notionId: goal.id }).catch((err) =>
      logger.warn('Obsidian goal write failed (data safe in Notion)', { err })
    );

    await ctx.reply(
      `✅ Goal set!\n\n🎯 <b>${escapeHtml(input.title)}</b>\n📂 Area: <b>${input.area}</b>\n🗓 Timeframe: <b>${timeframe}</b>`,
      { parse_mode: 'HTML' }
    );
  } catch (error) {
    logger.error('Failed to create goal', { error });
    await ctx.reply('❌ Failed to create goal. Please try again.');
  }
}

async function sendGoalsList(ctx: Context): Promise<void> {
  try {
    const goals = await getActiveGoals();

    if (goals.length === 0) {
      await ctx.reply('No active goals yet. Use /goal to add one!');
      return;
    }

    const grouped = groupGoalsByArea(goals);
    const lines: string[] = ['<b>🎯 Active Goals</b>\n'];

    for (const [area, areaGoals] of Object.entries(grouped)) {
      lines.push(`<b>${area}</b>`);
      for (const g of areaGoals) {
        const progress = g.progress > 0 ? ` (${g.progress}%)` : '';
        lines.push(`  • ${escapeHtml(g.title)}${progress} — <i>${g.timeframe}</i>`);
      }
      lines.push('');
    }

    await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
  } catch (error) {
    logger.error('Failed to list goals', { error });
    await ctx.reply('❌ Failed to fetch goals. Please try again.');
  }
}
