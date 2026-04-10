import type { CommandContext, Context } from 'grammy';
import { notionClient, notionRateLimiter } from '../../notion/client';
import { DB_IDS } from '../../notion/databases';
import { searchVault } from '../../obsidian/modules/search';
import { escapeHtml, truncate } from '../../utils/formatter';
import { logger } from '../../utils/logger';

// In-memory store for users awaiting a search query
const awaitingSearch = new Set<number>();

/**
 * /search [query] — searches Notion databases and Obsidian vault.
 */
export async function searchCommand(ctx: CommandContext<Context>): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;

  const query = ctx.match?.trim();

  if (query) {
    await performSearch(ctx, query);
  } else {
    awaitingSearch.add(userId);
    await ctx.reply('🔍 What are you looking for?');
  }
}

/**
 * Handles text messages from users in the awaiting-search state.
 */
export async function handleSearchReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || !awaitingSearch.has(userId)) return false;

  const query = ctx.message?.text?.trim();
  if (!query) return false;

  awaitingSearch.delete(userId);
  await performSearch(ctx, query);
  return true;
}

async function performSearch(ctx: Context, query: string): Promise<void> {
  await ctx.reply(`🔍 Searching for "<b>${escapeHtml(query)}</b>"...`, { parse_mode: 'HTML' });

  try {
    const [notionResults, obsidianResults] = await Promise.all([
      searchNotion(query),
      searchVault(query, 5),
    ]);

    const lines: string[] = [];

    if (notionResults.length > 0) {
      lines.push('<b>📋 Notion Results</b>');
      for (const r of notionResults) {
        lines.push(`  • [${r.db}] <b>${escapeHtml(r.title)}</b>`);
      }
    } else {
      lines.push('<b>📋 Notion</b>: no results');
    }

    lines.push('');

    if (obsidianResults.length > 0) {
      lines.push('<b>📝 Obsidian Results</b>');
      for (const r of obsidianResults) {
        const excerpt = truncate(r.excerpt.replace(/\n/g, ' '), 80);
        lines.push(`  • <code>${escapeHtml(r.path)}</code>`);
        lines.push(`    <i>${escapeHtml(excerpt)}</i>`);
      }
    } else {
      lines.push('<b>📝 Obsidian</b>: no results');
    }

    if (notionResults.length === 0 && obsidianResults.length === 0) {
      await ctx.reply(`No results found for "<b>${escapeHtml(query)}</b>".`, {
        parse_mode: 'HTML',
      });
      return;
    }

    await ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
  } catch (error) {
    logger.error('Search failed', { error, query });
    await ctx.reply('❌ Search failed. Please try again.');
  }
}

interface NotionSearchResult {
  db: string;
  title: string;
  id: string;
}

/**
 * Searches Notion tasks, goals, and inbox by title.
 */
async function searchNotion(query: string): Promise<NotionSearchResult[]> {
  const results: NotionSearchResult[] = [];

  const databases: Array<{ id: string; label: string; titleProp: string }> = [
    { id: DB_IDS.TASKS, label: 'Task', titleProp: 'Task' },
    { id: DB_IDS.GOALS, label: 'Goal', titleProp: 'Goal' },
    { id: DB_IDS.INBOX, label: 'Inbox', titleProp: 'Name' },
  ];

  for (const db of databases) {
    try {
      notionRateLimiter.check();
      const response = await notionClient.databases.query({
        database_id: db.id,
        filter: {
          property: db.titleProp,
          title: { contains: query },
        },
        page_size: 5,
      });

      for (const page of response.results) {
        const p = page as { id: string; properties: Record<string, unknown> };
        const titleProp = p.properties[db.titleProp] as
          | { title: Array<{ plain_text: string }> }
          | undefined;
        const title = titleProp?.title?.[0]?.plain_text ?? '';
        if (title) results.push({ db: db.label, title, id: p.id });
      }
    } catch (error) {
      logger.warn(`Notion search failed for ${db.label}`, { error });
    }
  }

  return results.slice(0, 5);
}
