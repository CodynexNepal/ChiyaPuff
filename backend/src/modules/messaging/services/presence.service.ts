import { Injectable, Logger, Optional } from '@nestjs/common';
import { RedisService } from '../../../common/services/redis.service';
import { PrismaService } from '../../../database/prisma.service';

export type UserPresenceStatus = 'ONLINE' | 'AWAY' | 'OFFLINE';

export interface PresenceSnapshot {
  userId: string;
  status: UserPresenceStatus;
  lastSeenAt: string;
  activeConversationId: string | null;
  connectedSockets: number;
}

interface PresenceDbClient {
  userPresence: {
    upsert: (args: Record<string, unknown>) => Promise<unknown>;
  };
}

@Injectable()
export class PresenceService {
  private readonly logger = new Logger(PresenceService.name);
  private readonly socketSets = new Map<string, Set<string>>();
  private readonly snapshots = new Map<string, PresenceSnapshot>();
  private readonly typingMap = new Map<string, Map<string, number>>();

  constructor(
    @Optional() private readonly redis?: RedisService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async onSocketConnected(
    userId: string,
    socketId: string,
    activeConversationId: string | null = null,
  ): Promise<PresenceSnapshot> {
    let sockets = this.socketSets.get(userId);
    if (!sockets) {
      sockets = new Set<string>();
      this.socketSets.set(userId, sockets);
    }
    sockets.add(socketId);

    const snapshot: PresenceSnapshot = {
      userId,
      status: 'ONLINE',
      lastSeenAt: new Date().toISOString(),
      activeConversationId:
        activeConversationId ??
        this.snapshots.get(userId)?.activeConversationId ??
        null,
      connectedSockets: sockets.size,
    };
    this.snapshots.set(userId, snapshot);
    await this.persistPresence(snapshot);
    return snapshot;
  }

  async onSocketDisconnected(
    userId: string,
    socketId: string,
  ): Promise<PresenceSnapshot> {
    const sockets = this.socketSets.get(userId);
    if (sockets) {
      sockets.delete(socketId);
      if (sockets.size === 0) {
        this.socketSets.delete(userId);
      }
    }

    const remaining = sockets?.size ?? 0;
    const prev = this.snapshots.get(userId);
    const snapshot: PresenceSnapshot = {
      userId,
      status: remaining > 0 ? 'ONLINE' : 'OFFLINE',
      lastSeenAt: new Date().toISOString(),
      activeConversationId: remaining > 0 ? (prev?.activeConversationId ?? null) : null,
      connectedSockets: remaining,
    };
    this.snapshots.set(userId, snapshot);
    await this.persistPresence(snapshot);
    return snapshot;
  }

  async heartbeat(
    userId: string,
    activeConversationId?: string | null,
  ): Promise<PresenceSnapshot> {
    const existing = this.snapshots.get(userId);
    const connectedSockets = this.socketSets.get(userId)?.size ?? 0;
    const snapshot: PresenceSnapshot = {
      userId,
      status: connectedSockets > 0 ? 'ONLINE' : 'OFFLINE',
      lastSeenAt: new Date().toISOString(),
      activeConversationId:
        activeConversationId !== undefined
          ? activeConversationId
          : (existing?.activeConversationId ?? null),
      connectedSockets,
    };
    this.snapshots.set(userId, snapshot);
    await this.persistPresence(snapshot);
    return snapshot;
  }

  async getPresence(userId: string): Promise<PresenceSnapshot> {
    const cached = this.snapshots.get(userId);
    if (cached) return cached;

    const raw = await this.redis?.get(`presence:user:${userId}`);
    if (raw) {
      try {
        return JSON.parse(raw) as PresenceSnapshot;
      } catch {
        // ignore malformed cache
      }
    }

    return {
      userId,
      status: 'OFFLINE',
      lastSeenAt: new Date(0).toISOString(),
      activeConversationId: null,
      connectedSockets: 0,
    };
  }

  isViewingConversation(userId: string, conversationId: string): boolean {
    const snap = this.snapshots.get(userId);
    return (
      snap?.status === 'ONLINE' &&
      snap.activeConversationId === conversationId &&
      snap.connectedSockets > 0
    );
  }

  setTyping(conversationId: string, userId: string, isTyping: boolean): void {
    let convMap = this.typingMap.get(conversationId);
    if (!convMap) {
      convMap = new Map<string, number>();
      this.typingMap.set(conversationId, convMap);
    }
    if (isTyping) {
      convMap.set(userId, Date.now() + 6000);
    } else {
      convMap.delete(userId);
    }
  }

  getTotalConnectedSockets(): number {
    let total = 0;
    for (const set of this.socketSets.values()) {
      total += set.size;
    }
    return total;
  }

  private async persistPresence(snapshot: PresenceSnapshot): Promise<void> {
    try {
      await this.redis?.set(
        `presence:user:${snapshot.userId}`,
        JSON.stringify(snapshot),
        120,
      );
    } catch (err) {
      this.logger.warn(`Failed to write Redis presence: ${(err as Error).message}`);
    }

    if (!this.prisma) return;
    try {
      const db = this.prisma as unknown as PresenceDbClient;
      await db.userPresence.upsert({
        where: { userId: snapshot.userId },
        create: {
          userId: snapshot.userId,
          status: snapshot.status,
          lastSeenAt: new Date(snapshot.lastSeenAt),
          activeConversationId: snapshot.activeConversationId,
        },
        update: {
          status: snapshot.status,
          lastSeenAt: new Date(snapshot.lastSeenAt),
          activeConversationId: snapshot.activeConversationId,
        },
      });
    } catch {
      // Non-fatal if DB is temporarily unreachable
    }
  }
}
