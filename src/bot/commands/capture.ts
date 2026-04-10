import type { CommandContext, Context } from 'grammy';
import { writeInboxEntry } from '../../obsidian/modules/inbox';
import { addToInbox } from '../../notion/modules/inbox';
import { sanitizeInput, escapeHtml, truncate } from '../../utils/formatter';
import { SessionSet } from '../../utils/session';
import { logger } from '../../utils/logger';

const awaitingCapture = new SessionSet();

/**
 * /capture [text] — writes to Obsidian Inbox (primary), then syncs to Notion (best-effort).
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
    // Primary — Obsidian (must succeed)
    await writeInboxEntry(text);

    // Secondary — Notion (best-effort, non-blocking)
    addToInbox(text, 'Telegram').catch((err) =>
      logger.warn('Notion inbox sync failed (data safe in Obsidian)', { err })
    );

    const preview = truncate(escapeHtml(text), 100);
    await ctx.reply(`✅ Captured: "<b>${preview}</b>"`, { parse_mode: 'HTML' });
  } catch (error) {
    logger.error('Capture failed', { error });
    await ctx.reply('❌ Failed to capture. Please try again.');
  }
}
