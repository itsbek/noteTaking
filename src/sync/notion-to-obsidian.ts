import { getCompletedTasksThisWeek } from '../notion/modules/tasks';
import { obsidianClient } from '../obsidian/client';
import { formatDate } from '../utils/formatter';
import { logger } from '../utils/logger';

/**
 * Syncs completed Notion tasks to a running Obsidian log file.
 * Appends tasks completed since the last run to `Logs/completed-tasks.md`.
 */
export async function syncCompletedTasksToObsidian(): Promise<void> {
  try {
    const tasks = await getCompletedTasksThisWeek();

    if (tasks.length === 0) {
      logger.debug('No completed tasks to sync');
      return;
    }

    const today = formatDate();
    const logPath = 'Logs/completed-tasks.md';

    // Ensure the log file has a header if it doesn't exist
    const exists = await obsidianClient.fileExists(logPath);
    if (!exists) {
      await obsidianClient.writeFile(logPath, '# ✅ Completed Tasks Log\n\n');
    }

    const lines = [`\n## Synced ${today}\n`];
    for (const task of tasks) {
      const due = task.dueDate ? ` (due: ${task.dueDate})` : '';
      const area = task.area ? ` [${task.area}]` : '';
      lines.push(`- [x] ${task.title}${area}${due}`);
    }
    lines.push('');

    await obsidianClient.appendToFile(logPath, lines.join('\n'));
    logger.info(`Synced ${tasks.length} completed tasks to Obsidian`);
  } catch (error) {
    logger.error('Notion → Obsidian sync failed', { error });
    throw error;
  }
}
