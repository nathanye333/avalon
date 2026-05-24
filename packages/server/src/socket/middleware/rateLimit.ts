/**
 * Per-socket per-event sliding-window rate limiter. Lightweight, in-memory.
 *
 * Use as a guard at the top of each handler:
 *
 *   if (!rateLimiter.allow(socket.id, 'vote:cast')) return ackError(...)
 */
export interface RateLimitConfig {
  /** Max events allowed per window. */
  maxPerWindow: number;
  /** Window length in ms. */
  windowMs: number;
}

const DEFAULT_LIMITS: Record<string, RateLimitConfig> = {
  'room:create': { maxPerWindow: 3, windowMs: 10_000 },
  'room:join': { maxPerWindow: 5, windowMs: 10_000 },
  'room:configure': { maxPerWindow: 20, windowMs: 5_000 },
  'room:start_game': { maxPerWindow: 5, windowMs: 5_000 },
  'room:replay': { maxPerWindow: 5, windowMs: 10_000 },
  'proposal:submit_team': { maxPerWindow: 10, windowMs: 5_000 },
  'vote:cast': { maxPerWindow: 5, windowMs: 5_000 },
  'mission:submit_action': { maxPerWindow: 5, windowMs: 5_000 },
  'assassin:guess_merlin': { maxPerWindow: 3, windowMs: 5_000 },
  'connection:resync': { maxPerWindow: 5, windowMs: 5_000 },
  'room:leave': { maxPerWindow: 5, windowMs: 5_000 },
};

const DEFAULT: RateLimitConfig = { maxPerWindow: 30, windowMs: 5_000 };

interface Bucket {
  events: number[];
}

export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(private readonly limits: Record<string, RateLimitConfig> = DEFAULT_LIMITS) {}

  /** Returns true if the call is allowed; false if rate-limited. */
  allow(key: string, event: string): boolean {
    const limit = this.limits[event] ?? DEFAULT;
    const bucketKey = `${key}::${event}`;
    let bucket = this.buckets.get(bucketKey);
    if (!bucket) {
      bucket = { events: [] };
      this.buckets.set(bucketKey, bucket);
    }
    const now = Date.now();
    const cutoff = now - limit.windowMs;
    bucket.events = bucket.events.filter((t) => t > cutoff);
    if (bucket.events.length >= limit.maxPerWindow) return false;
    bucket.events.push(now);
    return true;
  }

  forget(key: string): void {
    for (const k of this.buckets.keys()) {
      if (k.startsWith(`${key}::`)) this.buckets.delete(k);
    }
  }
}
