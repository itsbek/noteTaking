import { InlineKeyboard } from 'grammy';
import type { Context } from 'grammy';
import { writeTask } from '../../obsidian/modules/tasks';
import { createTask, type TaskArea, type TaskPriority } from '../../notion/modules/tasks';
import { parseNaturalDate, formatDate, sanitizeInput, escapeHtml } from '../../utils/formatter';
import { SessionStore } from '../../utils/session';
import { logger } from '../../utils/logger';

const VALID_AREAS = new Set<TaskArea>(['Work', 'Study', 'Personal', 'Health', 'Finance']);
const VALID_PRIORITIES = new Set<TaskPriority>(['P1-Critical', 'P2-High', 'P3-Medium', 'P4-Low']);

type TaskStep = 'title' | 'area' | 'priority' | 'due';

interface TaskSession {
  step: TaskStep;
  title?: string;
  area?: TaskArea;
  priority?: TaskPriority;
}

const taskSessions = new SessionStore<TaskSession>();

const AREA_KEYBOARD = new InlineKeyboard()
  .text('Work', 'task_area_Work').text('Study', 'task_area_Study').text('Personal', 'task_area_Personal').row()
  .text('Health', 'task_area_Health').text('Finance', 'task_area_Finance').row()
  .text('✖ Cancel', 'task_cancel');

const PRIORITY_KEYBOARD = new InlineKeyboard()
  .text('🔴 P1 Critical', 'task_prio_P1-Critical').row()
  .text('🟠 P2 High', 'task_prio_P2-High').row()
  .text('🟡 P3 Medium', 'task_prio_P3-Medium').row()
  .text('🟢 P4 Low', 'task_prio_P4-Low').row()
  .text('✖ Cancel', 'task_cancel');

export async function taskCommand(ctx: Context): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;
  taskSessions.set(userId, { step: 'title' });
  await ctx.reply("📝 What's the task?");
}

export async function handleTaskReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const session = taskSessions.get(userId);
  if (!session) return false;

  if (session.step === 'title') {
    const title = ctx.message?.text?.trim();
    if (!title) return false;
    session.title = sanitizeInput(title);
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
        await ctx.reply('⚠️ Could not parse that date. Try "tomorrow", "25 Apr", or "skip".');
        return true;
      }
    }

    await finishTaskCreation(ctx, session, dueDate);
    taskSessions.delete(userId);
    return true;
  }

  return false;
}

export async function handleTaskCallback(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;

  const data = ctx.callbackQuery?.data;
  if (!data) return false;

  const session = taskSessions.get(userId);
  if (!session) return false;

  if (data === 'task_cancel') {
    taskSessions.delete(userId);
    await ctx.answerCallbackQuery();
    await ctx.reply('Task creation cancelled.');
    return true;
  }

  if (data.startsWith('task_area_') && session.step === 'area') {
    const area = data.replace('task_area_', '') as TaskArea;
    if (!VALID_AREAS.has(area)) {
      await ctx.answerCallbackQuery('Invalid selection');
      return true;
    }
    session.area = area;
    session.step = 'priority';
    await ctx.answerCallbackQuery();
    await ctx.reply('Priority?', { reply_markup: PRIORITY_KEYBOARD });
    return true;
  }

  if (data.startsWith('task_prio_') && session.step === 'priority') {
    const priority = data.replace('task_prio_', '') as TaskPriority;
    if (!VALID_PRIORITIES.has(priority)) {
      await ctx.answerCallbackQuery('Invalid selection');
      return true;
    }
    session.priority = priority;
    session.step = 'due';
    await ctx.answerCallbackQuery();
    await ctx.reply('Due date? (e.g. "tomorrow", "25 Apr", or "skip")');
    return true;
  }

  return false;
}

async function finishTaskCreation(ctx: Context, session: TaskSession, dueDate?: string): Promise<void> {
  const input = {
    title: session.title!,
    area: session.area,
    priority: session.priority ?? ('P3-Medium' as TaskPriority),
    dueDate,
  };

  try {
    // Primary — Notion (always reachable)
    const task = await createTask(input);

    // Secondary — Obsidian (best-effort; embeds notion_id to prevent double-sync)
    writeTask({ ...input, notionId: task.id }).catch((err) =>
      logger.warn('Obsidian task write failed (data safe in Notion)', { err })
    );

    const dueLine = dueDate ? `\n📅 Due: <b>${dueDate}</b>` : '';
    const areaLine = input.area ? `\n📂 Area: <b>${input.area}</b>` : '';
    await ctx.reply(
      `✅ Task created!\n\n📋 <b>${escapeHtml(input.title)}</b>${areaLine}\n🎯 Priority: <b>${input.priority}</b>${dueLine}`,
      { parse_mode: 'HTML' }
    );
  } catch (error) {
    logger.error('Failed to create task', { error });
    await ctx.reply('❌ Failed to create task. Please try again.');
  }
}
