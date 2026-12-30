import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_DB_CONNECT === 'true') {
      return;
    }

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.$connect();
        if (attempt > 1) {
          this.logger.log(`Connected to PostgreSQL on attempt ${attempt}`);
        }
        return;
      } catch (err) {
        const message = (err as Error)?.message ?? String(err);
        if (attempt < maxAttempts) {
          const delayMs = attempt * 1500;
          this.logger.warn(
            `Database connection attempt ${attempt}/${maxAttempts} failed (${message}). Retrying in ${delayMs}ms...`,
          );
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        } else {
          this.logger.error(
            `Could not connect to PostgreSQL after ${maxAttempts} attempts (${message}). Server will start and Prisma will reconnect on demand.`,
          );
        }
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
