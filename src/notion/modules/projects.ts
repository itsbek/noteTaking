import { notionClient, notionRateLimiter } from '../client';
import { DB_IDS } from '../databases';
import { logger } from '../../utils/logger';

export type ProjectStatus = 'Active' | 'On hold' | 'Completed' | 'Archived';
export type ProjectArea = 'Work' | 'Personal' | 'Study' | 'Health';

export interface Project {
  id: string;
  name: string;
  status: ProjectStatus;
  area?: ProjectArea;
  description?: string;
}

/**
 * Fetches all active projects from the Notion Projects database.
 */
export async function getActiveProjects(): Promise<Project[]> {
  try {
    notionRateLimiter.check();

    const response = await notionClient.databases.query({
      database_id: DB_IDS.PROJECTS,
      filter: {
        property: 'Status',
        select: { equals: 'Active' },
      },
      sorts: [{ property: 'Name', direction: 'ascending' }],
    });

    return response.results.map(extractProject).filter((p): p is Project => p !== null);
  } catch (error) {
    logger.error('Failed to fetch active projects', { error });
    throw error;
  }
}

/**
 * Searches projects by name (partial match).
 */
export async function searchProjects(query: string): Promise<Project[]> {
  try {
    notionRateLimiter.check();

    const response = await notionClient.databases.query({
      database_id: DB_IDS.PROJECTS,
      filter: {
        property: 'Name',
        title: { contains: query },
      },
    });

    return response.results.map(extractProject).filter((p): p is Project => p !== null);
  } catch (error) {
    logger.error('Failed to search projects', { error, query });
    throw error;
  }
}

/** Helper: extracts a Project from a Notion page result */
function extractProject(page: unknown): Project | null {
  try {
    const p = page as { id: string; properties: Record<string, unknown> };
    const props = p.properties;

    const nameProp = props['Name'] as { title: Array<{ plain_text: string }> } | undefined;
    const name = nameProp?.title?.[0]?.plain_text ?? '';
    if (!name) return null;

    const statusProp = props['Status'] as { select: { name: ProjectStatus } } | undefined;
    const areaProp = props['Area'] as { select: { name: ProjectArea } } | undefined;
    const descProp = props['Description'] as { rich_text: Array<{ plain_text: string }> } | undefined;

    return {
      id: p.id,
      name,
      status: statusProp?.select?.name ?? 'Active',
      area: areaProp?.select?.name,
      description: descProp?.rich_text?.[0]?.plain_text,
    };
  } catch {
    return null;
  }
}
