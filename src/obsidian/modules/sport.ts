import { obsidianClient } from '../client';
import { formatDate, sanitizeInput, yamlValue, toSlug } from '../../utils/formatter';
import { logger } from '../../utils/logger';
import type { SportType } from '../../notion/modules/sport';

export interface ObsidianSportSession {
  path: string;
  activity: string;
  type: SportType;
  durationMin: number;
}

/**
 * Writes a sport session to the Obsidian vault as Sport/YYYY-MM-DD-type.md
 * @param notionId - When provided, embeds the Notion page ID so the sync job skips this file.
 */
export async function writeSportSession(input: {
  activity: string;
  type: SportType;
  durationMin: number;
  distanceKm?: number;
  notes?: string;
  notionId?: string;
}): Promise<ObsidianSportSession> {
  const activity = sanitizeInput(input.activity);
  const today = formatDate();
  const slug = toSlug(input.type);
  const filePath = `Sport/${today}-${slug}.md`;

  const lines = [
    '---',
    `activity: ${yamlValue(activity)}`,
    `type: ${yamlValue(input.type)}`,
    `date: "${today}"`,
    `duration_min: ${input.durationMin}`,
    ...(input.distanceKm !== undefined ? [`distance_km: ${input.distanceKm}`] : []),
    ...(input.notionId ? [`notion_id: "${input.notionId}"`] : []),
    '---',
    '',
    `# ${activity}`,
    '',
  ];

  if (input.notes) {
    lines.push('## Notes', '', sanitizeInput(input.notes), '');
  }

  await obsidianClient.writeFile(filePath, lines.join('\n'));
  logger.info(`Sport session written to Obsidian: ${filePath}`);

  return { path: filePath, activity, type: input.type, durationMin: input.durationMin };
}
