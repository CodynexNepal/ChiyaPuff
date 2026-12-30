import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { AuditService } from '../../../common/services/audit.service';
import { PrismaService } from '../../../database/prisma.service';
import { RegisterDeviceDto } from './dto/devices.dto';

export interface DeviceRecord {
  id: string;
  userId: string;
  deviceIdentifier: string;
  name: string | null;
  platform: string;
  appVersion: string | null;
  lastIp: string | null;
  lastSeenAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  deviceId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date;
  createdAt: Date;
  device?: { id: string; name: string | null; platform: string; deviceIdentifier: string } | null;
}

interface DevicePrismaClient {
  device: {
    upsert: (args: Record<string, unknown>) => Promise<DeviceRecord>;
    findMany: (args: Record<string, unknown>) => Promise<DeviceRecord[]>;
    findUnique: (args: Record<string, unknown>) => Promise<DeviceRecord | null>;
    update: (args: Record<string, unknown>) => Promise<DeviceRecord>;
    updateMany: (args: Record<string, unknown>) => Promise<{ count: number }>;
  };
  userSession: {
    create: (args: Record<string, unknown>) => Promise<SessionRecord>;
    findMany: (args: Record<string, unknown>) => Promise<SessionRecord[]>;
    findUnique: (args: Record<string, unknown>) => Promise<SessionRecord | null>;
    update: (args: Record<string, unknown>) => Promise<SessionRecord>;
    updateMany: (args: Record<string, unknown>) => Promise<{ count: number }>;
  };
  pushToken: {
    upsert: (args: Record<string, unknown>) => Promise<{ id: string; token: string }>;
    updateMany: (args: Record<string, unknown>) => Promise<{ count: number }>;
  };
}

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private get db(): DevicePrismaClient {
    return this.prisma as unknown as DevicePrismaClient;
  }

  async registerDevice(
    userId: string,
    dto: RegisterDeviceDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const now = new Date();
    const device = await this.db.device.upsert({
      where: {
        userId_deviceIdentifier: {
          userId,
          deviceIdentifier: dto.deviceIdentifier.trim(),
        },
      },
      create: {
        userId,
        deviceIdentifier: dto.deviceIdentifier.trim(),
        name: dto.name?.trim() || null,
        platform: dto.platform,
        appVersion: dto.appVersion?.trim() || null,
        lastIp: ipAddress || null,
        lastSeenAt: now,
      },
      update: {
        name: dto.name?.trim() || undefined,
        platform: dto.platform,
        appVersion: dto.appVersion?.trim() || undefined,
        lastIp: ipAddress || undefined,
        lastSeenAt: now,
        revokedAt: null,
      },
    });

    if (dto.pushToken?.trim()) {
      await this.db.pushToken.upsert({
        where: { token: dto.pushToken.trim() },
        create: {
          userId,
          deviceId: device.id,
          token: dto.pushToken.trim(),
          provider: dto.pushProvider ?? (dto.platform === 'IOS' ? 'APNS' : 'FCM'),
          isActive: true,
        },
        update: {
          userId,
          deviceId: device.id,
          provider: dto.pushProvider ?? (dto.platform === 'IOS' ? 'APNS' : 'FCM'),
          isActive: true,
        },
      });
    }

    const sessionSecret = createHash('sha256').update(randomUUID()).digest('hex');
    const session = await this.db.userSession.create({
      data: {
        userId,
        deviceId: device.id,
        refreshTokenHash: sessionSecret,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
        expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
      },
      select: {
        id: true,
        userId: true,
        deviceId: true,
        ipAddress: true,
        userAgent: true,
        expiresAt: true,
        revokedAt: true,
        lastUsedAt: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      actorId: userId,
      action: 'DEVICE_REGISTERED',
      entityType: 'DEVICE',
      entityId: device.id,
      ipAddress,
      userAgent,
      metadata: { platform: dto.platform, deviceIdentifier: dto.deviceIdentifier },
    });

    return { device, session };
  }

  async listDevices(userId: string) {
    return this.db.device.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastSeenAt: 'desc' },
    });
  }

  async listSessions(userId: string) {
    return this.db.userSession.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        userId: true,
        deviceId: true,
        ipAddress: true,
        userAgent: true,
        expiresAt: true,
        revokedAt: true,
        lastUsedAt: true,
        createdAt: true,
        device: {
          select: {
            id: true,
            name: true,
            platform: true,
            deviceIdentifier: true,
          },
        },
      },
      orderBy: { lastUsedAt: 'desc' },
    });
  }

  async revokeDevice(userId: string, deviceId: string) {
    const device = await this.db.device.findUnique({ where: { id: deviceId } });
    if (!device) {
      throw new NotFoundException({ code: 'DEVICE_NOT_FOUND', message: 'Device not found' });
    }
    if (device.userId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Cannot revoke another user device' });
    }

    const now = new Date();
    await this.db.device.update({
      where: { id: deviceId },
      data: { revokedAt: now },
    });
    await this.db.userSession.updateMany({
      where: { userId, deviceId, revokedAt: null },
      data: { revokedAt: now },
    });
    await this.db.pushToken.updateMany({
      where: { userId, deviceId, isActive: true },
      data: { isActive: false },
    });

    await this.audit.log({
      actorId: userId,
      action: 'DEVICE_REVOKED',
      entityType: 'DEVICE',
      entityId: deviceId,
    });

    return { revoked: true, deviceId };
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.db.userSession.findUnique({ where: { id: sessionId } });
    if (!session) {
      throw new NotFoundException({ code: 'SESSION_NOT_FOUND', message: 'Session not found' });
    }
    if (session.userId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Cannot revoke another user session' });
    }

    await this.db.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    await this.audit.log({
      actorId: userId,
      action: 'SESSION_REVOKED',
      entityType: 'USER_SESSION',
      entityId: sessionId,
    });

    return { revoked: true, sessionId };
  }

  async revokeOtherSessions(userId: string, currentDeviceId?: string) {
    const now = new Date();
    const res = await this.db.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(currentDeviceId ? { deviceId: { not: currentDeviceId } } : {}),
      },
      data: { revokedAt: now },
    });

    await this.audit.log({
      actorId: userId,
      action: 'OTHER_SESSIONS_REVOKED',
      entityType: 'USER',
      entityId: userId,
      metadata: { count: res.count, currentDeviceId: currentDeviceId ?? null },
    });

    return { revokedCount: res.count };
  }
}
