import { obsidianClient } from '../client';
import { weeklyReviewTemplate } from '../templates';
import { getWeekNumber, getCurrentWeekRange } from '../../utils/formatter';
import { logger } from '../../utils/logger';

/**
 * Returns the relative vault path for a weekly review note.
 */
export function getWeeklyNotePath(date: Date = new Date()): string {
  const weekNum = getWeekNumber(date);
  const year = date.getFullYear();
  return `Weekly Reviews/${year}-W${String(weekNum).padStart(2, '0')}.md`;
}

/**
 * Creates the weekly review note in the Obsidian vault.
 * @param stats - Optional stats to pre-populate the template
 */
export async function createWeeklyReview(
  stats?: { tasksCompleted: number; habitsLogged: number; sportSessions: number },
  date: Date = new Date()
): Promise<{ path: string; created: boolean }> {
  const notePath = getWeeklyNotePath(date);

  try {
    const exists = await obsidianClient.fileExists(notePath);
    if (exists) {
      return { path: notePath, created: false };
    }

    const content = weeklyReviewTemplate(date, stats);
    await obsidianClient.writeFile(notePath, content);

    logger.info(`Weekly review note created: ${notePath}`);
    return { path: notePath, created: true };
  } catch (error) {
    logger.error('Failed to create weekly review note', { error, notePath });
    throw error;
  }
}

/**
 * Appends an AI-generated summary to the weekly review note.
 */
export async function appendSummaryToWeekly(summary: string, date: Date = new Date()): Promise<void> {
  const notePath = getWeeklyNotePath(date);

  try {
    await obsidianClient.appendToFile(notePath, `\n## 🤖 AI Summary\n${summary}\n`);
    logger.info(`Summary appended to weekly review: ${notePath}`);
  } catch (error) {
    logger.error('Failed to append summary to weekly review', { error });
    throw error;
  }
}

/**
 * Formats the week date range for display in Telegram messages.
 */
export function formatWeekRange(): string {
  const { start, end } = getCurrentWeekRange();
  return `${start} → ${end}`;
}
