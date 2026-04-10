import { notionClient, notionRateLimiter } from '../client';
import { DB_IDS } from '../databases';
import { logger } from '../../utils/logger';

export type GoalArea = 'Career' | 'Health' | 'Finance' | 'Relationships' | 'Learning' | 'Creativity';
export type GoalTimeframe = 'Weekly' | 'Monthly' | 'Quarterly' | 'Annual' | '5-year';
export type GoalStatus = 'Active' | 'Achieved' | 'Paused' | 'Dropped';

export interface Goal {
  id: string;
  title: string;
  area: GoalArea;
  timeframe: GoalTimeframe;
  status: GoalStatus;
  progress: number;
  keyResults?: string;
  reviewDate?: string;
}

export interface CreateGoalInput {
  title: string;
  area: GoalArea;
  timeframe: GoalTimeframe;
  keyResults?: string;
  reviewDate?: string;
}

/**
 * Creates a new goal in the Notion Goals database.
 */
export async function createGoal(input: CreateGoalInput): Promise<Goal> {
  try {
    notionRateLimiter.check();

    const properties: Record<string, unknown> = {
      Goal: {
        title: [{ text: { content: input.title } }],
      },
      Area: {
        select: { name: input.area },
      },
      Timeframe: {
        select: { name: input.timeframe },
      },
      Status: {
        select: { name: 'Active' },
      },
      Progress: {
        number: 0,
      },
    };

    if (input.keyResults) {
      properties['Key results'] = {
        rich_text: [{ text: { content: input.keyResults } }],
      };
    }

    if (input.reviewDate) {
      properties['Review date'] = { date: { start: input.reviewDate } };
    }

    const response = await notionClient.pages.create({
      parent: { database_id: DB_IDS.GOALS },
      properties: properties as Parameters<typeof notionClient.pages.create>[0]['properties'],
    });

    logger.info(`Goal created: "${input.title}" (area: ${input.area})`);

    return {
      id: response.id,
      title: input.title,
      area: input.area,
      timeframe: input.timeframe,
      status: 'Active',
      progress: 0,
      keyResults: input.keyResults,
      reviewDate: input.reviewDate,
    };
  } catch (error) {
    logger.error('Failed to create goal', { error, input });
    throw error;
  }
}

/**
 * Fetches all active goals from Notion, optionally grouped by area.
 */
export async function getActiveGoals(): Promise<Goal[]> {
  try {
    notionRateLimiter.check();

    const response = await notionClient.databases.query({
      database_id: DB_IDS.GOALS,
      filter: {
        property: 'Status',
        select: { equals: 'Active' },
      },
      sorts: [{ property: 'Area', direction: 'ascending' }],
    });

    return response.results.map(extractGoal).filter((g): g is Goal => g !== null);
  } catch (error) {
    logger.error('Failed to fetch active goals', { error });
    throw error;
  }
}

/**
 * Groups an array of goals by their area.
 */
export function groupGoalsByArea(goals: Goal[]): Record<GoalArea, Goal[]> {
  const grouped = {} as Record<GoalArea, Goal[]>;
  for (const goal of goals) {
    if (!grouped[goal.area]) grouped[goal.area] = [];
    grouped[goal.area].push(goal);
  }
  return grouped;
}

/** Helper: extracts a Goal from a Notion page result */
function extractGoal(page: unknown): Goal | null {
  try {
    const p = page as { id: string; properties: Record<string, unknown> };
    const props = p.properties;

    const titleProp = props['Goal'] as { title: Array<{ plain_text: string }> } | undefined;
    const title = titleProp?.title?.[0]?.plain_text ?? '';
    if (!title) return null;

    const areaProp = props['Area'] as { select: { name: GoalArea } } | undefined;
    const timeframeProp = props['Timeframe'] as { select: { name: GoalTimeframe } } | undefined;
    const statusProp = props['Status'] as { select: { name: GoalStatus } } | undefined;
    const progressProp = props['Progress'] as { number: number } | undefined;
    const keyResultsProp = props['Key results'] as { rich_text: Array<{ plain_text: string }> } | undefined;
    const reviewDateProp = props['Review date'] as { date: { start: string } } | undefined;

    return {
      id: p.id,
      title,
      area: areaProp?.select?.name ?? 'Career',
      timeframe: timeframeProp?.select?.name ?? 'Monthly',
      status: statusProp?.select?.name ?? 'Active',
      progress: progressProp?.number ?? 0,
      keyResults: keyResultsProp?.rich_text?.[0]?.plain_text,
      reviewDate: reviewDateProp?.date?.start,
    };
  } catch {
    return null;
  }
}
