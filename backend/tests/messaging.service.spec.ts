import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';
import { MessagingGateway } from '../src/modules/messaging/gateways/messaging.gateway';
import { ConversationsService } from '../src/modules/messaging/services/conversations.service';
import { MessagesService } from '../src/modules/messaging/services/messages.service';
import { PresenceService } from '../src/modules/messaging/services/presence.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';

describe('Messaging (Conversations & Messages)', () => {
  it('blocks creating a direct conversation when a block exists', async () => {
    const prismaMock = {
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'u-2', status: 'ACTIVE' }) },
      block: { findFirst: jest.fn().mockResolvedValue({ id: 'blk-1' }) },
    };
    const svc = new ConversationsService(
      prismaMock as unknown as PrismaService,
      new PresenceService(),
    );

    await expect(svc.getOrCreateDirect('u-1', 'u-2')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('prevents duplicate messages when the same clientMessageId is retried', async () => {
    const existingMsg = {
      id: 'msg-1',
      conversationId: 'conv-1',
      senderId: 'u-1',
      clientMessageId: '11111111-1111-4111-8111-111111111111',
      seq: 5,
      body: 'Hello!',
      status: 'SENT',
    };
    const prismaMock = {
      block: { findFirst: jest.fn().mockResolvedValue(null) },
      conversationMember: {
        findUnique: jest.fn().mockResolvedValue({ id: 'cm-1', leftAt: null, clearedBeforeSeq: 0 }),
      },
      conversation: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'conv-1',
          type: 'DIRECT',
          members: [{ userId: 'u-1' }, { userId: 'u-2' }],
        }),
      },
      message: {
        findUnique: jest.fn().mockResolvedValue(existingMsg),
      },
      $transaction: jest.fn(),
    };
    const convSvc = new ConversationsService(
      prismaMock as unknown as PrismaService,
      new PresenceService(),
    );
    const gatewayMock = {
      emitToUser: jest.fn(),
      emitToConversation: jest.fn(),
    } as unknown as MessagingGateway;
    const notificationsMock = {
      sendPushToUsers: jest.fn().mockResolvedValue(undefined),
    } as unknown as NotificationsService;

    const msgSvc = new MessagesService(
      prismaMock as unknown as PrismaService,
      convSvc,
      gatewayMock,
      notificationsMock,
    );

    const res = await msgSvc.sendMessage('u-1', 'conv-1', {
      clientMessageId: '11111111-1111-4111-8111-111111111111',
      body: 'Hello!',
    });

    expect(res).toEqual(existingMsg);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
