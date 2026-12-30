import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipRateLimit } from '../../common/decorators/rate-limit.decorator';
import { CircuitBreakerRegistry } from '../../common/resilience/circuit-breaker';
import { TokenBucketRateLimiter } from '../../common/resilience/token-bucket';
import { JobQueueService } from '../../jobs/job-queue.service';

@ApiTags('Health')
@SkipRateLimit()
@Controller('health')
export class HealthController {
  constructor(
    private readonly jobQueue: JobQueueService,
    private readonly breakers: CircuitBreakerRegistry,
    private readonly rateLimiter: TokenBucketRateLimiter,
  ) {}

  @Get()
  check() {
    return {
      status: 'ok',
      service: 'chiya-puff-backend',
      pooling: {
        database: 'postgresql-pgbouncer',
        maxConnections: 15,
      },
      queue: this.jobQueue.getStats(),
      circuitBreakers: this.breakers.getAllSnapshots(),
      rateLimiter: this.rateLimiter.getStats(),
    };
  }
}
