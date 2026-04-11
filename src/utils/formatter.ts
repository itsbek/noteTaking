/**
 * Date and text formatting utilities for the Personal OS system.
 */

/**
 * Formats a Date object as YYYY-MM-DD string (ISO date without time).
 */
export function formatDate(date: Date = new Date()): string {
  return date.toISOString().split('T')[0]!;
}

/**
 * Formats a Date for display: "Thursday, 10 Apr 2025"
 */
export function formatDisplayDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Returns ISO week number for a given date.
 */
export function getWeekNumber(date: Date = new Date()): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/**
 * Returns the start (Monday) and end (Sunday) of the current week as date strings.
 */
export function getCurrentWeekRange(): { start: string; end: string } {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = (day === 0 ? -6 : 1 - day);
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    start: formatDate(monday),
    end: formatDate(sunday),
  };
}

/**
 * Parses a natural language date string into a Date object.
 * Supports: "today", "tomorrow", "25 Apr", "2025-04-25", ISO strings.
 * Returns null if unparseable.
 */
export function parseNaturalDate(input: string): Date | null {
  const trimmed = input.trim().toLowerCase();

  if (trimmed === 'today') return new Date();

  if (trimmed === 'tomorrow') {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  }

  // Try "25 Apr" or "25 April" format
  const dayMonthMatch = trimmed.match(/^(\d{1,2})\s+([a-z]+)$/);
  if (dayMonthMatch) {
    const day = parseInt(dayMonthMatch[1]!, 10);
    const monthStr = dayMonthMatch[2]!;
    const months: Record<string, number> = {
      jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
      apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
      aug: 7, august: 7, sep: 8, september: 8, oct: 9, october: 9,
      nov: 10, november: 10, dec: 11, december: 11,
    };
    const month = months[monthStr];
    if (month !== undefined) {
      const d = new Date();
      d.setMonth(month, day);
      d.setHours(0, 0, 0, 0);
      return d;
    }
  }

  // Try ISO or standard date strings
  const parsed = new Date(input);
  if (!isNaN(parsed.getTime())) {
    // Reject unreasonable dates (> 2 years past or > 5 years future)
    const now = Date.now();
    if (parsed.getTime() < now - 730 * 86_400_000) return null;
    if (parsed.getTime() > now + 1825 * 86_400_000) return null;
    return parsed;
  }

  return null;
}

/**
 * Truncates a string to a maximum length, appending "..." if truncated.
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}

/**
 * Escapes HTML special characters for safe Telegram HTML-mode messages.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Formats a duration in minutes into a human-readable string: "1h 30m" or "45m"
 */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/**
 * Sanitizes user-supplied text before writing to Obsidian files.
 * Strips null bytes, normalizes line endings, enforces a hard length cap.
 */
export function sanitizeInput(text: string, maxLength = 10_000): string {
  return text
    .replace(/\0/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim()
    .slice(0, maxLength);
}

/**
 * Escapes a value for embedding in a YAML frontmatter field.
 */
export function yamlValue(text: string): string {
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Converts a string to a filesystem-safe slug (lowercase, hyphens, max 80 chars).
 */
export function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
