import Anthropic from '@anthropic-ai/sdk';
import { env } from '../utils/env';
import { logger } from '../utils/logger';
import type { Task } from '../notion/modules/tasks';
import type { Goal } from '../notion/modules/goals';

const MODEL = 'claude-sonnet-4-20250514';

const SYSTEM_PROMPT = `You are a personal life management assistant integrated into someone's Personal OS.
You help the user stay organised, motivated, and focused on their goals.
Keep responses concise, warm, and practical. Use plain text (no markdown unless requested).`;

let anthropicClient: Anthropic | null = null;

function getClient(): Anthropic {
  if (!anthropicClient) {
    anthropicClient = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  }
  return anthropicClient;
}

export interface WeekData {
  tasksCompleted: number;
  habitsLogged: number;
  sportSessions: number;
  topTasks?: string[];
  goals?: string[];
  notes?: string;
}

/**
 * Summarises a week's worth of activity data into a readable paragraph.
 */
export async function summariseWeek(data: WeekData): Promise<string> {
  try {
    const client = getClient();

    const prompt = `Summarise my week based on this data:
- Tasks completed: ${data.tasksCompleted}
- Habits logged: ${data.habitsLogged}
- Sport sessions: ${data.sportSessions}
${data.topTasks?.length ? `- Key tasks done: ${data.topTasks.join(', ')}` : ''}
${data.goals?.length ? `- Active goals: ${data.goals.join(', ')}` : ''}
${data.notes ? `- Notes: ${data.notes}` : ''}

Write a 3-4 sentence encouraging summary of my week's progress.`;

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 300,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = response.content[0];
    if (text?.type !== 'text') throw new Error('Unexpected response type from Claude');

    logger.info('Week summary generated via Claude');
    return text.text;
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
    const client = getClient();

    const taskList = tasks
      .slice(0, 10)
      .map((t, i) => `${i + 1}. [${t.priority}] ${t.title}${t.dueDate ? ` (due: ${t.dueDate})` : ''}`)
      .join('\n');

    const prompt = `Here are my current tasks:
${taskList}

Suggest what I should focus on first today and why. Be concise (max 5 sentences).`;

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 400,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = response.content[0];
    if (text?.type !== 'text') throw new Error('Unexpected response type from Claude');

    logger.info('Priority suggestions generated via Claude');
    return text.text;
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
    const client = getClient();

    const taskList = tasks
      .slice(0, 5)
      .map((t) => `- [${t.priority}] ${t.title}${t.dueDate ? ` (due: ${t.dueDate})` : ''}`)
      .join('\n') || '- No tasks for today';

    const goalList = goals
      .slice(0, 3)
      .map((g) => `- ${g.title} (${g.area}, ${g.progress}% done)`)
      .join('\n') || '- No active goals';

    const prompt = `Good morning! Here's my situation:

Tasks due/in progress:
${taskList}

Active goals:
${goalList}

Write a brief, energising morning message (3-4 sentences) to start my day well.
Mention one key thing to focus on and one word of encouragement.`;

    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 350,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = response.content[0];
    if (text?.type !== 'text') throw new Error('Unexpected response type from Claude');

    logger.info('Morning briefing generated via Claude');
    return text.text;
  } catch (error) {
    logger.error('Failed to generate morning briefing', { error });
    throw error;
  }
}
