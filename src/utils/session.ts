/**
 * TTL-based in-memory session store.
 * Sessions that haven't been touched within `ttlMs` are treated as expired and cleaned up.
 * This prevents unbounded memory growth and orphaned interactive flows.
 */
export class SessionStore<T> {
  private readonly store = new Map<number, { data: T; expiresAt: number }>();
  private readonly ttlMs: number;

  constructor(ttlMs = 2 * 60 * 1000 /* 2 minutes — reduces stale-session window */) {
    this.ttlMs = ttlMs;
    // Purge expired entries every minute to prevent unbounded memory growth
    setInterval(() => this.purgeExpired(), 60_000).unref();
  }

  private purgeExpired(): void {
    const now = Date.now();
    for (const [userId, entry] of this.store) {
      if (now > entry.expiresAt) this.store.delete(userId);
    }
  }

  set(userId: number, data: T): void {
    this.store.set(userId, { data, expiresAt: Date.now() + this.ttlMs });
  }

  get(userId: number): T | undefined {
    const entry = this.store.get(userId);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(userId);
      return undefined;
    }
    return entry.data;
  }

  has(userId: number): boolean {
    return this.get(userId) !== undefined;
  }

  delete(userId: number): void {
    this.store.delete(userId);
  }
}

/**
 * TTL-based set for tracking users awaiting a single reply (e.g. /capture).
 */
export class SessionSet {
  private readonly store: SessionStore<true>;

  constructor(ttlMs?: number) {
    this.store = new SessionStore<true>(ttlMs);
  }

  add(userId: number): void {
    this.store.set(userId, true);
  }

  has(userId: number): boolean {
    return this.store.has(userId);
  }

  delete(userId: number): void {
    this.store.delete(userId);
  }
}
