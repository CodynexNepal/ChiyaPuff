import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { loadConfig } from '../config/env.validation';

export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;

interface LocalJob {
  id: string;
  name: string;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
}

@Injectable()
export class JobQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobQueueService.name);
  private readonly handlers = new Map<string, JobHandler>();
  private readonly localQueue: LocalJob[] = [];
  private bullQueue: Queue | null = null;
  private bullWorker: Worker | null = null;
  private processingLocal = false;

  private stats = {
    mode: 'in-memory' as 'bullmq' | 'in-memory',
    enqueued: 0,
    completed: 0,
    failed: 0,
    active: 0,
  };

  async onModuleInit(): Promise<void> {
    const { redisUrl } = loadConfig();
    if (!redisUrl || process.env.VERCEL === '1') {
      this.logger.log(
        process.env.VERCEL === '1'
          ? 'Serverless environment detected; BullMQ worker disabled in-process'
          : 'REDIS_URL not set; using in-process background job queue',
      );
      return;
    }

    try {
      const connection = {
        url: redisUrl,
        maxRetriesPerRequest: null as unknown as number,
        ...(redisUrl.startsWith('rediss://') ? { tls: { rejectUnauthorized: false } } : {}),
      };
      this.bullQueue = new Queue('chiya-guff-jobs', { connection });
      this.bullWorker = new Worker(
        'chiya-guff-jobs',
        async (job) => {
          const handler = this.handlers.get(job.name);
          if (!handler) {
            throw new Error(`No handler registered for job "${job.name}"`);
          }
          await handler(job.data as Record<string, unknown>);
        },
        { connection, concurrency: 5 },
      );

      this.bullWorker.on('completed', () => {
        this.stats.completed += 1;
      });
      this.bullWorker.on('failed', (_job, err) => {
        this.stats.failed += 1;
        this.logger.warn(`BullMQ job failed: ${err.message}`);
      });

      this.stats.mode = 'bullmq';
      this.logger.log('BullMQ Redis job queue initialized');
    } catch (err) {
      this.logger.warn(`BullMQ unavailable (${(err as Error).message}); using in-memory queue`);
      this.bullQueue = null;
      this.bullWorker = null;
      this.stats.mode = 'in-memory';
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.bullWorker) await this.bullWorker.close();
    if (this.bullQueue) await this.bullQueue.close();
  }

  registerHandler(name: string, handler: JobHandler): void {
    this.handlers.set(name, handler);
  }

  async enqueue(
    name: string,
    payload: Record<string, unknown>,
    options?: { attempts?: number; delayMs?: number },
  ): Promise<void> {
    this.stats.enqueued += 1;
    const attempts = options?.attempts ?? 3;

    if (this.bullQueue) {
      await this.bullQueue.add(name, payload, {
        attempts,
        backoff: { type: 'exponential', delay: 1000 },
        delay: options?.delayMs,
        removeOnComplete: 100,
        removeOnFail: 200,
      });
      return;
    }

    const job: LocalJob = {
      id: `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      payload,
      attempts: 0,
      maxAttempts: attempts,
    };

    if (options?.delayMs && options.delayMs > 0) {
      setTimeout(() => {
        this.localQueue.push(job);
        void this.drainLocalQueue();
      }, options.delayMs);
      return;
    }

    this.localQueue.push(job);
    void this.drainLocalQueue();
  }

  getStats() {
    return {
      ...this.stats,
      pendingLocal: this.localQueue.length,
    };
  }

  private async drainLocalQueue(): Promise<void> {
    if (this.processingLocal) return;
    this.processingLocal = true;

    try {
      while (this.localQueue.length > 0) {
        const job = this.localQueue.shift()!;
        const handler = this.handlers.get(job.name);
        if (!handler) continue;

        this.stats.active += 1;
        try {
          job.attempts += 1;
          await handler(job.payload);
          this.stats.completed += 1;
        } catch (err) {
          if (job.attempts < job.maxAttempts) {
            const backoffMs = 500 * Math.pow(2, job.attempts);
            setTimeout(() => {
              this.localQueue.push(job);
              void this.drainLocalQueue();
            }, backoffMs);
          } else {
            this.stats.failed += 1;
            this.logger.warn(`Local job "${job.name}" failed permanently: ${(err as Error).message}`);
          }
        } finally {
          this.stats.active -= 1;
        }
      }
    } finally {
      this.processingLocal = false;
    }
  }
}
