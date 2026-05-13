export interface RateLimiter {
  /** Returns true if action is allowed; false if rate-limited. */
  allow(key: string, action: string): boolean;
  reset(key: string): void;
}

export interface RateLimitOptions {
  /** Time window in ms. */
  windowMs: number;
  /** Max events per window. */
  max: number;
  now?: () => number;
}

export function createRateLimiter(map: Record<string, RateLimitOptions>): RateLimiter {
  const now = () => Date.now();
  const buckets = new Map<string, number[]>();

  return {
    allow(key, action) {
      const cfg = map[action];
      if (!cfg) return true;
      const t = (cfg.now ?? now)();
      const id = `${key}\u0000${action}`;
      const arr = buckets.get(id) ?? [];
      const cutoff = t - cfg.windowMs;
      const fresh = arr.filter((x) => x > cutoff);
      if (fresh.length >= cfg.max) {
        buckets.set(id, fresh);
        return false;
      }
      fresh.push(t);
      buckets.set(id, fresh);
      return true;
    },
    reset(key) {
      for (const k of buckets.keys()) {
        if (k.startsWith(`${key}\u0000`)) buckets.delete(k);
      }
    },
  };
}
