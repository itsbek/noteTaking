import fs from 'fs/promises';
import path from 'path';
import { env } from '../utils/env';
import { logger } from '../utils/logger';

/**
 * File system client for the Obsidian vault.
 * All paths are resolved relative to OBSIDIAN_VAULT_PATH.
 */
export class ObsidianClient {
  private readonly vaultPath: string;

  constructor(vaultPath: string = env.OBSIDIAN_VAULT_PATH) {
    this.vaultPath = vaultPath;
  }

  /**
   * Resolves an absolute path within the vault, preventing path traversal.
   */
  resolvePath(...segments: string[]): string {
    const resolved = path.resolve(this.vaultPath, ...segments);
    if (!resolved.startsWith(this.vaultPath)) {
      throw new Error(`Path traversal attempt detected: ${resolved}`);
    }
    return resolved;
  }

  /**
   * Ensures a directory exists, creating it recursively if needed.
   */
  async ensureDir(dirPath: string): Promise<void> {
    await fs.mkdir(dirPath, { recursive: true });
  }

  /**
   * Reads a file from the vault. Returns null if file does not exist.
   */
  async readFile(relativePath: string): Promise<string | null> {
    try {
      const fullPath = this.resolvePath(relativePath);
      return await fs.readFile(fullPath, 'utf-8');
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  /**
   * Writes content to a file in the vault, creating directories as needed.
   */
  async writeFile(relativePath: string, content: string): Promise<string> {
    const fullPath = this.resolvePath(relativePath);
    await this.ensureDir(path.dirname(fullPath));
    await fs.writeFile(fullPath, content, 'utf-8');
    logger.debug(`Obsidian file written: ${relativePath}`);
    return fullPath;
  }

  /**
   * Appends content to an existing file.
   */
  async appendToFile(relativePath: string, content: string): Promise<void> {
    const fullPath = this.resolvePath(relativePath);
    await fs.appendFile(fullPath, content, 'utf-8');
    logger.debug(`Obsidian file appended: ${relativePath}`);
  }

  /**
   * Checks whether a file exists in the vault.
   */
  async fileExists(relativePath: string): Promise<boolean> {
    try {
      await fs.access(this.resolvePath(relativePath));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Lists all files recursively in a vault subdirectory.
   */
  async listFiles(relativeDir: string = ''): Promise<string[]> {
    const fullDir = this.resolvePath(relativeDir);
    const results: string[] = [];

    async function walk(dir: string): Promise<void> {
      let entries: import('fs').Dirent[];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true, encoding: 'utf-8' }) as import('fs').Dirent[];
      } catch {
        return;
      }
      for (const entry of entries) {
        const fullPath = path.join(dir, String(entry.name));
        if (entry.isDirectory()) {
          await walk(fullPath);
        } else {
          results.push(fullPath);
        }
      }
    }

    await walk(fullDir);
    return results;
  }

  /**
   * Performs a simple full-text search across all .md files in the vault.
   * Returns an array of { path, excerpt } objects for the top matches.
   */
  async search(query: string, maxResults = 5): Promise<Array<{ path: string; excerpt: string }>> {
    const files = await this.listFiles();
    const mdFiles = files.filter((f) => f.endsWith('.md'));
    const results: Array<{ path: string; excerpt: string; score: number }> = [];
    const queryLower = query.toLowerCase();

    for (const file of mdFiles) {
      try {
        const content = await fs.readFile(file, 'utf-8');
        const contentLower = content.toLowerCase();
        const idx = contentLower.indexOf(queryLower);
        if (idx === -1) continue;

        const start = Math.max(0, idx - 60);
        const end = Math.min(content.length, idx + query.length + 60);
        const excerpt = (start > 0 ? '...' : '') + content.slice(start, end).trim() + (end < content.length ? '...' : '');
        const score = (content.match(new RegExp(query, 'gi')) ?? []).length;

        results.push({
          path: path.relative(this.vaultPath, file),
          excerpt,
          score,
        });
      } catch {
        // Skip unreadable files
      }
    }

    return results
      .sort((a, b) => b.score - a.score)
      .slice(0, maxResults)
      .map(({ path: p, excerpt }) => ({ path: p, excerpt }));
  }
}

/** Singleton Obsidian client instance */
export const obsidianClient = new ObsidianClient();
