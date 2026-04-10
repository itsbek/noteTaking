import { getLLMProvider } from './client';
import { env } from '../utils/env';
import { logger } from '../utils/logger';
import type { Task } from '../notion/modules/tasks';
import type { Goal } from '../notion/modules/goals';

export interface WeekData {
  tasksCompleted: number;
  habitsLogged: number;
  sportSessions: number;
  topTasks?: string[];
  goals?: string[];
  notes?: string;
}

function systemPrompt(): string {
  return `You are a personal assistant for ${env.USER_NAME}. You help them stay organised, motivated, and focused on their goals. Be direct and personal — you are talking to ${env.USER_NAME}, not a generic user. Keep responses concise and practical. Use plain text only.`;
}

/**
 * Summarises a week's worth of activity data into a readable paragraph.
 */
export async function summariseWeek(data: WeekData): Promise<string> {
  try {
    const prompt = `Summarise my week:
- Tasks completed: ${data.tasksCompleted}
- Habits logged: ${data.habitsLogged}
- Sport sessions: ${data.sportSessions}
${data.topTasks?.length ? `- Key tasks done: ${data.topTasks.join(', ')}` : ''}
${data.goals?.length ? `- Active goals: ${data.goals.join(', ')}` : ''}
${data.notes ? `- Notes: ${data.notes}` : ''}

Write a 3-4 sentence encouraging summary of my week's progress.`;

    const result = await getLLMProvider().chat(
      [{ role: 'user', content: prompt }],
      systemPrompt(),
      300
    );

    logger.info('Week summary generated');
    return result;
  } catch (error) {
    logger.error('Failed to generate week summary', { error });
    throw error;
  }
}

/**
 * Suggests a priority ordering for a list of tasks with brief reasoning.
 */
export async function suggestPriorities(tasks: Task[]): Promise<string> {
  try {
    const taskList = tasks
      .slice(0, 10)
      .map((t, i) => `${i + 1}. [${t.priority}] ${t.title}${t.dueDate ? ` (due: ${t.dueDate})` : ''}`)
      .join('\n');

    const prompt = `Here are my current tasks:\n${taskList}\n\nSuggest what I should focus on first today and why. Be concise (max 5 sentences).`;

    const result = await getLLMProvider().chat(
      [{ role: 'user', content: prompt }],
      systemPrompt(),
      400
    );

    logger.info('Priority suggestions generated');
    return result;
  } catch (error) {
    logger.error('Failed to generate priority suggestions', { error });
    throw error;
  }
}

/**
 * Generates a motivational morning briefing based on today's tasks and active goals.
 */
export async function morningBriefing(tasks: Task[], goals: Goal[]): Promise<string> {
  try {
    const taskList =
      tasks
        .slice(0, 5)
        .map((t) => `- [${t.priority}] ${t.title}${t.dueDate ? ` (due: ${t.dueDate})` : ''}`)
        .join('\n') || '- No tasks for today';

    const goalList =
      goals
        .slice(0, 3)
        .map((g) => `- ${g.title} (${g.area}, ${g.progress}% done)`)
        .join('\n') || '- No active goals';

    const prompt = `Good morning! Here's my day:\n\nTasks:\n${taskList}\n\nActive goals:\n${goalList}\n\nWrite a brief, energising morning message (3-4 sentences). Mention one key focus and one word of encouragement.`;

    const result = await getLLMProvider().chat(
      [{ role: 'user', content: prompt }],
      systemPrompt(),
      350
    );

    logger.info('Morning briefing generated');
    return result;
  } catch (error) {
    logger.error('Failed to generate morning briefing', { error });
    throw error;
  }
}
