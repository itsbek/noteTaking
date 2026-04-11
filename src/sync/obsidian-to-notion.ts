import { z } from 'zod';
import { obsidianClient } from '../obsidian/client';
import { addToInbox } from '../notion/modules/inbox';
import { createTask } from '../notion/modules/tasks';
import { createGoal } from '../notion/modules/goals';
import { logSportSession } from '../notion/modules/sport';
import { logHabit } from '../notion/modules/habits';
import { logger } from '../utils/logger';
import { yamlValue } from '../utils/formatter';

// ── Zod schemas for vault file metadata ─────────────────────────────────────
// Validates data read from Obsidian files before it reaches the Notion API.

const inboxMetaSchema = z.object({
  source: z.enum(['Telegram', 'Web', 'Email', 'Manual']).default('Manual'),
});

const taskMetaSchema = z.object({
  title: z.string().min(1).max(500),
  priority: z.enum(['P1-Critical', 'P2-High', 'P3-Medium', 'P4-Low']).default('P3-Medium'),
  area: z.enum(['Work', 'Study', 'Personal', 'Health', 'Finance']).optional(),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const goalMetaSchema = z.object({
  title: z.string().min(1).max(500),
  area: z.enum(['Career', 'Health', 'Finance', 'Relationships', 'Learning', 'Creativity']),
  timeframe: z.enum(['Weekly', 'Monthly', 'Quarterly', 'Annual', '5-year']),
});

const sportMetaSchema = z.object({
  activity: z.string().min(1).max(200),
  type: z.enum(['Run', 'Gym', 'Cycling', 'Swimming', 'Football', 'Other']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  duration_min: z.coerce.number().int().min(1).max(1440),
  distance_km: z.coerce.number().min(0).max(500).optional(),
});

/**
 * Obsidian → Notion sync
 *
 * Scans four vault folders for .md files that don't yet have a `notion_id`
 * (or `notion_synced`) in their YAML frontmatter. For each unsynced file, creates
 * the matching Notion entry and writes `notion_id` back into the frontmatter so
 * subsequent runs skip it.
 *
 * Files written by the Telegram bot already contain `notion_id` in their frontmatter
 * (set at write time), so they are skipped immediately.
 *
 * Files written directly in the Obsidian app on any device — Mac, iPhone, iPad —
 * are picked up within 15 minutes of iCloud syncing them to the Mac vault.
 *
 * If the Obsidian REST API is unreachable (Mac offline / away from home without
 * Tailscale) the function returns silently and retries on the next scheduled tick.
 */

// ── YAML frontmatter helpers ────────────────────────────────────────────────

interface ParsedFile {
  meta: Record<string, string>;
  body: string;
}

function parseFrontmatter(content: string): ParsedFile {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)/);
  if (!match) return { meta: {}, body: content.trim() };

  const meta: Record<string, string> = {};
  for (const line of (match[1] ?? '').split(/\r?\n/)) {
    const colon = line.indexOf(': ');
    if (colon === -1) continue;
    const k = line.slice(0, colon).trim();
    const v = line.slice(colon + 2).trim().replace(/^["']|["']$/g, '');
    if (k) meta[k] = v;
  }

  return { meta, body: (match[2] ?? '').trim() };
}

/** Inserts notion_id as the first key inside the existing --- block. */
function injectNotionId(content: string, notionId: string): string {
  const safeId = yamlValue(notionId); // properly escaped + quoted
  if (content.startsWith('---')) {
    return content.replace(/^(---\r?\n)/, `$1notion_id: ${safeId}\n`);
  }
  return `---\nnotion_id: ${safeId}\n---\n\n${content}`;
}

// ── Per-folder sync handlers ─────────────────────────────────────────────────

async function syncInbox(filePath: string, { meta, body }: ParsedFile): Promise<string | null> {
  if (!body) return null;
  const parsed = inboxMetaSchema.safeParse(meta);
  const source = parsed.success ? parsed.data.source : 'Manual';
  const entry = await addToInbox(body.slice(0, 2000), source); // hard cap on body length
  return entry.id;
}

async function syncTask(filePath: string, { meta }: ParsedFile): Promise<string | null> {
  const parsed = taskMetaSchema.safeParse(meta);
  if (!parsed.success) {
    logger.warn(`[Sync] Skipping ${filePath} — invalid task metadata: ${parsed.error.message}`);
    return null;
  }
  const { title, priority, area, due } = parsed.data;
  const task = await createTask({ title, priority, area, dueDate: due });
  return task.id;
}

async function syncGoal(filePath: string, { meta }: ParsedFile): Promise<string | null> {
  const parsed = goalMetaSchema.safeParse(meta);
  if (!parsed.success) {
    logger.warn(`[Sync] Skipping ${filePath} — invalid goal metadata: ${parsed.error.message}`);
    return null;
  }
  const goal = await createGoal(parsed.data);
  return goal.id;
}

async function syncSport(filePath: string, { meta }: ParsedFile): Promise<string | null> {
  const parsed = sportMetaSchema.safeParse(meta);
  if (!parsed.success) {
    logger.warn(`[Sync] Skipping ${filePath} — invalid sport metadata: ${parsed.error.message}`);
    return null;
  }
  const { activity, type, date, duration_min, distance_km } = parsed.data;
  const session = await logSportSession({
    activity,
    type,
    durationMin: duration_min,
    distanceKm: distance_km,
    date,
  });
  return session.id;
}

/**
 * Habits files are one-per-day and contain multiple checklist entries.
 * We only sync past-day files (today's is handled in real-time by the bot).
 * Returns 'batch' as a sentinel — all entries are synced; we mark the whole
 * file as done via notion_synced rather than a single notion_id.
 */
async function syncHabits(filePath: string, content: string, { meta }: ParsedFile): Promise<string | null> {
  // Extract date from frontmatter or filename (Habits/YYYY-MM-DD.md)
  const fileDate =
    meta['date'] ??
    (filePath.match(/Habits\/(\d{4}-\d{2}-\d{2})\.md$/) ?? [])[1] ??
    '';

  const today = new Date().toISOString().split('T')[0]!;
  if (!fileDate || fileDate >= today) return null; // only sync completed past days

  const lines = content.split(/\r?\n/);
  let synced = 0;
  for (const line of lines) {
    const match = line.match(/^- \[x\] (.+?) ·/);
    if (!match?.[1]) continue;
    await logHabit(match[1], true, undefined, fileDate);
    synced++;
  }

  return synced > 0 ? 'batch' : null;
}

// ── Folder-level file scanner ────────────────────────────────────────────────

type FolderName = 'Inbox' | 'Tasks' | 'Goals' | 'Sport' | 'Habits';

const FOLDERS: FolderName[] = ['Inbox', 'Tasks', 'Goals', 'Sport', 'Habits'];

async function processFolder(folder: FolderName): Promise<{ synced: number; skipped: number }> {
  let files: string[];
  try {
    files = await obsidianClient.listFiles(folder);
  } catch {
    // REST API unreachable (Mac offline) — abort entire sync run
    throw new Error('OBSIDIAN_OFFLINE');
  }

  let synced = 0;
  let skipped = 0;

  for (const filePath of files.filter((f) => f.endsWith('.md'))) {
    try {
      const content = await obsidianClient.readFile(filePath);
      if (!content) { skipped++; continue; }

      const parsed = parseFrontmatter(content);

      // Skip if already linked to Notion
      if (parsed.meta['notion_id'] || parsed.meta['notion_synced']) {
        skipped++;
        continue;
      }

      let notionId: string | null = null;

      switch (folder) {
        case 'Inbox':  notionId = await syncInbox(filePath, parsed); break;
        case 'Tasks':  notionId = await syncTask(filePath, parsed); break;
        case 'Goals':  notionId = await syncGoal(filePath, parsed); break;
        case 'Sport':  notionId = await syncSport(filePath, parsed); break;
        case 'Habits': notionId = await syncHabits(filePath, content, parsed); break;
      }

      if (!notionId) { skipped++; continue; }

      // Write back notion_id (or notion_synced for batch habits) into frontmatter
      const updated = notionId === 'batch'
        ? content.replace(/^(---\r?\n)/, `$1notion_synced: "true"\n`)
        : injectNotionId(content, notionId);

      await obsidianClient.writeFile(filePath, updated);
      synced++;
    } catch (err) {
      // Log and continue — one bad file shouldn't stop the rest
      logger.warn(`[Sync] Failed to sync ${filePath} to Notion`, { err });
      skipped++;
    }
  }

  return { synced, skipped };
}

// ── Public entry point ───────────────────────────────────────────────────────

export async function syncObsidianToNotion(): Promise<void> {
  let totalSynced = 0;

  for (const folder of FOLDERS) {
    try {
      const { synced } = await processFolder(folder);
      totalSynced += synced;
    } catch (err) {
      if ((err as Error).message === 'OBSIDIAN_OFFLINE') {
        logger.debug('[Sync] Obsidian REST API unreachable — skipping Obsidian→Notion sync');
        return; // Try again next tick
      }
      logger.error(`[Sync] Unexpected error in folder ${folder}`, { err });
    }
  }

  if (totalSynced > 0) {
    logger.info(`[Sync] Obsidian→Notion: synced ${totalSynced} new entries`);
  }
}
