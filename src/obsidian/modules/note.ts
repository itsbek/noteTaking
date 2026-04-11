import { obsidianClient } from '../client';
import { genericNoteTemplate, projectNoteTemplate } from '../templates';
import { logger } from '../../utils/logger';

/**
 * Sanitises a string for use as a file name.
 * Rejects path traversal sequences before stripping other invalid characters.
 */
function sanitiseFileName(name: string): string {
  // Detect traversal attempts before any stripping — the raw string must be safe
  if (/\.\./.test(name) || /[/\\]/.test(name)) {
    throw new Error('Invalid note title: path traversal characters are not allowed');
  }
  return name
    .replace(/[?%*:|"<>]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

/**
 * Creates a new note in the Obsidian vault under /Notes/.
 * Returns the relative vault path of the created note.
 */
export async function createNote(
  title: string,
  content?: string
): Promise<{ path: string }> {
  const safeTitle = sanitiseFileName(title);
  const notePath = `Notes/${safeTitle}.md`;

  try {
    const body = content ?? genericNoteTemplate(title);
    await obsidianClient.writeFile(notePath, body);

    logger.info(`Note created: ${notePath}`);
    return { path: notePath };
  } catch (error) {
    logger.error('Failed to create note', { error, title });
    throw error;
  }
}

/**
 * Creates a project note in the Obsidian vault under /Projects/.
 */
export async function createProjectNote(title: string): Promise<{ path: string }> {
  const safeTitle = sanitiseFileName(title);
  const notePath = `Projects/${safeTitle}.md`;

  try {
    const content = projectNoteTemplate(title);
    await obsidianClient.writeFile(notePath, content);

    logger.info(`Project note created: ${notePath}`);
    return { path: notePath };
  } catch (error) {
    logger.error('Failed to create project note', { error, title });
    throw error;
  }
}
