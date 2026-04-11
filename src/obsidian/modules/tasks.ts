import { obsidianClient } from '../client';
import { formatDate, sanitizeInput, yamlValue, toSlug } from '../../utils/formatter';
import { logger } from '../../utils/logger';
import type { TaskArea, TaskPriority } from '../../notion/modules/tasks';

export interface ObsidianTask {
  path: string;
  title: string;
  priority: TaskPriority;
  area?: TaskArea;
  dueDate?: string;
}

/**
 * Writes a task to the Obsidian vault as Tasks/YYYY-MM-DD-slug.md with YAML frontmatter.
 * @param notionId - When provided, embeds the Notion page ID so the sync job skips this file.
 */
export async function writeTask(input: {
  title: string;
  priority: TaskPriority;
  area?: TaskArea;
  dueDate?: string;
  notionId?: string;
}): Promise<ObsidianTask> {
  const title = sanitizeInput(input.title);
  const now = new Date();
  const dateStr = formatDate(now);
  const slug = toSlug(title);
  const filePath = `Tasks/${dateStr}-${slug}.md`;

  const frontmatter = [
    '---',
    `title: ${yamlValue(title)}`,
    `status: "Not started"`,
    `priority: ${yamlValue(input.priority)}`,
    ...(input.area ? [`area: ${yamlValue(input.area)}`] : []),
    ...(input.dueDate ? [`due: "${input.dueDate}"`] : []),
    `created: "${now.toISOString()}"`,
    ...(input.notionId ? [`notion_id: "${input.notionId}"`] : []),
    '---',
    '',
    `# ${title}`,
    '',
    '## Notes',
    '',
  ].join('\n');

  await obsidianClient.writeFile(filePath, frontmatter);
  logger.info(`Task written to Obsidian: ${filePath}`);

  return { path: filePath, title, priority: input.priority, area: input.area, dueDate: input.dueDate };
}
