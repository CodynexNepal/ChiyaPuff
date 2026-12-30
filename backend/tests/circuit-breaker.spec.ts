import { CircuitBreaker, CircuitOpenError } from '../src/common/resilience/circuit-breaker';

describe('CircuitBreaker', () => {
  it('opens after reaching failureThreshold and executes fallback while OPEN', async () => {
    const breaker = new CircuitBreaker({
      name: 'test-service',
      failureThreshold: 2,
      resetTimeoutMs: 5000,
      callTimeoutMs: 1000,
    });

    await expect(
      breaker.execute(async () => {
        throw new Error('upstream down');
      }),
    ).rejects.toThrow('upstream down');

    await expect(
      breaker.execute(async () => {
        throw new Error('upstream down');
      }),
    ).rejects.toThrow('upstream down');

    expect(breaker.getSnapshot().state).toBe('OPEN');

    const fallbackValue = await breaker.execute(
      async () => 'should-not-run',
      (err) => {
        expect(err).toBeInstanceOf(CircuitOpenError);
        return 'fallback-ok';
      },
    );
    expect(fallbackValue).toBe('fallback-ok');
  });

  it('transitions OPEN -> HALF_OPEN -> CLOSED after resetTimeoutMs', async () => {
    const breaker = new CircuitBreaker({
      name: 'recovery-service',
      failureThreshold: 1,
      resetTimeoutMs: 20,
      callTimeoutMs: 1000,
    });

    await expect(
      breaker.execute(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(breaker.getSnapshot().state).toBe('OPEN');

    await new Promise((r) => setTimeout(r, 30));

    const res = await breaker.execute(async () => 'recovered');
    expect(res).toBe('recovered');
    expect(breaker.getSnapshot().state).toBe('CLOSED');
  });
});
