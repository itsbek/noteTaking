import { env } from '../utils/env';

/**
 * Notion database ID constants loaded from validated environment config.
 * Import this module wherever a database ID is needed.
 */
export const DB_IDS = {
  INBOX: env.NOTION_INBOX_DB_ID,
  TASKS: env.NOTION_TASKS_DB_ID,
  GOALS: env.NOTION_GOALS_DB_ID,
  HABITS: env.NOTION_HABITS_DB_ID,
  PROJECTS: env.NOTION_PROJECTS_DB_ID,
  SPORT: env.NOTION_SPORT_DB_ID,
} as const;

export type DatabaseId = (typeof DB_IDS)[keyof typeof DB_IDS];
