import type { CommandContext, Context } from 'grammy';
import { notionClient, notionRateLimiter } from '../../notion/client';
import { DB_IDS } from '../../notion/databases';
import { searchVault } from '../../obsidian/modules/search';
import { sanitizeInput, escapeHtml, truncate } from '../../utils/formatter';
import { SessionSet } from '../../utils/session';
import { logger } from '../../utils/logger';

const awaitingSearch = new SessionSet();

/**
 * /search [query] — searches Obsidian vault (primary) and Notion (secondary).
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

export async function handleSearchReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || !awaitingSearch.has(userId)) return false;

  const query = ctx.message?.text?.trim();
  if (!query) return false;

  awaitingSearch.delete(userId);
  await performSearch(ctx, query);
  return true;
}

async function performSearch(ctx: Context, raw: string): Promise<void> {
  const query = sanitizeInput(raw, 200);
  await ctx.reply(`🔍 Searching for "<b>${escapeHtml(query)}</b>"...`, { parse_mode: 'HTML' });

  try {
    // Obsidian search runs directly on the local vault — always try first
    const [obsidianResults, notionResults] = await Promise.all([
      searchVault(query, 5),
      searchNotion(query),
    ]);

    const lines: string[] = [];

    lines.push('<b>📝 Obsidian</b>');
    if (obsidianResults.length > 0) {
      for (const r of obsidianResults) {
        const excerpt = truncate(r.excerpt.replace(/\n/g, ' '), 80);
        lines.push(`  • <code>${escapeHtml(r.path)}</code>`);
        lines.push(`    <i>${escapeHtml(excerpt)}</i>`);
      }
    } else {
      lines.push('  No results');
    }

    lines.push('');
    lines.push('<b>📋 Notion</b>');
    if (notionResults.length > 0) {
      for (const r of notionResults) {
        lines.push(`  • [${r.db}] ${escapeHtml(r.title)}`);
      }
    } else {
      lines.push('  No results');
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
}

async function searchNotion(query: string): Promise<NotionSearchResult[]> {
  const results: NotionSearchResult[] = [];
  const databases = [
    { id: DB_IDS.TASKS, label: 'Task', titleProp: 'Task' },
    { id: DB_IDS.GOALS, label: 'Goal', titleProp: 'Goal' },
    { id: DB_IDS.INBOX, label: 'Inbox', titleProp: 'Name' },
  ];

  for (const db of databases) {
    try {
      notionRateLimiter.check();
      const response = await notionClient.databases.query({
        database_id: db.id,
        filter: { property: db.titleProp, title: { contains: query } },
        page_size: 5,
      });
      for (const page of response.results) {
        const p = page as { id: string; properties: Record<string, unknown> };
        const titleProp = p.properties[db.titleProp] as { title: Array<{ plain_text: string }> } | undefined;
        const title = titleProp?.title?.[0]?.plain_text ?? '';
        if (title) results.push({ db: db.label, title });
      }
    } catch (err) {
      logger.warn(`Notion search failed for ${db.label}`, { err });
    }
  }

  return results.slice(0, 5);
}
