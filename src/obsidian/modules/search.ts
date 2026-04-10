import { obsidianClient } from '../client';
import { logger } from '../../utils/logger';

export interface ObsidianSearchResult {
  path: string;
  excerpt: string;
  source: 'Obsidian';
}

/**
 * Performs a full-text search across the Obsidian vault.
 * Returns up to maxResults matching notes with excerpts.
 */
export async function searchVault(
  query: string,
  maxResults = 5
): Promise<ObsidianSearchResult[]> {
  try {
    const results = await obsidianClient.search(query, maxResults);
    return results.map((r) => ({
      path: r.path,
      excerpt: r.excerpt,
      source: 'Obsidian' as const,
    }));
  } catch (error) {
    logger.error('Vault search failed', { error, query });
    return [];
  }
}
