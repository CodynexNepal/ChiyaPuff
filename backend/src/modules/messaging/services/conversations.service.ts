import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { PresenceService } from './presence.service';

interface ConvDbClient {
  conversation: {
    findUnique: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
    create: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    findMany: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
  };
  conversationMember: {
    findUnique: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
    findMany: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
    update: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  };
}

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
  ) {}

  private get db(): ConvDbClient {
    return this.prisma as unknown as ConvDbClient;
  }

  private buildDirectKey(a: string, b: string): string {
    return [a, b].sort().join(':');
  }

  async ensureNotBlocked(userA: string, userB: string): Promise<void> {
    const block = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
      select: { id: true },
    });
    if (block) {
      throw new ForbiddenException({
        code: 'USER_BLOCKED',
        message: 'Messaging is unavailable because a block exists between users',
      });
    }
  }

  async getOrCreateDirect(userId: string, recipientId: string) {
    if (userId === recipientId) {
      throw new BadRequestException({
        code: 'SELF_CHAT_NOT_ALLOWED',
        message: 'Cannot start a direct conversation with yourself',
      });
    }

    const recipient = await this.prisma.user.findUnique({
      where: { id: recipientId },
      select: { id: true, status: true },
    });
    if (!recipient) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'Recipient not found' });
    }

    await this.ensureNotBlocked(userId, recipientId);

    const directKey = this.buildDirectKey(userId, recipientId);
    const existing = await this.db.conversation.findUnique({
      where: { directKey },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                isVerifiedProfile: true,
                profile: {
                  select: { fullName: true, avatarUrl: true, profession: true },
                },
              },
            },
          },
        },
      },
    });
    if (existing) return existing;

    // Gate direct chat: require an accepted, confirmed, or completed Chiya Proposal between users
    const acceptedProposal = await this.prisma.proposal.findFirst({
      where: {
        OR: [
          { senderId: userId, recipientId },
          { senderId: recipientId, recipientId: userId },
        ],
        status: { in: ['ACCEPTED', 'CONFIRMED', 'COMPLETED'] },
      },
      select: { id: true },
    });
    if (!acceptedProposal) {
      throw new ForbiddenException({
        code: 'CHAT_REQUIRES_ACCEPTED_PROPOSAL',
        message: 'Chat opens once a Chiya Proposal is accepted between you and this member',
      });
    }

    return this.db.conversation.create({
      data: {
        type: 'DIRECT',
        directKey,
        members: {
          create: [
            { userId, role: 'MEMBER' },
            { userId: recipientId, role: 'MEMBER' },
          ],
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                isVerifiedProfile: true,
                profile: {
                  select: { fullName: true, avatarUrl: true, profession: true },
                },
              },
            },
          },
        },
      },
    });
  }

  async listConversations(userId: string, includeArchived = false) {
    const memberships = await this.db.conversationMember.findMany({
      where: {
        userId,
        leftAt: null,
        ...(includeArchived ? {} : { archivedAt: null }),
      },
      include: {
        conversation: {
          include: {
            group: true,
            members: {
              where: { leftAt: null },
              include: {
                user: {
                  select: {
                    id: true,
                    isVerifiedProfile: true,
                    profile: {
                      select: { fullName: true, avatarUrl: true, profession: true },
                    },
                  },
                },
              },
            },
            messages: {
              take: 1,
              orderBy: { seq: 'desc' },
              select: {
                id: true,
                seq: true,
                type: true,
                body: true,
                senderId: true,
                status: true,
                deletedForEveryoneAt: true,
                createdAt: true,
              },
            },
          },
        },
      },
      orderBy: {
        conversation: { lastMessageAt: 'desc' },
      },
    });

    const enriched = await Promise.all(
      memberships.map(async (m) => {
        const conv = m.conversation as {
          id: string;
          type: string;
          lastSeq: number;
          lastMessageAt: Date | null;
          group: Record<string, unknown> | null;
          members: Array<{
            userId: string;
            user: {
              id: string;
              isVerifiedProfile: boolean;
              profile: { fullName: string; avatarUrl: string | null; profession: string | null } | null;
            };
          }>;
          messages: Array<Record<string, unknown>>;
        };
        const peer =
          conv.type === 'DIRECT'
            ? conv.members.find((cm) => cm.userId !== userId)?.user ?? null
            : null;
        const peerPresence = peer ? await this.presence.getPresence(peer.id) : null;

        return {
          conversationId: conv.id,
          type: conv.type,
          lastSeq: conv.lastSeq,
          lastMessageAt: conv.lastMessageAt,
          unreadCount: m.unreadCount as number,
          archivedAt: m.archivedAt,
          mutedUntil: m.mutedUntil,
          group: conv.group,
          peer,
          peerPresence,
          lastMessage: conv.messages[0] ?? null,
        };
      }),
    );

    return enriched;
  }

  async archiveConversation(userId: string, conversationId: string, archived: boolean) {
    await this.requireMembership(userId, conversationId);
    return this.db.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { archivedAt: archived ? new Date() : null },
    });
  }

  async muteConversation(userId: string, conversationId: string, mutedUntil: string | null) {
    await this.requireMembership(userId, conversationId);
    return this.db.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { mutedUntil: mutedUntil ? new Date(mutedUntil) : null },
    });
  }

  async clearConversation(userId: string, conversationId: string) {
    await this.requireMembership(userId, conversationId);
    const conv = (await this.db.conversation.findUnique({
      where: { id: conversationId },
      select: { lastSeq: true },
    })) as { lastSeq: number } | null;

    return this.db.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: {
        clearedBeforeSeq: conv?.lastSeq ?? 0,
        unreadCount: 0,
      },
    });
  }

  async requireMembership(userId: string, conversationId: string) {
    const member = (await this.db.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    })) as { id: string; leftAt: Date | null; clearedBeforeSeq: number } | null;

    if (!member || member.leftAt) {
      throw new ForbiddenException({
        code: 'NOT_CONVERSATION_MEMBER',
        message: 'You are not an active member of this conversation',
      });
    }
    return member;
  }
}
