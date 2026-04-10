import { Client } from '@notionhq/client';
import { env } from '../utils/env';
import { logger } from '../utils/logger';

/** Simple in-memory rate limiter for Notion API calls */
class RateLimiter {
  private calls: number[] = [];
  private readonly maxCalls: number;
  private readonly windowMs: number;

  constructor(maxCalls: number, windowMs: number) {
    this.maxCalls = maxCalls;
    this.windowMs = windowMs;
  }

  /**
   * Checks if a call is allowed; trims old entries and throws if limit exceeded.
   */
  check(): void {
    const now = Date.now();
    this.calls = this.calls.filter((t) => now - t < this.windowMs);
    if (this.calls.length >= this.maxCalls) {
      throw new Error(
        `Notion API rate limit exceeded (${this.maxCalls} calls per ${this.windowMs / 1000}s). Try again shortly.`
      );
    }
    this.calls.push(now);
  }
}

/** Rate limiter: max 30 calls per 60 seconds */
export const notionRateLimiter = new RateLimiter(30, 60_000);

/**
 * Singleton Notion SDK client.
 * All modules must use this instance to share the rate limiter context.
 */
export const notionClient = new Client({
  auth: env.NOTION_API_KEY,
});

logger.info('Notion client initialised');
