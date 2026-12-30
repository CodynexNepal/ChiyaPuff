import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { createAdapter } from '@socket.io/redis-adapter';
import { AccountStatus } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { RedisService } from '../../../common/services/redis.service';
import { loadConfig } from '../../../config/env.validation';
import { PrismaService } from '../../../database/prisma.service';
import { PresenceService } from '../services/presence.service';

interface SocketUserData {
  userId?: string;
  deviceId?: string;
}

interface MembershipDbClient {
  conversationMember: {
    findMany: (args: Record<string, unknown>) => Promise<Array<{ conversationId: string }>>;
    findUnique: (args: Record<string, unknown>) => Promise<{ leftAt: Date | null } | null>;
  };
}

@Injectable()
@WebSocketGateway({
  namespace: '/messaging',
  cors: { origin: true, credentials: true },
  pingInterval: 20000,
  pingTimeout: 20000,
})
export class MessagingGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(MessagingGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
    private readonly redis: RedisService,
  ) {}

  afterInit(server: Server): void {
    if (process.env.VERCEL === '1') {
      return;
    }
    const baseClient = this.redis.getClient();
    if (baseClient) {
      try {
        const pubClient = baseClient.duplicate();
        const subClient = baseClient.duplicate();
        server.adapter(createAdapter(pubClient, subClient));
        this.logger.log('Socket.IO Redis adapter enabled for horizontal scaling');
      } catch (err) {
        this.logger.warn(
          `Socket.IO Redis adapter unavailable (${(err as Error).message}); using in-memory adapter`,
        );
      }
    }
  }

  async handleConnection(client: Socket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      client.disconnect(true);
      return;
    }

    try {
      const cfg = loadConfig();
      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token, {
        secret: cfg.jwtAccessSecret,
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, status: true },
      });

      if (!user || user.status !== AccountStatus.ACTIVE) {
        client.disconnect(true);
        return;
      }

      const data = client.data as SocketUserData;
      data.userId = user.id;
      const deviceId = client.handshake.auth?.deviceId;
      if (typeof deviceId === 'string' && deviceId.trim()) {
        data.deviceId = deviceId.trim();
      }

      await client.join(`user:${user.id}`);

      try {
        const db = this.prisma as unknown as MembershipDbClient;
        const memberships = await db.conversationMember.findMany({
          where: { userId: user.id, leftAt: null },
          select: { conversationId: true },
        });
        for (const m of memberships) {
          await client.join(`conv:${m.conversationId}`);
        }
      } catch {
        // Non-fatal during cold start
      }

      const snap = await this.presence.onSocketConnected(user.id, client.id);
      this.server.emit('presence:update', snap);
    } catch {
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket): Promise<void> {
    const userId = (client.data as SocketUserData)?.userId;
    if (!userId) return;
    const snap = await this.presence.onSocketDisconnected(userId, client.id);
    this.server.emit('presence:update', snap);
  }

  @SubscribeMessage('presence:heartbeat')
  async handleHeartbeat(
    @ConnectedSocket() client: Socket,
    @MessageBody() body?: { activeConversationId?: string | null },
  ) {
    const userId = (client.data as SocketUserData)?.userId;
    if (!userId) return { ok: false };
    const snap = await this.presence.heartbeat(userId, body?.activeConversationId);
    return { ok: true, presence: snap };
  }

  @SubscribeMessage('conversation:join')
  async handleJoinConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    const userId = (client.data as SocketUserData)?.userId;
    const conversationId = body?.conversationId;
    if (!userId || !conversationId) {
      return { ok: false, code: 'BAD_REQUEST' };
    }

    const db = this.prisma as unknown as MembershipDbClient;
    const member = await db.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId, userId },
      },
      select: { leftAt: true },
    });

    if (!member || member.leftAt) {
      return { ok: false, code: 'FORBIDDEN' };
    }

    await client.join(`conv:${conversationId}`);
    await this.presence.heartbeat(userId, conversationId);
    return { ok: true, conversationId };
  }

  @SubscribeMessage('conversation:leave')
  async handleLeaveConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    const userId = (client.data as SocketUserData)?.userId;
    const conversationId = body?.conversationId;
    if (!userId || !conversationId) return { ok: false };

    await client.leave(`conv:${conversationId}`);
    await this.presence.heartbeat(userId, null);
    return { ok: true };
  }

  @SubscribeMessage('typing:start')
  async handleTypingStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    return this.broadcastTyping(client, body?.conversationId, true);
  }

  @SubscribeMessage('typing:stop')
  async handleTypingStop(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    return this.broadcastTyping(client, body?.conversationId, false);
  }

  private async broadcastTyping(
    client: Socket,
    conversationId: string | undefined,
    isTyping: boolean,
  ) {
    const userId = (client.data as SocketUserData)?.userId;
    if (!userId || !conversationId) return { ok: false };

    this.presence.setTyping(conversationId, userId, isTyping);
    client.to(`conv:${conversationId}`).emit('typing:update', {
      conversationId,
      userId,
      isTyping,
      at: new Date().toISOString(),
    });
    return { ok: true };
  }

  emitToConversation(conversationId: string, event: string, payload: unknown): void {
    this.server?.to(`conv:${conversationId}`).emit(event, payload);
  }

  emitToUser(userId: string, event: string, payload: unknown): void {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  getActiveConnectionsCount(): number {
    return this.presence.getTotalConnectedSockets();
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }

    const header = client.handshake.headers?.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice(7).trim();
    }

    const cookieHeader = client.handshake.headers?.cookie;
    if (typeof cookieHeader === 'string') {
      const match = /(?:^|;\s*)cg_access_token=([^;]+)/.exec(cookieHeader);
      if (match?.[1]) {
        return decodeURIComponent(match[1]);
      }
    }

    return null;
  }
}
