import { notionClient, notionRateLimiter } from '../client';
import { DB_IDS } from '../databases';
import { logger } from '../../utils/logger';

export type TaskStatus = 'Not started' | 'In progress' | 'Done' | 'Blocked';
export type TaskPriority = 'P1-Critical' | 'P2-High' | 'P3-Medium' | 'P4-Low';
export type TaskArea = 'Work' | 'Study' | 'Personal' | 'Health' | 'Finance';

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  area?: TaskArea;
  dueDate?: string;
  projectId?: string;
  createdTime: string;
}

export interface CreateTaskInput {
  title: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  area?: TaskArea;
  dueDate?: string;
  projectId?: string;
}

/**
 * Creates a new task in the Notion Tasks database.
 */
export async function createTask(input: CreateTaskInput): Promise<Task> {
  try {
    notionRateLimiter.check();

    const properties: Record<string, unknown> = {
      Task: {
        title: [{ text: { content: input.title } }],
      },
      Status: {
        select: { name: input.status ?? 'Not started' },
      },
      Priority: {
        select: { name: input.priority ?? 'P3-Medium' },
      },
    };

    if (input.area) {
      properties['Area'] = { select: { name: input.area } };
    }

    if (input.dueDate) {
      properties['Due date'] = { date: { start: input.dueDate } };
    }

    if (input.projectId) {
      properties['Project'] = {
        relation: [{ id: input.projectId }],
      };
    }

    const response = await notionClient.pages.create({
      parent: { database_id: DB_IDS.TASKS },
      properties: properties as Parameters<typeof notionClient.pages.create>[0]['properties'],
    });

    logger.info(`Task created: "${input.title}" (priority: ${input.priority})`);

    return {
      id: response.id,
      title: input.title,
      status: input.status ?? 'Not started',
      priority: input.priority ?? 'P3-Medium',
      area: input.area,
      dueDate: input.dueDate,
      projectId: input.projectId,
      createdTime: (response as unknown as { created_time: string }).created_time ?? new Date().toISOString(),
    };
  } catch (error) {
    logger.error('Failed to create task', { error, input });
    throw error;
  }
}

/**
 * Queries the Notion Tasks database for open tasks, optionally filtered by status.
 */
export async function getOpenTasks(): Promise<Task[]> {
  try {
    notionRateLimiter.check();

    const response = await notionClient.databases.query({
      database_id: DB_IDS.TASKS,
      filter: {
        or: [
          { property: 'Status', select: { equals: 'Not started' } },
          { property: 'Status', select: { equals: 'In progress' } },
          { property: 'Status', select: { equals: 'Blocked' } },
        ],
      },
      sorts: [
        { property: 'Priority', direction: 'ascending' },
        { property: 'Due date', direction: 'ascending' },
      ],
    });

    return response.results.map(extractTask).filter((t): t is Task => t !== null);
  } catch (error) {
    logger.error('Failed to fetch open tasks', { error });
    throw error;
  }
}

/**
 * Queries tasks due today or overdue (past due date and not Done).
 */
export async function getOverdueTasks(): Promise<Task[]> {
  try {
    notionRateLimiter.check();

    const today = new Date().toISOString().split('T')[0]!;

    const response = await notionClient.databases.query({
      database_id: DB_IDS.TASKS,
      filter: {
        and: [
          {
            or: [
              { property: 'Status', select: { equals: 'Not started' } },
              { property: 'Status', select: { equals: 'In progress' } },
            ],
          },
          {
            property: 'Due date',
            date: { on_or_before: today },
          },
        ],
      },
    });

    return response.results.map(extractTask).filter((t): t is Task => t !== null);
  } catch (error) {
    logger.error('Failed to fetch overdue tasks', { error });
    throw error;
  }
}

/**
 * Fetches tasks completed during the current week.
 */
export async function getCompletedTasksThisWeek(): Promise<Task[]> {
  try {
    notionRateLimiter.check();

    const weekStart = getWeekStart();

    const response = await notionClient.databases.query({
      database_id: DB_IDS.TASKS,
      filter: {
        and: [
          { property: 'Status', select: { equals: 'Done' } },
          { property: 'Due date', date: { on_or_after: weekStart } },
        ],
      },
    });

    return response.results.map(extractTask).filter((t): t is Task => t !== null);
  } catch (error) {
    logger.error('Failed to fetch completed tasks', { error });
    throw error;
  }
}

/**
 * Counts open tasks grouped by priority.
 */
export async function countTasksByPriority(): Promise<Record<TaskPriority, number>> {
  const tasks = await getOpenTasks();
  const counts: Record<TaskPriority, number> = {
    'P1-Critical': 0,
    'P2-High': 0,
    'P3-Medium': 0,
    'P4-Low': 0,
  };
  for (const task of tasks) {
    counts[task.priority]++;
  }
  return counts;
}

/** Helper: extracts a Task from a Notion page result */
function extractTask(page: Record<string, unknown>): Task | null {
  try {
    const p = (page as { id: string; created_time: string; properties: Record<string, unknown> });
    const props = p.properties;

    const titleProp = props['Task'] as { title: Array<{ plain_text: string }> } | undefined;
    const title = titleProp?.title?.[0]?.plain_text ?? '';
    if (!title) return null;

    const statusProp = props['Status'] as { select: { name: TaskStatus } } | undefined;
    const priorityProp = props['Priority'] as { select: { name: TaskPriority } } | undefined;
    const areaProp = props['Area'] as { select: { name: TaskArea } } | undefined;
    const dueProp = props['Due date'] as { date: { start: string } } | undefined;

    return {
      id: p.id,
      title,
      status: statusProp?.select?.name ?? 'Not started',
      priority: priorityProp?.select?.name ?? 'P3-Medium',
      area: areaProp?.select?.name,
      dueDate: dueProp?.date?.start,
      createdTime: p.created_time,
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
