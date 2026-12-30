import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  ServiceAccount,
} from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { CircuitBreakerRegistry } from '../../common/resilience/circuit-breaker';
import { loadConfig } from '../../config/env.validation';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeService } from '../../events/realtime.service';
import {
  RegisterPushTokenDto,
  UpdateNotificationPreferencesDto,
} from './dto/notifications.dto';

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private firebaseReady = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly breakers: CircuitBreakerRegistry,
  ) {}

  onModuleInit(): void {
    const { firebaseServiceAccountJson } = loadConfig();
    if (getApps().length > 0) {
      this.firebaseReady = true;
      return;
    }
    try {
      if (firebaseServiceAccountJson) {
        const parsed = JSON.parse(firebaseServiceAccountJson) as ServiceAccount;
        initializeApp({
          credential: cert(parsed),
        });
        this.firebaseReady = true;
        this.logger.log('Firebase Admin FCM initialized');
      } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        initializeApp({
          credential: applicationDefault(),
        });
        this.firebaseReady = true;
        this.logger.log('Firebase Admin FCM initialized via GOOGLE_APPLICATION_CREDENTIALS');
      }
    } catch (err) {
      this.logger.warn(`Firebase Admin init skipped: ${(err as Error).message}`);
    }
  }

  async createNotification(params: {
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }) {
    const pref = await this.prisma.notificationPreference.findUnique({
      where: { userId: params.userId },
    });

    const isProposalType = params.type.startsWith('PROPOSAL_');
    const isMeetupType = params.type.startsWith('MEETUP_');
    if (pref) {
      if (!pref.inAppEnabled) return null;
      if (isProposalType && !pref.proposalAlerts) return null;
      if (isMeetupType && !pref.meetupReminders) return null;
      if (!isProposalType && !isMeetupType && !pref.communityActivity) return null;
    }

    const notification = await this.prisma.notification.create({
      data: {
        userId: params.userId,
        type: params.type,
        title: params.title,
        body: params.body,
        data: (params.data ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });

    if (pref?.pushEnabled !== false) {
      await this.sendPushToUsers({
        userIds: [params.userId],
        title: params.title,
        body: params.body,
        data: params.data,
        respectPushPref: false,
      });
    }

    this.realtime.emit({
      topic: 'notifications',
      targetUserIds: [params.userId],
      payload: {
        notificationId: notification.id,
        type: notification.type,
        title: params.title,
        body: params.body,
      },
    });

    return notification;
  }

  async list(userId: string, query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where: { userId },
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where: { userId } }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: { userId, isRead: false },
    });
    return { unreadCount: count };
  }

  async markAsRead(userId: string, notificationId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'NOTIFICATION_NOT_FOUND',
        message: 'Notification not found',
      });
    }
    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true, readAt: new Date() },
    });
    this.realtime.emit({ topic: 'notifications', targetUserIds: [userId] });
    return updated;
  }

  async markAllRead(userId: string) {
    const res = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    this.realtime.emit({ topic: 'notifications', targetUserIds: [userId] });
    return { updated: res.count };
  }

  async getPreferences(userId: string) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  async updatePreferences(userId: string, dto: UpdateNotificationPreferencesDto) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...dto },
      update: dto,
    });
  }

  async registerPushToken(userId: string, dto: RegisterPushTokenDto) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { pushToken: dto.pushToken },
    });
    return { registered: true };
  }

  /**
   * Sends push notifications to all active registered tokens (PushToken table + legacy User.pushToken)
   * for the specified users, respecting NotificationPreference.pushEnabled when enabled.
   */
  async sendPushToUsers(params: {
    userIds: string[];
    title: string;
    body: string;
    data?: Record<string, unknown>;
    respectPushPref?: boolean;
  }): Promise<void> {
    const uniqueUserIds = Array.from(new Set(params.userIds)).filter(Boolean);
    if (uniqueUserIds.length === 0) return;

    let eligibleUserIds = uniqueUserIds;
    if (params.respectPushPref !== false) {
      const disabledPrefs = await this.prisma.notificationPreference.findMany({
        where: { userId: { in: uniqueUserIds }, pushEnabled: false },
        select: { userId: true },
      });
      const disabledSet = new Set(disabledPrefs.map((p) => p.userId));
      eligibleUserIds = uniqueUserIds.filter((id) => !disabledSet.has(id));
      if (eligibleUserIds.length === 0) return;
    }

    const [deviceTokens, legacyUsers] = await Promise.all([
      this.prisma.pushToken.findMany({
        where: { userId: { in: eligibleUserIds }, isActive: true },
        select: { token: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: eligibleUserIds }, pushToken: { not: null } },
        select: { pushToken: true },
      }),
    ]);

    const tokens = new Set<string>();
    for (const row of deviceTokens) {
      if (row.token?.trim()) tokens.add(row.token.trim());
    }
    for (const row of legacyUsers) {
      if (row.pushToken?.trim()) tokens.add(row.pushToken.trim());
    }
    if (tokens.size === 0) return;

    await Promise.allSettled(
      Array.from(tokens).map((token) => {
        if (token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[')) {
          return this.dispatchExpoPush(token, params.title, params.body, params.data);
        }
        if (this.firebaseReady) {
          return this.dispatchFcmPush(token, params.title, params.body, params.data);
        }
        return Promise.resolve();
      }),
    );
  }

  private async dispatchExpoPush(
    to: string,
    title: string,
    body: string,
    data?: Record<string, unknown>,
  ): Promise<void> {
    const breaker = this.breakers.getOrCreate({
      name: 'expo-push',
      failureThreshold: 5,
      resetTimeoutMs: 30000,
      callTimeoutMs: 6000,
    });
    await breaker.execute(
      async () => {
        const res = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to,
            title,
            body,
            data,
            sound: 'default',
            channelId: 'chiya-guff-alerts',
            priority: 'high',
          }),
        });
        if (!res.ok) {
          throw new Error(`Expo push HTTP ${res.status}`);
        }
      },
      (err) => {
        this.logger.warn(`Expo push skipped: ${(err as Error).message}`);
      },
    );
  }

  private async dispatchFcmPush(
    token: string,
    title: string,
    body: string,
    data?: Record<string, unknown>,
  ): Promise<void> {
    const breaker = this.breakers.getOrCreate({
      name: 'firebase-fcm',
      failureThreshold: 5,
      resetTimeoutMs: 30000,
      callTimeoutMs: 6000,
    });
    await breaker.execute(
      async () => {
        const stringData: Record<string, string> = {};
        if (data) {
          for (const [k, v] of Object.entries(data)) {
            if (v !== undefined && v !== null) stringData[k] = String(v);
          }
        }
        await getMessaging().send({
          token,
          notification: { title, body },
          data: stringData,
          android: {
            priority: 'high',
            notification: {
              channelId: 'chiya-guff-alerts',
              sound: 'default',
            },
          },
          apns: {
            payload: {
              aps: { sound: 'default' },
            },
          },
        });
      },
      (err) => {
        this.logger.warn(`Firebase FCM skipped: ${(err as Error).message}`);
      },
    );
  }
}
