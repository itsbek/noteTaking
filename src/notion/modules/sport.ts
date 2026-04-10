import { notionClient, notionRateLimiter } from '../client';
import { DB_IDS } from '../databases';
import { logger } from '../../utils/logger';
import { formatDate } from '../../utils/formatter';

export type SportType = 'Run' | 'Gym' | 'Cycling' | 'Swimming' | 'Football' | 'Other';

export interface SportSession {
  id: string;
  activity: string;
  type: SportType;
  date: string;
  durationMin: number;
  distanceKm?: number;
  notes?: string;
}

export interface LogSportInput {
  activity: string;
  type: SportType;
  durationMin: number;
  distanceKm?: number;
  notes?: string;
  date?: string;
}

/**
 * Logs a sport/workout session to the Notion Sport database.
 */
export async function logSportSession(input: LogSportInput): Promise<SportSession> {
  try {
    notionRateLimiter.check();

    const date = input.date ?? formatDate();

    const properties: Record<string, unknown> = {
      Activity: {
        title: [{ text: { content: input.activity } }],
      },
      Type: {
        select: { name: input.type },
      },
      Date: {
        date: { start: date },
      },
      'Duration (min)': {
        number: input.durationMin,
      },
    };

    if (input.distanceKm !== undefined) {
      properties['Distance (km)'] = { number: input.distanceKm };
    }

    if (input.notes) {
      properties['Notes'] = {
        rich_text: [{ text: { content: input.notes } }],
      };
    }

    const response = await notionClient.pages.create({
      parent: { database_id: DB_IDS.SPORT },
      properties: properties as Parameters<typeof notionClient.pages.create>[0]['properties'],
    });

    logger.info(`Sport session logged: "${input.activity}" (${input.durationMin}min)`);

    return {
      id: response.id,
      activity: input.activity,
      type: input.type,
      date,
      durationMin: input.durationMin,
      distanceKm: input.distanceKm,
      notes: input.notes,
    };
  } catch (error) {
    logger.error('Failed to log sport session', { error, input });
    throw error;
  }
}

/**
 * Fetches sport sessions for the current week.
 */
export async function getSportSessionsThisWeek(): Promise<SportSession[]> {
  try {
    notionRateLimiter.check();

    const weekStart = getWeekStart();

    const response = await notionClient.databases.query({
      database_id: DB_IDS.SPORT,
      filter: {
        property: 'Date',
        date: { on_or_after: weekStart },
      },
      sorts: [{ property: 'Date', direction: 'descending' }],
    });

    return response.results.map(extractSession).filter((s): s is SportSession => s !== null);
  } catch (error) {
    logger.error('Failed to fetch sport sessions this week', { error });
    throw error;
  }
}

/** Helper: extracts a SportSession from a Notion page result */
function extractSession(page: unknown): SportSession | null {
  try {
    const p = page as { id: string; properties: Record<string, unknown> };
    const props = p.properties;

    const activityProp = props['Activity'] as { title: Array<{ plain_text: string }> } | undefined;
    const activity = activityProp?.title?.[0]?.plain_text ?? '';
    if (!activity) return null;

    const typeProp = props['Type'] as { select: { name: SportType } } | undefined;
    const dateProp = props['Date'] as { date: { start: string } } | undefined;
    const durationProp = props['Duration (min)'] as { number: number } | undefined;
    const distanceProp = props['Distance (km)'] as { number: number } | undefined;
    const notesProp = props['Notes'] as { rich_text: Array<{ plain_text: string }> } | undefined;

    return {
      id: p.id,
      activity,
      type: typeProp?.select?.name ?? 'Other',
      date: dateProp?.date?.start ?? formatDate(),
      durationMin: durationProp?.number ?? 0,
      distanceKm: distanceProp?.number,
      notes: notesProp?.rich_text?.[0]?.plain_text,
    };
  } catch {
    return null;
  }
}

function getWeekStart(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = (day === 0 ? -6 : 1 - day);
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return monday.toISOString().split('T')[0]!;
}
