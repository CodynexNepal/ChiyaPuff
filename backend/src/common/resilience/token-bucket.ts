import { Injectable, Logger, Optional } from '@nestjs/common';
import { RedisService } from '../services/redis.service';

export type RateLimitKeyStrategy = 'ip' | 'user' | 'ip+user';

export interface TokenBucketPolicy {
  name: string;
  /** Maximum burst capacity of tokens in the bucket. */
  capacity: number;
  /** Continuous refill rate in tokens per second. */
  refillPerSecond: number;
  /** Tokens consumed per request (default 1). */
  cost?: number;
  /** How the caller identity key is derived (default 'ip+user'). */
  keyBy?: RateLimitKeyStrategy;
}

export interface TokenBucketResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAfterSeconds: number;
  retryAfterSeconds: number;
}

interface MemoryBucketState {
  tokens: number;
  lastRefillMs: number;
}

/**
 * Atomic Redis Lua Token Bucket:
 * KEYS[1] = bucket hash key
 * ARGV[1] = capacity
 * ARGV[2] = refillPerSecond
 * ARGV[3] = cost
 * ARGV[4] = nowMs
 * ARGV[5] = ttlSeconds
 * Returns: { allowed (0|1), remaining (floored), resetAfterMs, retryAfterMs }
 */
const TOKEN_BUCKET_LUA = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refillPerSec = tonumber(ARGV[2])
local cost = tonumber(ARGV[3])
local nowMs = tonumber(ARGV[4])
local ttlSec = tonumber(ARGV[5])

local data = redis.call('HMGET', key, 'tokens', 'lastRefillMs')
local tokens = tonumber(data[1])
local lastRefillMs = tonumber(data[2])

if tokens == nil or lastRefillMs == nil then
  tokens = capacity
  lastRefillMs = nowMs
else
  local elapsedMs = math.max(0, nowMs - lastRefillMs)
  local refilled = (elapsedMs / 1000.0) * refillPerSec
  tokens = math.min(capacity, tokens + refilled)
  lastRefillMs = nowMs
end

local allowed = 0
local retryAfterMs = 0
if tokens >= cost then
  tokens = tokens - cost
  allowed = 1
else
  local deficit = cost - tokens
  retryAfterMs = math.ceil((deficit / refillPerSec) * 1000.0)
end

local resetAfterMs = math.ceil(((capacity - tokens) / refillPerSec) * 1000.0)
redis.call('HMSET', key, 'tokens', tostring(tokens), 'lastRefillMs', tostring(lastRefillMs))
redis.call('EXPIRE', key, ttlSec)

return { allowed, math.floor(tokens), resetAfterMs, retryAfterMs }
`;

@Injectable()
export class TokenBucketRateLimiter {
  private readonly logger = new Logger(TokenBucketRateLimiter.name);
  private readonly buckets = new Map<string, MemoryBucketState>();
  private readonly policyStats = new Map<
    string,
    { allowed: number; blocked: number; capacity: number; refillPerSecond: number }
  >();
  private totalAllowed = 0;
  private totalBlocked = 0;
  private opsSincePrune = 0;

  constructor(@Optional() private readonly redis?: RedisService) {}

  async consume(
    identityKey: string,
    policy: TokenBucketPolicy,
    nowMs = Date.now(),
  ): Promise<TokenBucketResult> {
    const cost = Math.max(1, policy.cost ?? 1);
    const capacity = Math.max(1, policy.capacity);
    const refillPerSecond = Math.max(0.001, policy.refillPerSecond);
    const bucketKey = `rl:${policy.name}:${identityKey}`;

    let result: TokenBucketResult;
    const redisClient = this.redis?.getClient();

    if (redisClient) {
      try {
        const ttlSec = Math.max(60, Math.ceil((capacity / refillPerSecond) * 2));
        const raw = (await redisClient.eval(
          TOKEN_BUCKET_LUA,
          1,
          bucketKey,
          capacity,
          refillPerSecond,
          cost,
          nowMs,
          ttlSec,
        )) as [number, number, number, number];

        result = {
          allowed: Number(raw[0]) === 1,
          limit: capacity,
          remaining: Math.max(0, Number(raw[1])),
          resetAfterSeconds: Math.max(1, Math.ceil(Number(raw[2]) / 1000)),
          retryAfterSeconds:
            Number(raw[3]) > 0 ? Math.max(1, Math.ceil(Number(raw[3]) / 1000)) : 0,
        };
      } catch (err) {
        this.logger.warn(
          `Redis token bucket fallback to memory (${(err as Error).message})`,
        );
        result = this.consumeMemory(
          bucketKey,
          capacity,
          refillPerSecond,
          cost,
          nowMs,
        );
      }
    } else {
      result = this.consumeMemory(
        bucketKey,
        capacity,
        refillPerSecond,
        cost,
        nowMs,
      );
    }

    this.recordStats(policy, result.allowed);
    return result;
  }

  private consumeMemory(
    bucketKey: string,
    capacity: number,
    refillPerSecond: number,
    cost: number,
    nowMs: number,
  ): TokenBucketResult {
    this.opsSincePrune += 1;
    if (this.opsSincePrune >= 500) {
      this.pruneStaleBuckets(nowMs);
    }

    const existing = this.buckets.get(bucketKey);
    let tokens = capacity;
    if (existing) {
      const elapsedSec = Math.max(0, nowMs - existing.lastRefillMs) / 1000;
      tokens = Math.min(capacity, existing.tokens + elapsedSec * refillPerSecond);
    }

    let allowed = false;
    let retryAfterSeconds = 0;

    if (tokens >= cost) {
      tokens -= cost;
      allowed = true;
    } else {
      const deficit = cost - tokens;
      retryAfterSeconds = Math.max(1, Math.ceil(deficit / refillPerSecond));
    }

    this.buckets.set(bucketKey, { tokens, lastRefillMs: nowMs });
    const resetAfterSeconds = Math.max(
      1,
      Math.ceil((capacity - tokens) / refillPerSecond),
    );

    return {
      allowed,
      limit: capacity,
      remaining: Math.max(0, Math.floor(tokens)),
      resetAfterSeconds,
      retryAfterSeconds,
    };
  }

  private pruneStaleBuckets(nowMs: number): void {
    this.opsSincePrune = 0;
    const staleCutoffMs = 15 * 60 * 1000;
    for (const [key, state] of this.buckets.entries()) {
      if (nowMs - state.lastRefillMs > staleCutoffMs) {
        this.buckets.delete(key);
      }
    }
  }

  private recordStats(policy: TokenBucketPolicy, allowed: boolean): void {
    if (allowed) {
      this.totalAllowed += 1;
    } else {
      this.totalBlocked += 1;
    }

    const entry = this.policyStats.get(policy.name) ?? {
      allowed: 0,
      blocked: 0,
      capacity: policy.capacity,
      refillPerSecond: policy.refillPerSecond,
    };
    if (allowed) {
      entry.allowed += 1;
    } else {
      entry.blocked += 1;
    }
    this.policyStats.set(policy.name, entry);
  }

  getStats() {
    const policies: Record<
      string,
      { allowed: number; blocked: number; capacity: number; refillPerSecond: number }
    > = {};
    for (const [name, stat] of this.policyStats.entries()) {
      policies[name] = { ...stat };
    }
    return {
      algorithm: 'token-bucket',
      backend: this.redis?.getClient() ? 'redis' : 'memory',
      totalAllowed: this.totalAllowed,
      totalBlocked: this.totalBlocked,
      activeMemoryBuckets: this.buckets.size,
      policies,
    };
  }
}
