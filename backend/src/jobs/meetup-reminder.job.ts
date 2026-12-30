import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MeetupStatus, NotificationType, ProposalStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../modules/notifications/notifications.service';
import { JobQueueService } from './job-queue.service';

@Injectable()
export class MeetupReminderJob implements OnModuleInit {
  private readonly logger = new Logger(MeetupReminderJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly jobQueue: JobQueueService,
  ) {}

  onModuleInit(): void {
    this.jobQueue.registerHandler('meetup-reminder', async (payload) => {
      const meetupId = String(payload.meetupId || '');
      if (!meetupId) return;
      const meetup = await this.prisma.meetup.findUnique({
        where: { id: meetupId },
        include: { participants: true },
      });
      if (!meetup || meetup.reminderSentAt) return;

      for (const p of meetup.participants) {
        await this.notifications.createNotification({
          userId: p.userId,
          type: NotificationType.MEETUP_REMINDER,
          title: 'Upcoming Chiya Meetup',
          body: `"${meetup.title}" starts soon at ${meetup.location}.`,
          data: { meetupId: meetup.id },
        });
      }
      await this.prisma.meetup.update({
        where: { id: meetup.id },
        data: { reminderSentAt: new Date() },
      });
    });

    this.jobQueue.registerHandler('expire-proposals', async () => {
      const res = await this.prisma.proposal.updateMany({
        where: {
          status: { in: [ProposalStatus.PENDING, ProposalStatus.COUNTER_PROPOSED] },
          expiresAt: { lt: new Date() },
        },
        data: { status: ProposalStatus.EXPIRED },
      });
      if (res.count > 0) {
        this.logger.log(`Expired ${res.count} stale proposals`);
      }
    });

    this.jobQueue.registerHandler('admin-broadcast', async (payload) => {
      const title = String(payload.title || '');
      const body = String(payload.body || '');
      const userIds = Array.isArray(payload.userIds) ? (payload.userIds as string[]) : [];
      for (const userId of userIds) {
        await this.notifications.createNotification({
          userId,
          type: NotificationType.ADMIN_BROADCAST,
          title,
          body,
        });
      }
    });
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async sendUpcomingMeetupReminders(): Promise<void> {
    if (process.env.SKIP_DB_CONNECT === 'true') return;

    const now = new Date();
    const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);

    const upcoming = await this.prisma.meetup.findMany({
      where: {
        status: { in: [MeetupStatus.SCHEDULED, MeetupStatus.RESCHEDULED] },
        reminderSentAt: null,
        scheduledAt: { gte: now, lte: inTwoHours },
      },
      select: { id: true },
    });

    for (const meetup of upcoming) {
      await this.jobQueue.enqueue('meetup-reminder', { meetupId: meetup.id });
    }

    if (upcoming.length > 0) {
      this.logger.log(`Queued reminders for ${upcoming.length} upcoming meetups`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async expireStaleProposals(): Promise<void> {
    if (process.env.SKIP_DB_CONNECT === 'true') return;
    await this.jobQueue.enqueue('expire-proposals', {});
  }
}
