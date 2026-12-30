import { ForbiddenException } from '@nestjs/common';
import { AuditService } from '../src/common/services/audit.service';
import { PrismaService } from '../src/database/prisma.service';
import { DevicesService } from '../src/modules/messaging/devices/devices.service';
import { DevicePlatformDto } from '../src/modules/messaging/devices/dto/devices.dto';

describe('DevicesService', () => {
  const makeService = () => {
    const prismaMock = {
      device: {
        upsert: jest.fn().mockResolvedValue({
          id: 'dev-1',
          userId: 'u-1',
          deviceIdentifier: 'pixel-8',
          name: 'Pixel 8',
          platform: 'ANDROID',
          appVersion: '1.0.0',
          lastIp: '127.0.0.1',
          lastSeenAt: new Date(),
          revokedAt: null,
          createdAt: new Date(),
        }),
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({ id: 'dev-1' }),
      },
      userSession: {
        create: jest.fn().mockResolvedValue({
          id: 'sess-1',
          userId: 'u-1',
          deviceId: 'dev-1',
          ipAddress: '127.0.0.1',
          userAgent: 'Expo',
          expiresAt: new Date(Date.now() + 86400000),
          revokedAt: null,
          lastUsedAt: new Date(),
          createdAt: new Date(),
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      pushToken: {
        upsert: jest.fn().mockResolvedValue({ id: 'pt-1', token: 'fcm-tok' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const auditMock = {
      log: jest.fn().mockResolvedValue(undefined),
    };
    return {
      service: new DevicesService(
        prismaMock as unknown as PrismaService,
        auditMock as unknown as AuditService,
      ),
      prismaMock,
      auditMock,
    };
  };

  it('registers device, binds push token, and creates session', async () => {
    const { service, prismaMock, auditMock } = makeService();
    const result = await service.registerDevice(
      'u-1',
      {
        deviceIdentifier: 'pixel-8',
        name: 'Pixel 8',
        platform: DevicePlatformDto.ANDROID,
        pushToken: 'fcm-tok',
      },
      '127.0.0.1',
      'Expo',
    );

    expect(result.device.id).toBe('dev-1');
    expect(result.session.id).toBe('sess-1');
    expect(prismaMock.pushToken.upsert).toHaveBeenCalledTimes(1);
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEVICE_REGISTERED', actorId: 'u-1' }),
    );
  });

  it('blocks revoking another user device', async () => {
    const { service, prismaMock } = makeService();
    prismaMock.device.findUnique.mockResolvedValue({
      id: 'dev-2',
      userId: 'u-other',
    });

    await expect(service.revokeDevice('u-1', 'dev-2')).rejects.toThrow(
      ForbiddenException,
    );
  });
});
