import { Bot, InlineKeyboard } from 'grammy';
import type { Context } from 'grammy';
import { createTask, type TaskArea, type TaskPriority } from '../../notion/modules/tasks';
import { parseNaturalDate, formatDate, escapeHtml } from '../../utils/formatter';
import { logger } from '../../utils/logger';

type TaskStep = 'title' | 'area' | 'priority' | 'due';

interface TaskSession {
  step: TaskStep;
  title?: string;
  area?: TaskArea;
  priority?: TaskPriority;
}

// In-memory session store for multi-step task creation
const taskSessions = new Map<number, TaskSession>();

const AREA_KEYBOARD = new InlineKeyboard()
  .text('Work', 'task_area_Work').text('Study', 'task_area_Study').text('Personal', 'task_area_Personal').row()
  .text('Health', 'task_area_Health').text('Finance', 'task_area_Finance');

const PRIORITY_KEYBOARD = new InlineKeyboard()
  .text('🔴 P1 Critical', 'task_prio_P1-Critical').row()
  .text('🟠 P2 High', 'task_prio_P2-High').row()
  .text('🟡 P3 Medium', 'task_prio_P3-Medium').row()
  .text('🟢 P4 Low', 'task_prio_P4-Low');

/**
 * /task — starts the interactive task creation flow.
 */
export async function taskCommand(ctx: Context): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;

  taskSessions.set(userId, { step: 'title' });
  await ctx.reply("📝 What's the task?");
}

/**
 * Handles text messages for users in the task creation flow.
 * Returns true if the message was consumed by this handler.
 */
export async function handleTaskReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const session = taskSessions.get(userId);
  if (!session) return false;

  if (session.step === 'title') {
    const title = ctx.message?.text?.trim();
    if (!title) return false;

    session.title = title;
    session.step = 'area';
    await ctx.reply('Which area?', { reply_markup: AREA_KEYBOARD });
    return true;
  }

  if (session.step === 'due') {
    const input = ctx.message?.text?.trim() ?? '';
    let dueDate: string | undefined;

    if (input.toLowerCase() !== 'skip' && input !== '') {
      const parsed = parseNaturalDate(input);
      if (parsed) {
        dueDate = formatDate(parsed);
      } else {
        await ctx.reply('⚠️ Could not parse that date. Please try again (e.g. "tomorrow", "25 Apr") or type "skip".');
        return true;
      }
    }

    await finishTaskCreation(ctx, session, dueDate);
    taskSessions.delete(userId);
    return true;
  }

  return false;
}

/**
 * Handles inline keyboard callbacks for the task flow.
 */
export async function handleTaskCallback(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const data = ctx.callbackQuery?.data;
  if (!data) return false;

  const session = taskSessions.get(userId);
  if (!session) return false;

  if (data.startsWith('task_area_') && session.step === 'area') {
    session.area = data.replace('task_area_', '') as TaskArea;
    session.step = 'priority';
    await ctx.answerCallbackQuery();
    await ctx.reply('Priority?', { reply_markup: PRIORITY_KEYBOARD });
    return true;
  }

  if (data.startsWith('task_prio_') && session.step === 'priority') {
    session.priority = data.replace('task_prio_', '') as TaskPriority;
    session.step = 'due';
    await ctx.answerCallbackQuery();
    await ctx.reply('Due date? (e.g. "tomorrow", "25 Apr", or "skip")');
    return true;
  }

  return false;
}

/** Completes task creation and confirms to user */
async function finishTaskCreation(
  ctx: Context,
  session: TaskSession,
  dueDate?: string
): Promise<void> {
  try {
    const task = await createTask({
      title: session.title!,
      area: session.area,
      priority: session.priority ?? 'P3-Medium',
      dueDate,
    });

    const dueLine = task.dueDate ? `\n📅 Due: <b>${task.dueDate}</b>` : '';
    const areaLine = task.area ? `\n📂 Area: <b>${task.area}</b>` : '';

    await ctx.reply(
      `✅ Task created!\n\n📋 <b>${escapeHtml(task.title)}</b>${areaLine}\n🎯 Priority: <b>${task.priority}</b>${dueLine}`,
      { parse_mode: 'HTML' }
    );
  } catch (error) {
    logger.error('Failed to create task via bot', { error });
    await ctx.reply('❌ Failed to create task. Please try again.');
  }
}

// Attach handlers to bot instance
export function registerTaskHandlers(bot: Bot): void {
  bot.command('task', taskCommand);
}
