import { obsidianClient } from '../client';
import { formatDate, sanitizeInput, yamlValue } from '../../utils/formatter';
import { logger } from '../../utils/logger';

export interface ObsidianInboxEntry {
  path: string;
  text: string;
  createdAt: string;
}

/**
 * Writes a capture entry to the Obsidian Inbox folder as a timestamped markdown file.
 * Format: Inbox/YYYY-MM-DD-HHmmss.md
 * @param notionId - When provided, embeds the Notion page ID in frontmatter so the
 *                   Obsidian→Notion sync job knows this entry is already in Notion.
 */
export async function writeInboxEntry(
  text: string,
  source = 'Telegram',
  notionId?: string
): Promise<ObsidianInboxEntry> {
  const clean = sanitizeInput(text);
  const now = new Date();
  const dateStr = formatDate(now);
  const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const fileName = `${dateStr}-${timeStr}.md`;
  const filePath = `Inbox/${fileName}`;

  const content = [
    '---',
    `source: ${yamlValue(source)}`,
    `status: "Unprocessed"`,
    `created: "${now.toISOString()}"`,
    ...(notionId ? [`notion_id: "${notionId}"`] : []),
    '---',
    '',
    clean,
    '',
  ].join('\n');

  await obsidianClient.writeFile(filePath, content);
  logger.info(`Inbox entry written to Obsidian: ${filePath}`);

  return { path: filePath, text: clean, createdAt: now.toISOString() };
}
