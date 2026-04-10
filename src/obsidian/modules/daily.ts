import { obsidianClient } from '../client';
import { dailyNoteTemplate } from '../templates';
import { formatDate } from '../../utils/formatter';
import { logger } from '../../utils/logger';

/**
 * Returns the relative vault path for a daily note.
 */
export function getDailyNotePath(date: Date = new Date()): string {
  const dateStr = formatDate(date);
  return `Daily Notes/${dateStr}.md`;
}

/**
 * Creates today's daily note in the Obsidian vault if it does not already exist.
 * Returns the path and whether it was newly created.
 */
export async function createDailyNote(
  date: Date = new Date()
): Promise<{ path: string; created: boolean }> {
  const notePath = getDailyNotePath(date);

  try {
    const exists = await obsidianClient.fileExists(notePath);
    if (exists) {
      logger.debug(`Daily note already exists: ${notePath}`);
      return { path: notePath, created: false };
    }

    const content = dailyNoteTemplate(date);
    await obsidianClient.writeFile(notePath, content);

    logger.info(`Daily note created: ${notePath}`);
    return { path: notePath, created: true };
  } catch (error) {
    logger.error('Failed to create daily note', { error, notePath });
    throw error;
  }
}

/**
 * Appends a section of text to today's daily note.
 * Used for evening reflection answers from the bot.
 */
export async function appendToDailyNote(text: string, date: Date = new Date()): Promise<void> {
  const notePath = getDailyNotePath(date);

  try {
    // Ensure note exists first
    await createDailyNote(date);
    await obsidianClient.appendToFile(notePath, `\n${text}\n`);
    logger.info(`Appended to daily note: ${notePath}`);
  } catch (error) {
    logger.error('Failed to append to daily note', { error, notePath });
    throw error;
  }
}
