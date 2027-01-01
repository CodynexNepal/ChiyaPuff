import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  MeetupStatus,
  NotificationType,
  Prisma,
  ProposalStatus,
} from '@prisma/client';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeService } from '../../events/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CounterProposalDto,
  CreateProposalDto,
  ListProposalsQueryDto,
} from './dto/proposals.dto';

export const ALLOWED_PROPOSAL_TRANSITIONS: Record<ProposalStatus, ProposalStatus[]> = {
  PENDING: ['ACCEPTED', 'REJECTED', 'COUNTER_PROPOSED', 'CANCELLED', 'EXPIRED'],
  COUNTER_PROPOSED: ['ACCEPTED', 'REJECTED', 'COUNTER_PROPOSED', 'CANCELLED', 'EXPIRED'],
  ACCEPTED: ['CONFIRMED', 'CANCELLED', 'COUNTER_PROPOSED'],
  CONFIRMED: ['COMPLETED', 'CANCELLED'],
  REJECTED: [],
  CANCELLED: [],
  COMPLETED: [],
  EXPIRED: [],
};

@Injectable()
export class ProposalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  async create(senderId: string, dto: CreateProposalDto) {
    if (senderId === dto.recipientId) {
      throw new BadRequestException({
        code: 'CANNOT_PROPOSE_SELF',
        message: 'You cannot send a Chiya Proposal to yourself',
      });
    }

