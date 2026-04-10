import { notionClient, notionRateLimiter } from '../client';
import { DB_IDS } from '../databases';
import { logger } from '../../utils/logger';

export type InboxSource = 'Telegram' | 'Web' | 'Email' | 'Manual';
export type InboxStatus = 'Unprocessed' | 'Processed' | 'Archived';

export interface InboxEntry {
  id: string;
  name: string;
  source: InboxSource;
  status: InboxStatus;
  notes?: string;
  createdTime: string;
}

/**
 * Adds a new entry to the Notion Inbox database.
 * @param text - The captured text / title
 * @param source - Origin of the capture (default: Telegram)
 * @param notes - Optional additional context
 */
export async function addToInbox(
  text: string,
  source: InboxSource = 'Telegram',
  notes?: string
): Promise<InboxEntry> {
  try {
    notionRateLimiter.check();

    const properties: Record<string, unknown> = {
      Name: {
        title: [{ text: { content: text } }],
      },
      Source: {
        select: { name: source },
      },
      Status: {
        select: { name: 'Unprocessed' },
      },
    };

    if (notes) {
      properties['Notes'] = {
        rich_text: [{ text: { content: notes } }],
      };
    }

    const response = await notionClient.pages.create({
      parent: { database_id: DB_IDS.INBOX },
      properties: properties as Parameters<typeof notionClient.pages.create>[0]['properties'],
    });

    logger.info(`Inbox entry created: "${text}" (source: ${source})`);

    return {
      id: response.id,
      name: text,
      source,
      status: 'Unprocessed',
      notes,
      createdTime: (response as unknown as { created_time: string }).created_time ?? new Date().toISOString(),
    };
  } catch (error) {
    logger.error('Failed to add to inbox', { error, text, source });
    throw error;
  }
}
