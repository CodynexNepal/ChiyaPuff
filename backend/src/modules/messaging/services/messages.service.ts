import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { SendMessageDto } from '../dto/messaging.dto';
import { MessagingGateway } from '../gateways/messaging.gateway';
import { ConversationsService } from './conversations.service';

interface MsgDbClient {
  conversation: {
    findUnique: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
    update: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  };
  conversationMember: {
    findMany: (args: Record<string, unknown>) => Promise<Array<{ userId: string }>>;
    update: (args: Record<string, unknown>) => Promise<unknown>;
    updateMany: (args: Record<string, unknown>) => Promise<unknown>;
  };
  message: {
    findUnique: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
    findMany: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
    create: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    update: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    updateMany: (args: Record<string, unknown>) => Promise<{ count: number }>;
  };
  messageDeletion: {
    upsert: (args: Record<string, unknown>) => Promise<unknown>;
  };
  messageReceipt: {
    upsert: (args: Record<string, unknown>) => Promise<unknown>;
  };
  messageReaction: {
    findUnique: (args: Record<string, unknown>) => Promise<{ id: string; emoji: string } | null>;
    upsert: (args: Record<string, unknown>) => Promise<unknown>;
    delete: (args: Record<string, unknown>) => Promise<unknown>;
  };
  messageBookmark: {
    findUnique: (args: Record<string, unknown>) => Promise<{ id: string } | null>;
    create: (args: Record<string, unknown>) => Promise<unknown>;
    delete: (args: Record<string, unknown>) => Promise<unknown>;
  };
}

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: ConversationsService,
    private readonly gateway: MessagingGateway,
    private readonly notifications: NotificationsService,
  ) {}

  private get db(): MsgDbClient {
    return this.prisma as unknown as MsgDbClient;
  }

  private messageInclude(userId: string) {
    return {
      sender: {
        select: {
          id: true,
          profile: { select: { fullName: true, avatarUrl: true } },
        },
      },
      replyTo: {
        select: {
          id: true,
          senderId: true,
          type: true,
          body: true,
          deletedForEveryoneAt: true,
        },
      },
      attachments: true,
      reactions: {
        select: { userId: true, emoji: true },
      },
      receipts: {
        select: { userId: true, status: true, deliveredAt: true, readAt: true },
      },
      bookmarks: {
        where: { userId },
        select: { id: true },
      },
    };
  }

  async listMessages(
    userId: string,
    conversationId: string,
    cursorSeq?: number,
    limit = 30,
  ) {
    const member = await this.conversations.requireMembership(userId, conversationId);
    const take = Math.min(100, Math.max(1, limit));

    const rows = await this.db.message.findMany({
      where: {
        conversationId,
        seq: {
          gt: member.clearedBeforeSeq,
          ...(cursorSeq ? { lt: cursorSeq } : {}),
        },
        deletions: { none: { userId } },
      },
      take,
      orderBy: { seq: 'desc' },
      include: this.messageInclude(userId),
    });

    const items = rows.reverse();
    const oldestSeq = items.length > 0 ? (items[0].seq as number) : null;
    return {
      items,
      nextCursorSeq: rows.length === take ? oldestSeq : null,
    };
  }

  async syncSince(userId: string, conversationId: string, afterSeq: number) {
    const member = await this.conversations.requireMembership(userId, conversationId);
    const minSeq = Math.max(afterSeq, member.clearedBeforeSeq);

    return this.db.message.findMany({
      where: {
        conversationId,
        seq: { gt: minSeq },
        deletions: { none: { userId } },
      },
      take: 100,
      orderBy: { seq: 'asc' },
      include: this.messageInclude(userId),
    });
  }

  async sendMessage(userId: string, conversationId: string, dto: SendMessageDto) {
    await this.conversations.requireMembership(userId, conversationId);

    const conv = (await this.db.conversation.findUnique({
      where: { id: conversationId },
      include: {
        members: {
          where: { leftAt: null },
          select: { userId: true, mutedUntil: true },
        },
        group: { select: { name: true } },
      },
    })) as {
      id: string;
      type: string;
      members: Array<{ userId: string; mutedUntil: Date | null }>;
      group?: { name: string } | null;
    } | null;

    if (!conv) {
      throw new NotFoundException({ code: 'CONVERSATION_NOT_FOUND', message: 'Conversation not found' });
    }

    if (conv.type === 'DIRECT') {
      const peer = conv.members.find((m) => m.userId !== userId);
      if (peer) {
        await this.conversations.ensureNotBlocked(userId, peer.userId);
      }
    }

    // Idempotent check by (conversationId, senderId, clientMessageId)
    const existing = await this.db.message.findUnique({
      where: {
        conversationId_senderId_clientMessageId: {
          conversationId,
          senderId: userId,
          clientMessageId: dto.clientMessageId,
        },
      },
      include: this.messageInclude(userId),
    });
    if (existing) {
      return existing;
    }

    if (
      !dto.body?.trim() &&
      (!dto.attachments || dto.attachments.length === 0) &&
      (!dto.type || dto.type === 'TEXT') &&
      !dto.forwardedFromId
    ) {
      throw new BadRequestException({
        code: 'EMPTY_MESSAGE',
        message: 'Message body or attachment is required',
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const tdb = tx as unknown as MsgDbClient;
      const updatedConv = (await tdb.conversation.update({
        where: { id: conversationId },
        data: { lastSeq: { increment: 1 } },
        select: { lastSeq: true },
      })) as { lastSeq: number };

      const msg = await tdb.message.create({
        data: {
          conversationId,
          senderId: userId,
          clientMessageId: dto.clientMessageId,
          seq: updatedConv.lastSeq,
          type: dto.type ?? 'TEXT',
          body: dto.body?.trim() || null,
          replyToId: dto.replyToId || null,
          forwardedFromId: dto.forwardedFromId || null,
          mentions: dto.mentions ?? [],
          metadata: dto.metadata ?? undefined,
          status: 'SENT',
          ...(dto.attachments && dto.attachments.length > 0
            ? {
                attachments: {
                  create: dto.attachments.map((att) => ({
                    uploaderId: userId,
                    kind: att.kind,
                    mimeType: att.mimeType,
                    fileName: att.fileName,
                    sizeBytes: att.sizeBytes,
                    storageKey: att.storageKey,
                    url: att.url,
                    durationMs: att.durationMs ?? null,
                  })),
                },
              }
            : {}),
        },
        include: this.messageInclude(userId),
      });

      await tdb.conversation.update({
        where: { id: conversationId },
        data: {
          lastMessageId: msg.id as string,
          lastMessageAt: msg.createdAt as Date,
        },
      });

      await tdb.conversationMember.updateMany({
        where: {
          conversationId,
          userId: { not: userId },
          leftAt: null,
        },
        data: { unreadCount: { increment: 1 } },
      });

      return msg;
    }, { maxWait: 10000, timeout: 20000 });

    this.gateway.emitToUser(userId, 'message:ack', {
      clientMessageId: dto.clientMessageId,
      messageId: created.id,
      conversationId,
      seq: created.seq,
      status: 'SENT',
      createdAt: created.createdAt,
    });
    this.gateway.emitToConversation(conversationId, 'message:new', created);

    void this.dispatchMessageNotifications({
      senderId: userId,
      conversationId,
      convType: conv.type,
      groupName: conv.group?.name,
      members: conv.members,
      created,
      dto,
    });

    return created;
  }

  private async dispatchMessageNotifications(params: {
    senderId: string;
    conversationId: string;
    convType: string;
    groupName?: string;
    members: Array<{ userId: string; mutedUntil: Date | null }>;
    created: Record<string, unknown>;
    dto: SendMessageDto;
  }): Promise<void> {
    try {
      const now = new Date();
      const recipientIds = params.members
        .filter(
          (m) =>
            m.userId !== params.senderId &&
            (!m.mutedUntil || new Date(m.mutedUntil) <= now),
        )
        .map((m) => m.userId);
      if (recipientIds.length === 0) return;

      const senderObj = params.created.sender as
        | { profile?: { fullName?: string | null } | null }
        | undefined;
      const senderName = senderObj?.profile?.fullName?.trim() || 'Someone';
      const title =
        params.convType === 'GROUP' && params.groupName
          ? `${senderName} • ${params.groupName}`
          : senderName;

      const preview = this.buildMessagePreview(params.dto);
      const data = {
        type: 'CHAT_MESSAGE',
        conversationId: params.conversationId,
        messageId: String(params.created.id ?? ''),
        senderId: params.senderId,
        senderName,
      };

      for (const recipientId of recipientIds) {
        this.gateway.emitToUser(recipientId, 'message:notify', {
          ...data,
          title,
          body: preview,
        });
      }

      await this.notifications.sendPushToUsers({
        userIds: recipientIds,
        title,
        body: preview,
        data,
        respectPushPref: true,
      });
    } catch {
      // Push dispatch must never break message delivery
    }
  }

  private buildMessagePreview(dto: SendMessageDto): string {
    const text = dto.body?.trim();
    if (text) {
      return text.length > 140 ? `${text.slice(0, 137)}...` : text;
    }
    switch (dto.type) {
      case 'IMAGE':
        return 'Sent a photo';
      case 'VIDEO':
        return 'Sent a video';
      case 'VOICE':
      case 'AUDIO':
        return 'Sent a voice message';
      case 'DOCUMENT':
        return 'Sent a document';
      case 'LOCATION':
        return 'Shared a location';
      case 'CONTACT':
        return 'Shared a contact';
      default:
        return 'Sent a message';
    }
  }

  async markDelivered(userId: string, conversationId: string, upToSeq: number) {
    await this.conversations.requireMembership(userId, conversationId);

    await this.db.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastDeliveredSeq: upToSeq },
    });

    const targets = await this.db.message.findMany({
      where: {
        conversationId,
        senderId: { not: userId },
        seq: { lte: upToSeq },
        status: 'SENT',
      },
      select: { id: true },
    });

    const now = new Date();
    for (const msg of targets) {
      await this.db.messageReceipt.upsert({
        where: { messageId_userId: { messageId: msg.id as string, userId } },
        create: { messageId: msg.id as string, userId, status: 'DELIVERED', deliveredAt: now },
        update: {},
      });
    }

    if (targets.length > 0) {
      await this.db.message.updateMany({
        where: { id: { in: targets.map((t) => t.id as string) }, status: 'SENT' },
        data: { status: 'DELIVERED' },
      });
      this.gateway.emitToConversation(conversationId, 'message:receipt', {
        conversationId,
        userId,
        upToSeq,
        status: 'DELIVERED',
        at: now.toISOString(),
      });
    }

    return { ok: true, upToSeq };
  }

  async markRead(userId: string, conversationId: string, upToSeq: number) {
    await this.conversations.requireMembership(userId, conversationId);

    await this.db.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: {
        lastReadSeq: upToSeq,
        lastDeliveredSeq: upToSeq,
        unreadCount: 0,
      },
    });

    const targets = await this.db.message.findMany({
      where: {
        conversationId,
        senderId: { not: userId },
        seq: { lte: upToSeq },
        status: { in: ['SENT', 'DELIVERED'] },
      },
      select: { id: true },
    });

    const now = new Date();
    for (const msg of targets) {
      await this.db.messageReceipt.upsert({
        where: { messageId_userId: { messageId: msg.id as string, userId } },
        create: {
          messageId: msg.id as string,
          userId,
          status: 'READ',
          deliveredAt: now,
          readAt: now,
        },
        update: { status: 'READ', readAt: now },
      });
    }

    if (targets.length > 0) {
      await this.db.message.updateMany({
        where: {
          id: { in: targets.map((t) => t.id as string) },
          status: { in: ['SENT', 'DELIVERED'] },
        },
        data: { status: 'READ' },
      });
    }

    this.gateway.emitToConversation(conversationId, 'message:receipt', {
      conversationId,
      userId,
      upToSeq,
      status: 'READ',
      at: now.toISOString(),
    });

    return { ok: true, upToSeq };
  }

  async editMessage(userId: string, messageId: string, body: string) {
    const msg = (await this.db.message.findUnique({ where: { id: messageId } })) as {
      id: string;
      senderId: string;
      conversationId: string;
      deletedForEveryoneAt: Date | null;
    } | null;

    if (!msg) {
      throw new NotFoundException({ code: 'MESSAGE_NOT_FOUND', message: 'Message not found' });
    }
    if (msg.senderId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the sender can edit this message' });
    }
    if (msg.deletedForEveryoneAt) {
      throw new BadRequestException({ code: 'MESSAGE_DELETED', message: 'Cannot edit a deleted message' });
    }

    const updated = await this.db.message.update({
      where: { id: messageId },
      data: { body: body.trim(), editedAt: new Date() },
      include: this.messageInclude(userId),
    });

    this.gateway.emitToConversation(msg.conversationId, 'message:updated', updated);
    return updated;
  }

  async deleteMessage(userId: string, messageId: string, scope: 'me' | 'everyone' = 'me') {
    const msg = (await this.db.message.findUnique({ where: { id: messageId } })) as {
      id: string;
      senderId: string;
      conversationId: string;
    } | null;

    if (!msg) {
      throw new NotFoundException({ code: 'MESSAGE_NOT_FOUND', message: 'Message not found' });
    }
    await this.conversations.requireMembership(userId, msg.conversationId);

    if (scope === 'everyone') {
      if (msg.senderId !== userId) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Only the sender can delete a message for everyone',
        });
      }
      await this.db.message.update({
        where: { id: messageId },
        data: { body: null, deletedForEveryoneAt: new Date() },
      });
      this.gateway.emitToConversation(msg.conversationId, 'message:deleted', {
        messageId,
        conversationId: msg.conversationId,
        scope: 'everyone',
      });
      return { deleted: true, scope: 'everyone' };
    }

    await this.db.messageDeletion.upsert({
      where: { messageId_userId: { messageId, userId } },
      create: { messageId, userId },
      update: {},
    });
    return { deleted: true, scope: 'me' };
  }

  async toggleReaction(userId: string, messageId: string, emoji: string) {
    const msg = (await this.db.message.findUnique({ where: { id: messageId } })) as {
      id: string;
      conversationId: string;
    } | null;
    if (!msg) {
      throw new NotFoundException({ code: 'MESSAGE_NOT_FOUND', message: 'Message not found' });
    }
    await this.conversations.requireMembership(userId, msg.conversationId);

    const existing = await this.db.messageReaction.findUnique({
      where: { messageId_userId: { messageId, userId } },
    });

    if (existing && existing.emoji === emoji) {
      await this.db.messageReaction.delete({ where: { id: existing.id } });
      this.gateway.emitToConversation(msg.conversationId, 'message:reaction', {
        messageId,
        userId,
        emoji: null,
      });
      return { emoji: null };
    }

    await this.db.messageReaction.upsert({
      where: { messageId_userId: { messageId, userId } },
      create: { messageId, userId, emoji },
      update: { emoji },
    });
    this.gateway.emitToConversation(msg.conversationId, 'message:reaction', {
      messageId,
      userId,
      emoji,
    });
    return { emoji };
  }

  async togglePin(userId: string, messageId: string) {
    const msg = (await this.db.message.findUnique({ where: { id: messageId } })) as {
      id: string;
      conversationId: string;
      isPinned: boolean;
    } | null;
    if (!msg) {
      throw new NotFoundException({ code: 'MESSAGE_NOT_FOUND', message: 'Message not found' });
    }
    await this.conversations.requireMembership(userId, msg.conversationId);

    const nextPinned = !msg.isPinned;
    const updated = await this.db.message.update({
      where: { id: messageId },
      data: {
        isPinned: nextPinned,
        pinnedAt: nextPinned ? new Date() : null,
        pinnedById: nextPinned ? userId : null,
      },
      include: this.messageInclude(userId),
    });
    this.gateway.emitToConversation(msg.conversationId, 'message:updated', updated);
    return updated;
  }

  async toggleStar(userId: string, messageId: string) {
    const msg = (await this.db.message.findUnique({ where: { id: messageId } })) as {
      id: string;
      conversationId: string;
    } | null;
    if (!msg) {
      throw new NotFoundException({ code: 'MESSAGE_NOT_FOUND', message: 'Message not found' });
    }
    await this.conversations.requireMembership(userId, msg.conversationId);

    const existing = await this.db.messageBookmark.findUnique({
      where: { messageId_userId: { messageId, userId } },
    });
    if (existing) {
      await this.db.messageBookmark.delete({ where: { id: existing.id } });
      return { starred: false };
    }
    await this.db.messageBookmark.create({ data: { messageId, userId } });
    return { starred: true };
  }
}
