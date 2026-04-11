import type { CommandContext, Context } from 'grammy';
import { writeInboxEntry } from '../../obsidian/modules/inbox';
import { addToInbox } from '../../notion/modules/inbox';
import { sanitizeInput, escapeHtml, truncate } from '../../utils/formatter';
import { SessionSet } from '../../utils/session';
import { logger } from '../../utils/logger';

const awaitingCapture = new SessionSet();

/**
 * /capture [text] — writes to Notion Inbox (primary, always reachable), then
 * mirrors to Obsidian (best-effort, non-blocking). The Notion page ID is embedded
 * in the Obsidian frontmatter so the Obsidian→Notion sync job skips it.
 */
export async function captureCommand(ctx: CommandContext<Context>): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;

  const text = ctx.match?.trim();

  if (text) {
    await performCapture(ctx, text);
  } else {
    awaitingCapture.add(userId);
    await ctx.reply('What do you want to capture?');
  }
}

export async function handleCaptureReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || !awaitingCapture.has(userId)) return false;

  const text = ctx.message?.text?.trim();
  if (!text) return false;

  awaitingCapture.delete(userId);
  await performCapture(ctx, text);
  return true;
}

async function performCapture(ctx: Context, raw: string): Promise<void> {
  const text = sanitizeInput(raw);
  try {
    // Primary — Notion (always reachable, regardless of network/location)
    const entry = await addToInbox(text, 'Telegram');

    // Secondary — Obsidian (best-effort; embeds notion_id to prevent double-sync)
    writeInboxEntry(text, 'Telegram', entry.id).catch((err) =>
      logger.warn('Obsidian inbox write failed (data safe in Notion)', { err })
    );

    const preview = truncate(escapeHtml(text), 100);
    await ctx.reply(`✅ Captured: "<b>${preview}</b>"`, { parse_mode: 'HTML' });
  } catch (error) {
    logger.error('Capture failed', { error });
    await ctx.reply('❌ Failed to capture. Please try again.');
  }
}
