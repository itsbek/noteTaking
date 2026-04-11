import { notionClient, notionRateLimiter } from '../client';
import { DB_IDS } from '../databases';
import { logger } from '../../utils/logger';
import { formatDate } from '../../utils/formatter';

export interface HabitEntry {
  id: string;
  habit: string;
  date: string;
  done: boolean;
  notes?: string;
  streak?: number;
}

/**
 * Logs a habit check-in for today in the Notion Habits database.
 * @param habitName - The name of the habit (e.g. "Morning run")
 * @param notes - Optional notes about this check-in
 * @param done - Whether the habit was completed (default: true)
 */
export async function logHabit(
  habitName: string,
  done = true,
  notes?: string,
  date?: string
): Promise<HabitEntry> {
  try {
    notionRateLimiter.check();

    const today = date ?? formatDate();

    const properties: Record<string, unknown> = {
      Habit: {
        title: [{ text: { content: habitName } }],
      },
      Date: {
        date: { start: today },
      },
      Done: {
        checkbox: done,
      },
    };

    if (notes) {
      properties['Notes'] = {
        rich_text: [{ text: { content: notes } }],
      };
    }

    const response = await notionClient.pages.create({
      parent: { database_id: DB_IDS.HABITS },
      properties: properties as Parameters<typeof notionClient.pages.create>[0]['properties'],
    });

    logger.info(`Habit logged: "${habitName}" for ${today} (done: ${done})`);

    return {
      id: response.id,
      habit: habitName,
      date: today,
      done,
      notes,
    };
  } catch (error) {
    logger.error('Failed to log habit', { error, habitName });
    throw error;
  }
}

/**
 * Fetches all habit entries logged today.
 */
export async function getHabitsToday(): Promise<HabitEntry[]> {
  try {
    notionRateLimiter.check();

    const today = formatDate();

    const response = await notionClient.databases.query({
      database_id: DB_IDS.HABITS,
      filter: {
        property: 'Date',
        date: { equals: today },
      },
    });

    return response.results.map(extractHabit).filter((h): h is HabitEntry => h !== null);
  } catch (error) {
    logger.error('Failed to fetch habits today', { error });
    throw error;
  }
}

/**
 * Fetches distinct habit names from recent entries to populate a selection list.
 */
export async function getRecentHabitNames(): Promise<string[]> {
  try {
    notionRateLimiter.check();

    const response = await notionClient.databases.query({
      database_id: DB_IDS.HABITS,
      sorts: [{ timestamp: 'created_time', direction: 'descending' }],
      page_size: 50,
    });

    const names = new Set<string>();
    for (const page of response.results) {
      const entry = extractHabit(page);
      if (entry) names.add(entry.habit);
      if (names.size >= 10) break;
    }

    return Array.from(names);
  } catch (error) {
    logger.error('Failed to fetch recent habit names', { error });
    throw error;
  }
}

/**
 * Counts the number of habits logged this week.
 */
export async function countHabitsThisWeek(): Promise<number> {
  try {
    notionRateLimiter.check();

    const weekStart = getWeekStart();

    const response = await notionClient.databases.query({
      database_id: DB_IDS.HABITS,
      filter: {
        and: [
          { property: 'Date', date: { on_or_after: weekStart } },
          { property: 'Done', checkbox: { equals: true } },
        ],
      },
    });

    return response.results.length;
  } catch (error) {
    logger.error('Failed to count habits this week', { error });
    throw error;
  }
}

/** Helper: extracts a HabitEntry from a Notion page result */
function extractHabit(page: unknown): HabitEntry | null {
  try {
    const p = page as { id: string; properties: Record<string, unknown> };
    const props = p.properties;

    const habitProp = props['Habit'] as { title: Array<{ plain_text: string }> } | undefined;
    const habit = habitProp?.title?.[0]?.plain_text ?? '';
    if (!habit) return null;

    const dateProp = props['Date'] as { date: { start: string } } | undefined;
    const doneProp = props['Done'] as { checkbox: boolean } | undefined;
    const notesProp = props['Notes'] as { rich_text: Array<{ plain_text: string }> } | undefined;
    const streakProp = props['Streak'] as { number: number } | undefined;

    return {
      id: p.id,
      habit,
      date: dateProp?.date?.start ?? formatDate(),
      done: doneProp?.checkbox ?? false,
      notes: notesProp?.rich_text?.[0]?.plain_text,
      streak: streakProp?.number,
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
