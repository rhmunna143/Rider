import Redis from 'ioredis';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

const globalForRedis = globalThis as unknown as {
  rideRedis: Redis | null | undefined;
  rideMemoryBuckets: Map<string, number[]> | undefined;
};

function getRedisClient(): Redis | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (globalForRedis.rideRedis !== undefined) {
    return globalForRedis.rideRedis;
  }
  try {
    const client = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
    });
    client.on('error', () => {
      // Errors are handled gracefully at check time via fallback.
    });
    globalForRedis.rideRedis = client;
    return client;
  } catch {
    globalForRedis.rideRedis = null;
    return null;
  }
}

function getMemoryBuckets(): Map<string, number[]> {
  if (!globalForRedis.rideMemoryBuckets) {
    globalForRedis.rideMemoryBuckets = new Map();
  }
  return globalForRedis.rideMemoryBuckets;
}

function checkInMemory(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const buckets = getMemoryBuckets();
  const timestamps = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    buckets.set(key, timestamps);
    return {
      allowed: false,
      remaining: 0,
      resetAt: oldest + windowMs,
    };
  }

  timestamps.push(now);
  buckets.set(key, timestamps);

  // Opportunistic cleanup to keep memory bounded in long-lived dev servers.
  if (buckets.size > 5000) {
    for (const [k, list] of buckets.entries()) {
      const fresh = list.filter((ts) => ts > cutoff);
      if (fresh.length === 0) buckets.delete(k);
      else buckets.set(k, fresh);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    resetAt: now + windowMs,
  };
}

/**
 * Sliding-window rate limiter using Redis sorted sets when REDIS_URL is set,
 * falling back to an in-memory sliding window for local dev/single-node runs.
 */
export async function checkRateLimit(
  namespace: string,
  identifier: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const key = `ride:rl:${namespace}:${identifier}`;
  const redis = getRedisClient();

  if (!redis) {
    return checkInMemory(key, limit, windowMs);
  }

  try {
    const now = Date.now();
    const cutoff = now - windowMs;
    const member = `${now}-${Math.random().toString(36).slice(2, 10)}`;

    const pipeline = redis.multi();
    pipeline.zremrangebyscore(key, 0, cutoff);
    pipeline.zcard(key);
    pipeline.zadd(key, now, member);
    pipeline.pexpire(key, windowMs);

    const results = await pipeline.exec();
    const countBefore = Number(results?.[1]?.[1] ?? 0);

    if (countBefore >= limit) {
      await redis.zrem(key, member);
      return {
        allowed: false,
        remaining: 0,
        resetAt: now + windowMs,
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - countBefore - 1),
      resetAt: now + windowMs,
    };
  } catch {
    return checkInMemory(key, limit, windowMs);
  }
}