    const blocked = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: senderId, blockedId: dto.recipientId },
          { blockerId: dto.recipientId, blockedId: senderId },
        ],
      },
    });
    if (blocked) {
      throw new ForbiddenException({
        code: 'USER_BLOCKED',
        message: 'Cannot send proposal to this user',
      });
    }

    const recipient = await this.prisma.user.findUnique({ where: { id: dto.recipientId } });
    if (!recipient) {
      throw new NotFoundException({ code: 'RECIPIENT_NOT_FOUND', message: 'Recipient not found' });
    }

    // Rate limit: max 10 pending proposals per sender & max 5 sent per day
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [activePending, sentLast24h] = await Promise.all([
      this.prisma.proposal.count({
        where: { senderId, status: { in: [ProposalStatus.PENDING, ProposalStatus.COUNTER_PROPOSED] } },
      }),
      this.prisma.proposal.count({
        where: { senderId, createdAt: { gte: dayAgo } },
      }),
    ]);
    if (activePending >= 10) {
      throw new BadRequestException({
        code: 'PROPOSAL_LIMIT_REACHED',
        message: 'You have reached the maximum of 10 active pending proposals',
      });
    }
    if (sentLast24h >= 5) {
      throw new BadRequestException({
        code: 'DAILY_PROPOSAL_LIMIT',
        message: 'You can send up to 5 Chiya Proposals per day',
      });
    }

    const proposedDate = new Date(dto.proposedDateTime);
    if (proposedDate <= new Date()) {
      throw new BadRequestException({
        code: 'INVALID_DATE',
        message: 'Proposed date and time must be in the future',
      });
    }

    const proposal = await this.prisma.$transaction(async (tx) => {
      const created = await tx.proposal.create({
        data: {
          senderId,
          recipientId: dto.recipientId,
          title: dto.title.trim(),
          topic: dto.topic.trim(),
          message: dto.message.trim(),
          proposedDateTime: proposedDate,
          durationMinutes: dto.durationMinutes ?? 45,
          suggestedLocation: dto.suggestedLocation.trim(),
          locationLat: dto.locationLat,
          locationLng: dto.locationLng,
          locationMapUrl:
            dto.locationMapUrl?.trim() ||
            (dto.locationLat !== undefined && dto.locationLng !== undefined
              ? `https://www.google.com/maps/search/?api=1&query=${dto.locationLat},${dto.locationLng}`
              : undefined),
          senderContact: dto.senderContact?.trim(),
          agenda: dto.agenda?.trim(),
          problemId: dto.problemId,
          status: ProposalStatus.PENDING,
          senderConfirmed: true,
          expiresAt: new Date(proposedDate.getTime()),
        },
      });

      await tx.proposalHistory.create({
        data: {
          proposalId: created.id,
          actorId: senderId,
          fromStatus: null,
          toStatus: ProposalStatus.PENDING,
          note: 'Proposal created',
          snapshot: {
            proposedDateTime: created.proposedDateTime.toISOString(),
            suggestedLocation: created.suggestedLocation,
            durationMinutes: created.durationMinutes,
          } as Prisma.InputJsonValue,
        },
      });

      return created;
    });

    await this.notifications.createNotification({
      userId: dto.recipientId,
      type: NotificationType.PROPOSAL_RECEIVED,
      title: 'New Chiya Proposal',
      body: `You received an invitation: "${proposal.title}"`,
      data: { proposalId: proposal.id },
    });
    this.realtime?.emit({ topic: 'proposals', targetUserIds: [senderId, dto.recipientId] });
    this.realtime?.emit({ topic: 'admin' });

    return proposal;
  }

  async list(userId: string, query: ListProposalsQueryDto) {
    const where: Prisma.ProposalWhereInput = {
      ...(query.role === 'sent'
        ? { senderId: userId }
        : query.role === 'received'
          ? { recipientId: userId }
          : { OR: [{ senderId: userId }, { recipientId: userId }] }),
      ...(query.status ? { status: query.status as ProposalStatus } : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.proposal.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          sender: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          recipient: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          meetup: { select: { id: true, status: true, scheduledAt: true } },
        },
      }),
      this.prisma.proposal.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getById(userId: string, id: string) {
    const proposal = await this.prisma.proposal.findUnique({
      where: { id },
      include: {
        sender: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
        recipient: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
        history: { orderBy: { createdAt: 'asc' } },
        meetup: true,
      },
    });
    if (!proposal || (proposal.senderId !== userId && proposal.recipientId !== userId)) {
      throw new NotFoundException({ code: 'PROPOSAL_NOT_FOUND', message: 'Proposal not found' });
    }
    return proposal;
  }

  async accept(userId: string, id: string, note?: string) {
    const proposal = await this.getParticipantProposal(userId, id);
    this.assertTransition(proposal.status, ProposalStatus.ACCEPTED);

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.proposal.update({
        where: { id },
        data: {
          status: ProposalStatus.ACCEPTED,
          recipientConfirmed: userId === proposal.recipientId ? true : proposal.recipientConfirmed,
          senderConfirmed: userId === proposal.senderId ? true : proposal.senderConfirmed,
        },
      });
      await tx.proposalHistory.create({
        data: {
          proposalId: id,
          actorId: userId,
          fromStatus: proposal.status,
          toStatus: ProposalStatus.ACCEPTED,
          note: note || 'Proposal accepted',
        },
      });
      return next;
    });

    const otherUserId = userId === proposal.senderId ? proposal.recipientId : proposal.senderId;
    await this.notifications.createNotification({
      userId: otherUserId,
      type: NotificationType.PROPOSAL_ACCEPTED,
      title: 'Chiya Proposal Accepted',
      body: `"${proposal.title}" was accepted. Confirm final details to lock the meetup.`,
      data: { proposalId: id },
    });
    this.realtime?.emit({
      topic: 'proposals',
      targetUserIds: [proposal.senderId, proposal.recipientId],
    });

    return updated;
  }

  async reject(userId: string, id: string, note?: string) {
    const proposal = await this.getParticipantProposal(userId, id);
    this.assertTransition(proposal.status, ProposalStatus.REJECTED);

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.proposal.update({
        where: { id },
        data: { status: ProposalStatus.REJECTED },
      });
      await tx.proposalHistory.create({
        data: {
          proposalId: id,
          actorId: userId,
          fromStatus: proposal.status,
          toStatus: ProposalStatus.REJECTED,
          note: note || 'Proposal declined',
        },
      });
      return next;
    });

    const otherUserId = userId === proposal.senderId ? proposal.recipientId : proposal.senderId;
    await this.notifications.createNotification({
      userId: otherUserId,
      type: NotificationType.PROPOSAL_REJECTED,
      title: 'Chiya Proposal Declined',
      body: `"${proposal.title}" was declined.`,
      data: { proposalId: id },
    });
    this.realtime?.emit({
      topic: 'proposals',
      targetUserIds: [proposal.senderId, proposal.recipientId],
    });

    return updated;
  }

  async counter(userId: string, id: string, dto: CounterProposalDto) {
    const proposal = await this.getParticipantProposal(userId, id);
    this.assertTransition(proposal.status, ProposalStatus.COUNTER_PROPOSED);

    const nextDate = dto.proposedDateTime ? new Date(dto.proposedDateTime) : proposal.proposedDateTime;
    if (nextDate <= new Date()) {
      throw new BadRequestException({
        code: 'INVALID_DATE',
        message: 'Proposed date and time must be in the future',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.proposal.update({
        where: { id },
        data: {
          status: ProposalStatus.COUNTER_PROPOSED,
          proposedDateTime: nextDate,
          durationMinutes: dto.durationMinutes ?? proposal.durationMinutes,
          suggestedLocation: dto.suggestedLocation?.trim() ?? proposal.suggestedLocation,
          agenda: dto.agenda?.trim() ?? proposal.agenda,
          senderConfirmed: userId === proposal.senderId,
          recipientConfirmed: userId === proposal.recipientId,
        },
      });
      await tx.proposalHistory.create({
        data: {
          proposalId: id,
          actorId: userId,
          fromStatus: proposal.status,
          toStatus: ProposalStatus.COUNTER_PROPOSED,
          note: dto.note,
          snapshot: {
            proposedDateTime: next.proposedDateTime.toISOString(),
            suggestedLocation: next.suggestedLocation,
            durationMinutes: next.durationMinutes,
          } as Prisma.InputJsonValue,
        },
      });
      return next;
    });

    const otherUserId = userId === proposal.senderId ? proposal.recipientId : proposal.senderId;
    await this.notifications.createNotification({
      userId: otherUserId,
      type: NotificationType.PROPOSAL_COUNTERED,
      title: 'New Counter-Proposal',
      body: `Updated time/location suggested for "${proposal.title}".`,
      data: { proposalId: id },
    });
    this.realtime?.emit({
      topic: 'proposals',
      targetUserIds: [proposal.senderId, proposal.recipientId],
    });

    return updated;
  }

  async confirm(userId: string, id: string) {
    const proposal = await this.getParticipantProposal(userId, id);
    if (proposal.status !== ProposalStatus.ACCEPTED && proposal.status !== ProposalStatus.CONFIRMED) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: `Cannot confirm proposal in ${proposal.status} status; accept it first`,
      });
    }

    const senderConfirmed = proposal.senderConfirmed || userId === proposal.senderId;
    const recipientConfirmed = proposal.recipientConfirmed || userId === proposal.recipientId;
    const bothConfirmed = senderConfirmed && recipientConfirmed;

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.proposal.update({
        where: { id },
        data: {
          senderConfirmed,
          recipientConfirmed,
          status: bothConfirmed ? ProposalStatus.CONFIRMED : proposal.status,
        },
      });

      let meetup = await tx.meetup.findUnique({ where: { proposalId: id } });
      if (bothConfirmed && !meetup) {
        meetup = await tx.meetup.create({
          data: {
            proposalId: id,
            title: updated.title,
            topic: updated.topic,
            location: updated.suggestedLocation,
            locationLat: updated.locationLat,
            locationLng: updated.locationLng,
            locationMapUrl: updated.locationMapUrl,
            scheduledAt: updated.proposedDateTime,
            durationMinutes: updated.durationMinutes,
            agenda: updated.agenda,
            status: MeetupStatus.SCHEDULED,
            participants: {
              create: [
                { userId: updated.senderId, role: 'HOST' },
                { userId: updated.recipientId, role: 'GUEST' },
              ],
            },
          },
        });

        await tx.proposalHistory.create({
          data: {
            proposalId: id,
            actorId: userId,
            fromStatus: proposal.status,
            toStatus: ProposalStatus.CONFIRMED,
            note: 'Both participants confirmed; meetup scheduled',
          },
        });
      }

      return { proposal: updated, meetup };
    });

    if (bothConfirmed && result.meetup) {
      await Promise.all([
        this.notifications.createNotification({
          userId: proposal.senderId,
          type: NotificationType.MEETUP_CONFIRMED,
          title: 'Chiya Meetup Confirmed!',
          body: `"${proposal.title}" is confirmed for ${proposal.suggestedLocation}.`,
          data: { proposalId: id, meetupId: result.meetup.id },
        }),
        this.notifications.createNotification({
          userId: proposal.recipientId,
          type: NotificationType.MEETUP_CONFIRMED,
          title: 'Chiya Meetup Confirmed!',
          body: `"${proposal.title}" is confirmed for ${proposal.suggestedLocation}.`,
          data: { proposalId: id, meetupId: result.meetup.id },
        }),
      ]);
      this.realtime?.emit({
        topic: 'meetups',
        targetUserIds: [proposal.senderId, proposal.recipientId],
      });
    }
    this.realtime?.emit({
      topic: 'proposals',
      targetUserIds: [proposal.senderId, proposal.recipientId],
    });

    return result;
  }

  async cancel(userId: string, id: string, note?: string) {
    const proposal = await this.getParticipantProposal(userId, id);
    this.assertTransition(proposal.status, ProposalStatus.CANCELLED);

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.proposal.update({
        where: { id },
        data: { status: ProposalStatus.CANCELLED },
      });
      await tx.proposalHistory.create({
        data: {
          proposalId: id,
          actorId: userId,
          fromStatus: proposal.status,
          toStatus: ProposalStatus.CANCELLED,
          note: note || 'Proposal cancelled',
        },
      });
      return next;
    });

    this.realtime?.emit({
      topic: 'proposals',
      targetUserIds: [proposal.senderId, proposal.recipientId],
    });

    return updated;
  }

  private async getParticipantProposal(userId: string, id: string) {
    const proposal = await this.prisma.proposal.findUnique({ where: { id } });
    if (!proposal || (proposal.senderId !== userId && proposal.recipientId !== userId)) {
      throw new NotFoundException({ code: 'PROPOSAL_NOT_FOUND', message: 'Proposal not found' });
    }
    return proposal;
  }

  private assertTransition(from: ProposalStatus, to: ProposalStatus) {
    const allowed = ALLOWED_PROPOSAL_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: `Cannot transition proposal from ${from} to ${to}`,
      });
    }
  }
}
