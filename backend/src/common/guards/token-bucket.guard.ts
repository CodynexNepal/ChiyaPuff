import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import {
  RATE_LIMIT_POLICY_KEY,
  SKIP_RATE_LIMIT_KEY,
} from '../decorators/rate-limit.decorator';
import {
  RateLimitKeyStrategy,
  TokenBucketPolicy,
  TokenBucketRateLimiter,
} from '../resilience/token-bucket';

const DEFAULT_POLICY: TokenBucketPolicy = {
  name: 'global',
  capacity: 60,
  refillPerSecond: 2,
  cost: 1,
  keyBy: 'ip+user',
};

@Injectable()
export class TokenBucketGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: TokenBucketRateLimiter,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }

    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return true;
    }

    const policy =
      this.reflector.getAllAndOverride<TokenBucketPolicy>(
        RATE_LIMIT_POLICY_KEY,
        [context.getHandler(), context.getClass()],
      ) ?? DEFAULT_POLICY;

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: { id?: string } }>();
    const res = http.getResponse<Response>();

    const key = this.resolveIdentityKey(req, policy.keyBy ?? 'ip+user');
    const outcome = await this.limiter.consume(key, policy);

    res.setHeader('X-RateLimit-Limit', String(outcome.limit));
    res.setHeader('X-RateLimit-Remaining', String(outcome.remaining));
    res.setHeader('X-RateLimit-Reset', String(outcome.resetAfterSeconds));

    if (!outcome.allowed) {
      res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
      throw new HttpException(
        {
          code: 'RATE_LIMIT_EXCEEDED',
          message: `Too many requests. Try again in ${outcome.retryAfterSeconds}s.`,
          retryAfterSeconds: outcome.retryAfterSeconds,
          policy: policy.name,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private resolveIdentityKey(
    req: Request & { user?: { id?: string } },
    strategy: RateLimitKeyStrategy,
  ): string {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp = Array.isArray(forwarded)
      ? forwarded[0]
      : typeof forwarded === 'string'
        ? forwarded.split(',')[0]?.trim()
        : req.ip || req.socket?.remoteAddress || 'unknown';
    const userId = req.user?.id;

    if (strategy === 'user' && userId) {
      return `u:${userId}`;
    }
    if (strategy === 'ip+user' && userId) {
      return `u:${userId}:ip:${rawIp}`;
    }
    return `ip:${rawIp}`;
  }
}
