import { obsidianClient } from '../client';
import { formatDate, sanitizeInput, yamlValue, toSlug } from '../../utils/formatter';
import { logger } from '../../utils/logger';
import type { GoalArea, GoalTimeframe } from '../../notion/modules/goals';

export interface ObsidianGoal {
  path: string;
  title: string;
  area: GoalArea;
  timeframe: GoalTimeframe;
}

/**
 * Writes a goal to the Obsidian vault as Goals/slug.md with YAML frontmatter.
 * @param notionId - When provided, embeds the Notion page ID so the sync job skips this file.
 */
export async function writeGoal(input: {
  title: string;
  area: GoalArea;
  timeframe: GoalTimeframe;
  notionId?: string;
}): Promise<ObsidianGoal> {
  const title = sanitizeInput(input.title);
  const slug = toSlug(title);
  const filePath = `Goals/${slug}.md`;

  const content = [
    '---',
    `title: ${yamlValue(title)}`,
    `area: ${yamlValue(input.area)}`,
    `timeframe: ${yamlValue(input.timeframe)}`,
    `status: "Active"`,
    `progress: 0`,
    `created: "${formatDate()}"`,
    ...(input.notionId ? [`notion_id: "${input.notionId}"`] : []),
    '---',
    '',
    `# ${title}`,
    '',
    '## Key Results',
    '',
    '## Notes',
    '',
  ].join('\n');

  await obsidianClient.writeFile(filePath, content);
  logger.info(`Goal written to Obsidian: ${filePath}`);

  return { path: filePath, title, area: input.area, timeframe: input.timeframe };
}
