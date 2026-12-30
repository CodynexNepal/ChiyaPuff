import { Global, Module } from '@nestjs/common';
import { CircuitBreakerRegistry } from './resilience/circuit-breaker';
import { TokenBucketRateLimiter } from './resilience/token-bucket';
import { AuditService } from './services/audit.service';
import { RedisService } from './services/redis.service';

@Global()
@Module({
  providers: [
    AuditService,
    RedisService,
    CircuitBreakerRegistry,
    TokenBucketRateLimiter,
  ],
  exports: [
    AuditService,
    RedisService,
    CircuitBreakerRegistry,
    TokenBucketRateLimiter,
  ],
})
export class CommonModule {}
