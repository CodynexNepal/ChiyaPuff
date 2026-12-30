import { TokenBucketRateLimiter } from '../src/common/resilience/token-bucket';

describe('TokenBucketRateLimiter', () => {
  const policy = {
    name: 'test-bucket',
    capacity: 3,
    refillPerSecond: 1,
  };

  it('allows burst up to capacity and blocks once bucket is empty', async () => {
    const limiter = new TokenBucketRateLimiter();
    const t0 = 1_000_000;

    const r1 = await limiter.consume('ip:1.2.3.4', policy, t0);
    const r2 = await limiter.consume('ip:1.2.3.4', policy, t0);
    const r3 = await limiter.consume('ip:1.2.3.4', policy, t0);
    const r4 = await limiter.consume('ip:1.2.3.4', policy, t0);

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(2);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(1);
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);

    expect(r4.allowed).toBe(false);
    expect(r4.remaining).toBe(0);
    expect(r4.retryAfterSeconds).toBe(1);
  });

  it('refills tokens over elapsed time and isolates different keys', async () => {
    const limiter = new TokenBucketRateLimiter();
    const t0 = 2_000_000;

    await limiter.consume('u:alice', policy, t0);
    await limiter.consume('u:alice', policy, t0);
    await limiter.consume('u:alice', policy, t0);

    const blocked = await limiter.consume('u:alice', policy, t0 + 500);
    expect(blocked.allowed).toBe(false);

    const otherUser = await limiter.consume('u:bob', policy, t0 + 500);
    expect(otherUser.allowed).toBe(true);

    const refilled = await limiter.consume('u:alice', policy, t0 + 1_100);
    expect(refilled.allowed).toBe(true);

    const stats = limiter.getStats();
    expect(stats.algorithm).toBe('token-bucket');
    expect(stats.totalAllowed).toBe(5);
    expect(stats.totalBlocked).toBe(1);
  });
});
