import { obsidianClient } from '../client';
import { formatDate, formatDisplayDate, sanitizeInput } from '../../utils/formatter';
import { logger } from '../../utils/logger';

/**
 * Appends a habit check-in to today's habit log file: Habits/YYYY-MM-DD.md
 * Creates the file with frontmatter + header if it does not yet exist for today.
 * Files written by the bot do NOT get notion_id per-line — the bot writes to
 * Notion directly. The Obsidian→Notion sync job only picks up past-day files
 * written directly in Obsidian (notion_synced: false).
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
    // Include frontmatter so the sync job can identify and skip today's file
    const header = [
      '---',
      `date: "${today}"`,
      `notion_synced: "bot"`,  // "bot" = written via bot, Notion already updated in real-time
      '---',
      '',
      `# Habits — ${formatDisplayDate()}`,
      '',
    ].join('\n');
    await obsidianClient.writeFile(filePath, header);
  }

  await obsidianClient.appendToFile(filePath, line);
  logger.info(`Habit logged to Obsidian: ${filePath} — "${name}"`);
}

/**
 * Reads today's habit log and returns a list of recorded habit names.
 * Used as fallback when Notion is unavailable.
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
