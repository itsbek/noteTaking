import type { CommandContext, Context } from 'grammy';
import { addToInbox } from '../../notion/modules/inbox';
import { escapeHtml, truncate } from '../../utils/formatter';
import { logger } from '../../utils/logger';

// In-memory store for users awaiting a capture reply
const awaitingCapture = new Set<number>();

/**
 * /capture [text] — Adds text to Notion Inbox.
 * If no text provided, prompts the user and waits for their reply.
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

/**
 * Message handler for users in the awaiting-capture state.
 * Call this from the bot's message handler for text messages.
 */
export async function handleCaptureReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || !awaitingCapture.has(userId)) return false;

  const text = ctx.message?.text?.trim();
  if (!text) return false;

  awaitingCapture.delete(userId);
  await performCapture(ctx, text);
  return true;
}

/** Shared logic to perform the actual capture and send confirmation */
async function performCapture(ctx: Context, text: string): Promise<void> {
  try {
    await addToInbox(text, 'Telegram');
    const preview = truncate(escapeHtml(text), 100);
    await ctx.reply(`✅ Captured: "<b>${preview}</b>"`, { parse_mode: 'HTML' });
  } catch (error) {
    logger.error('Capture failed', { error });
    await ctx.reply('❌ Failed to capture. Please try again.');
  }
}
