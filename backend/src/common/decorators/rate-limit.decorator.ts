import { SetMetadata } from '@nestjs/common';
import { TokenBucketPolicy } from '../resilience/token-bucket';

export const RATE_LIMIT_POLICY_KEY = 'rate_limit_policy';
export const SKIP_RATE_LIMIT_KEY = 'skip_rate_limit';

export const RateLimit = (policy: TokenBucketPolicy) =>
  SetMetadata(RATE_LIMIT_POLICY_KEY, policy);

export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);
