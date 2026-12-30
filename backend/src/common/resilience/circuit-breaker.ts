import { Injectable, Logger } from '@nestjs/common';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  name: string;
  failureThreshold?: number;
  resetTimeoutMs?: number;
  callTimeoutMs?: number;
}

export class CircuitOpenError extends Error {
  constructor(name: string) {
    super(`Circuit breaker "${name}" is OPEN`);
    this.name = 'CircuitOpenError';
  }
}

export class CircuitBreaker {
  private readonly logger = new Logger(CircuitBreaker.name);
  private state: CircuitState = 'CLOSED';
  private consecutiveFailures = 0;
  private totalSuccesses = 0;
  private totalFailures = 0;
  private openedAt: number | null = null;
  private lastError: string | null = null;

  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;
  private readonly callTimeoutMs: number;
  readonly name: string;

  constructor(options: CircuitBreakerOptions) {
    this.name = options.name;
    this.failureThreshold = options.failureThreshold ?? 5;
    this.resetTimeoutMs = options.resetTimeoutMs ?? 30000;
    this.callTimeoutMs = options.callTimeoutMs ?? 8000;
  }

  async execute<T>(fn: () => Promise<T>, fallback?: (err: unknown) => T | Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (this.openedAt && Date.now() - this.openedAt >= this.resetTimeoutMs) {
        this.state = 'HALF_OPEN';
        this.logger.log(`Circuit "${this.name}" transitioned OPEN -> HALF_OPEN`);
      } else {
        const err = new CircuitOpenError(this.name);
        if (fallback) return fallback(err);
        throw err;
      }
    }

    try {
      const result = await this.withTimeout(fn(), this.callTimeoutMs);
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure(err);
      if (fallback) return fallback(err);
      throw err;
    }
  }

  getSnapshot() {
    return {
      name: this.name,
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      totalSuccesses: this.totalSuccesses,
      totalFailures: this.totalFailures,
      openedAt: this.openedAt ? new Date(this.openedAt).toISOString() : null,
      lastError: this.lastError,
    };
  }

  private onSuccess(): void {
    this.totalSuccesses += 1;
    this.consecutiveFailures = 0;
    if (this.state === 'HALF_OPEN') {
      this.state = 'CLOSED';
      this.openedAt = null;
      this.logger.log(`Circuit "${this.name}" recovered HALF_OPEN -> CLOSED`);
    }
  }

  private onFailure(err: unknown): void {
    this.totalFailures += 1;
    this.consecutiveFailures += 1;
    this.lastError = err instanceof Error ? err.message : String(err);

    if (this.state === 'HALF_OPEN' || this.consecutiveFailures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openedAt = Date.now();
      this.logger.warn(
        `Circuit "${this.name}" opened after ${this.consecutiveFailures} failures (${this.lastError})`,
      );
    }
  }

  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Circuit "${this.name}" call timed out after ${ms}ms`));
      }, ms);
      promise
        .then((val) => {
          clearTimeout(timer);
          resolve(val);
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  }
}

@Injectable()
export class CircuitBreakerRegistry {
  private readonly breakers = new Map<string, CircuitBreaker>();

  getOrCreate(options: CircuitBreakerOptions): CircuitBreaker {
    let breaker = this.breakers.get(options.name);
    if (!breaker) {
      breaker = new CircuitBreaker(options);
      this.breakers.set(options.name, breaker);
    }
    return breaker;
  }

  getAllSnapshots() {
    return Array.from(this.breakers.values()).map((b) => b.getSnapshot());
  }
}
