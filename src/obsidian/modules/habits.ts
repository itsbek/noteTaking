import { obsidianClient } from '../client';
import { formatDate, formatDisplayDate, sanitizeInput } from '../../utils/formatter';
import { logger } from '../../utils/logger';

/**
 * Appends a habit check-in to today's habit log file: Habits/YYYY-MM-DD.md
 * Creates the file with a header if it does not yet exist for today.
 */
export async function writeHabitEntry(habitName: string, done = true, notes?: string): Promise<void> {
  const name = sanitizeInput(habitName);
  const today = formatDate();
  const filePath = `Habits/${today}.md`;
  const time = new Date().toTimeString().slice(0, 5);
  const notesStr = notes ? ` — ${sanitizeInput(notes)}` : '';
  const line = `- [${done ? 'x' : ' '}] ${name} · ${time}${notesStr}\n`;

  const exists = await obsidianClient.fileExists(filePath);
  if (!exists) {
    const header = `# Habits — ${formatDisplayDate()}\n\n`;
    await obsidianClient.writeFile(filePath, header);
  }

  await obsidianClient.appendToFile(filePath, line);
  logger.info(`Habit logged to Obsidian: ${filePath} — "${name}"`);
}

/**
 * Reads today's habit log and returns a list of recorded habit names.
 * Used to populate the habit picker keyboard as a fallback when Notion is unavailable.
 */
export async function readTodayHabitNames(): Promise<string[]> {
  const today = formatDate();
  const filePath = `Habits/${today}.md`;
  const content = await obsidianClient.readFile(filePath);
  if (!content) return [];

  const names: string[] = [];
  for (const line of content.split('\n')) {
    const match = line.match(/^- \[.\] (.+?) ·/);
    if (match?.[1]) names.push(match[1]);
  }
  return names;
}
