import type { CommandContext, Context } from 'grammy';
import { createNote } from '../../obsidian/modules/note';
import { sanitizeInput, escapeHtml } from '../../utils/formatter';
import { SessionSet } from '../../utils/session';
import { logger } from '../../utils/logger';

const awaitingNoteTitle = new SessionSet();

/**
 * /note [title] — Creates a new Obsidian note.
 */
export async function noteCommand(ctx: CommandContext<Context>): Promise<void> {
  const userId = ctx.from?.id;
  if (!userId) return;

  const title = ctx.match?.trim();

  if (title) {
    await performNoteCreation(ctx, title);
  } else {
    awaitingNoteTitle.add(userId);
    await ctx.reply('📝 What should the note be titled?');
  }
}

export async function handleNoteReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || !awaitingNoteTitle.has(userId)) return false;

  const title = ctx.message?.text?.trim();
  if (!title) return false;

  awaitingNoteTitle.delete(userId);
  await performNoteCreation(ctx, title);
  return true;
}

async function performNoteCreation(ctx: Context, raw: string): Promise<void> {
  const title = sanitizeInput(raw, 200);
  try {
    await createNote(title);
    await ctx.reply(
      `✅ Note created: <code>Notes/${escapeHtml(title)}.md</code>`,
      { parse_mode: 'HTML' }
    );
  } catch (error) {
    logger.error('Failed to create note', { error });
    await ctx.reply('❌ Failed to create note. Please try again.');
  }
}
