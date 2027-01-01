import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MeetupStatus,
  NotificationType,
  Prisma,
  ProposalStatus,
  ReputationEventType,
} from '@prisma/client';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CancelMeetupDto,
  ConfirmAttendanceDto,
  ListMeetupsQueryDto,
  MeetupFeedbackDto,
  RescheduleMeetupDto,
} from './dto/meetups.dto';

@Injectable()
export class MeetupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(userId: string, query: ListMeetupsQueryDto) {
    const where: Prisma.MeetupWhereInput = {
      participants: { some: { userId } },
      ...(query.status ? { status: query.status as MeetupStatus } : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.meetup.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { scheduledAt: 'asc' },
        include: {
          participants: {
            include: {
              user: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
            },
          },
          confirmations: true,
        },
      }),
      this.prisma.meetup.count({ where }),
    ]);

    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async getById(userId: string, id: string) {
    const meetup = await this.prisma.meetup.findFirst({
      where: { id, participants: { some: { userId } } },
      include: {
        participants: {
          include: {
            user: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          },
        },
        confirmations: true,
        proposal: true,
      },
    });
    if (!meetup) {
      throw new NotFoundException({ code: 'MEETUP_NOT_FOUND', message: 'Meetup not found' });
    }
    return meetup;
  }

  async reschedule(userId: string, id: string, dto: RescheduleMeetupDto) {
    const meetup = await this.getById(userId, id);
    if (meetup.status === MeetupStatus.CANCELLED || meetup.status === MeetupStatus.COMPLETED) {
      throw new ConflictException({
        code: 'INVALID_MEETUP_STATE',
        message: `Cannot reschedule a ${meetup.status.toLowerCase()} meetup`,
      });
    }
    const nextDate = new Date(dto.scheduledAt);
    if (nextDate <= new Date()) {
      throw new BadRequestException({
        code: 'INVALID_DATE',
        message: 'New meetup date must be in the future',
      });
    }

    const updated = await this.prisma.meetup.update({
      where: { id },
      data: {
        scheduledAt: nextDate,
        location: dto.location?.trim() ?? meetup.location,
        status: MeetupStatus.RESCHEDULED,
        reminderSentAt: null,
      },
    });

    for (const p of meetup.participants) {
      if (p.userId !== userId) {
        await this.notifications.createNotification({
          userId: p.userId,
          type: NotificationType.MEETUP_RESCHEDULED,
          title: 'Meetup Rescheduled',
          body: `"${meetup.title}" has been rescheduled.`,
          data: { meetupId: id },
        });
      }
    }

    return updated;
  }

  async cancel(userId: string, id: string, dto: CancelMeetupDto) {
    const meetup = await this.getById(userId, id);
    if (meetup.status === MeetupStatus.CANCELLED || meetup.status === MeetupStatus.COMPLETED) {
      throw new ConflictException({
        code: 'INVALID_MEETUP_STATE',
        message: `Meetup is already ${meetup.status.toLowerCase()}`,
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const m = await tx.meetup.update({
        where: { id },
        data: {
          status: MeetupStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: dto.reason?.trim(),
        },
      });
      await tx.proposal.update({
        where: { id: meetup.proposalId },
        data: { status: ProposalStatus.CANCELLED },
      });
      return m;
    });

    for (const p of meetup.participants) {
      if (p.userId !== userId) {
        await this.notifications.createNotification({
          userId: p.userId,
          type: NotificationType.MEETUP_CANCELLED,
          title: 'Meetup Cancelled',
          body: `"${meetup.title}" was cancelled.`,
          data: { meetupId: id },
        });
      }
    }

    return updated;
  }

  async confirmAttendance(userId: string, id: string, dto: ConfirmAttendanceDto) {
    const meetup = await this.getById(userId, id);
    if (meetup.status === MeetupStatus.CANCELLED) {
      throw new ConflictException({
        code: 'INVALID_MEETUP_STATE',
        message: 'Cannot confirm attendance for a cancelled meetup',
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.meetupConfirmation.upsert({
        where: { meetupId_userId: { meetupId: id, userId } },
        create: { meetupId: id, userId, attended: dto.attended },
        update: { attended: dto.attended, confirmedAt: new Date() },
      });

      const confirmations = await tx.meetupConfirmation.findMany({
        where: { meetupId: id, attended: true },
      });

      if (
        confirmations.length >= meetup.participants.length &&
        meetup.status !== MeetupStatus.COMPLETED
      ) {
        await tx.meetup.update({
          where: { id },
          data: { status: MeetupStatus.COMPLETED, completedAt: new Date() },
        });
        await tx.proposal.update({
          where: { id: meetup.proposalId },
          data: { status: ProposalStatus.COMPLETED },
        });
        for (const p of meetup.participants) {
          await tx.userProfile.updateMany({
            where: { userId: p.userId },
            data: { completedGuffsCount: { increment: 1 } },
          });
          await tx.reputationEvent.upsert({
            where: {
              userId_type_sourceId: {
                userId: p.userId,
                type: ReputationEventType.MEETUP_KEPT,
                sourceId: id,
              },
            },
            create: {
              userId: p.userId,
              type: ReputationEventType.MEETUP_KEPT,
              evidence: `Completed Chiya meetup: "${meetup.title}"`,
              sourceId: id,
            },
            update: {},
          });
        }
      }

      return tx.meetup.findUnique({
        where: { id },
        include: { confirmations: true, participants: true },
      });
    });

    return result;
  }

  async submitFeedback(userId: string, id: string, dto: MeetupFeedbackDto) {
    const meetup = await this.getById(userId, id);
    const other = meetup.participants.find((p) => p.userId !== userId);
    if (!other) {
      throw new BadRequestException({
        code: 'INVALID_MEETUP',
        message: 'Meetup has no other participant to review',
      });
    }

    const feedback = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.meetupFeedback.upsert({
        where: { meetupId_reviewerId: { meetupId: id, reviewerId: userId } },
        create: {
          meetupId: id,
          reviewerId: userId,
          revieweeId: other.userId,
          worthwhile: dto.worthwhile,
          noShow: dto.noShow ?? false,
          safetyIssue: dto.safetyIssue ?? false,
          privateNote: dto.privateNote?.trim() || null,
        },
        update: {
          worthwhile: dto.worthwhile,
          noShow: dto.noShow ?? false,
          safetyIssue: dto.safetyIssue ?? false,
          privateNote: dto.privateNote?.trim() || null,
        },
      });

      if (dto.noShow) {
        await tx.meetup.update({
          where: { id },
          data: { status: MeetupStatus.NO_SHOW },
        });
      } else if (dto.worthwhile) {
        await tx.reputationEvent.upsert({
          where: {
            userId_type_sourceId: {
              userId: other.userId,
              type: ReputationEventType.HELP_CONFIRMED,
              sourceId: id,
            },
          },
          create: {
            userId: other.userId,
            actorId: userId,
            type: ReputationEventType.HELP_CONFIRMED,
            evidence: `Rated worthwhile Tea meetup: "${meetup.title}"`,
            sourceId: id,
          },
          update: {},
        });
      }

      return saved;
    });

    if (dto.worthwhile && !dto.noShow) {
      await this.notifications.createNotification({
        userId: other.userId,
        type: NotificationType.MEETUP_CONFIRMED,
        title: 'Worthwhile Tea Meetup',
        body: `Your meetup "${meetup.title}" was rated worthwhile.`,
        data: { meetupId: id },
      });
    }

    return feedback;
  }
}
