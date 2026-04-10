import type { CommandContext, Context } from 'grammy';
import { createNote } from '../../obsidian/modules/note';
import { escapeHtml } from '../../utils/formatter';
import { logger } from '../../utils/logger';

// In-memory store for users awaiting a note title
const awaitingNoteTitle = new Set<number>();

/**
 * /note [title] — Creates a new Obsidian note.
 * If no title is provided, prompts the user.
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

/**
 * Handles text messages from users in the awaiting-note-title state.
 * Returns true if the message was consumed.
 */
export async function handleNoteReply(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId || !awaitingNoteTitle.has(userId)) return false;

  const title = ctx.message?.text?.trim();
  if (!title) return false;

  awaitingNoteTitle.delete(userId);
  await performNoteCreation(ctx, title);
  return true;
}

async function performNoteCreation(ctx: Context, title: string): Promise<void> {
  try {
    const { path } = await createNote(title);
    await ctx.reply(
      `✅ Note created: <code>Notes/${escapeHtml(title)}.md</code>`,
      { parse_mode: 'HTML' }
    );
  } catch (error) {
    logger.error('Failed to create note via bot', { error });
    await ctx.reply('❌ Failed to create note. Please try again.');
  }
}
