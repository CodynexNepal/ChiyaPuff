import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../../common/services/audit.service';
import { UpdatePrivacyDto } from './dto/users.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async updatePrivacy(userId: string, dto: UpdatePrivacyDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        privacyVisibility: dto.privacyVisibility,
        showLocationInDiscover: dto.showLocationInDiscover,
      },
      select: {
        id: true,
        privacyVisibility: true,
        showLocationInDiscover: true,
      },
    });
  }

  async deleteAccount(userId: string) {
    const anonymizedEmail = `deleted_${userId}@deleted.chiyaguff.local`;
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          email: anonymizedEmail,
          status: AccountStatus.DELETED,
          deletedAt: new Date(),
          refreshTokenHash: null,
          pushToken: null,
        },
      });
      await tx.userProfile.updateMany({
        where: { userId },
        data: {
          fullName: 'Deleted User',
          avatarUrl: null,
          bio: null,
          latitudeApprox: null,
          longitudeApprox: null,
        },
      });
    });

    await this.audit.log({
      actorId: userId,
      action: 'USER_ACCOUNT_DELETED',
      entityType: 'USER',
      entityId: userId,
    });

    return { deleted: true };
  }

  async blockUser(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) {
      throw new BadRequestException({
        code: 'CANNOT_BLOCK_SELF',
        message: 'You cannot block yourself',
      });
    }
    const target = await this.prisma.user.findUnique({ where: { id: blockedId } });
    if (!target) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.block.upsert({
        where: { blockerId_blockedId: { blockerId, blockedId } },
        create: { blockerId, blockedId },
        update: {},
      });
      await tx.follow.deleteMany({
        where: {
          OR: [
            { followerId: blockerId, followingId: blockedId },
            { followerId: blockedId, followingId: blockerId },
          ],
        },
      });
    });

    return { blocked: true, blockedId };
  }

  async unblockUser(blockerId: string, blockedId: string) {
    await this.prisma.block.deleteMany({
      where: { blockerId, blockedId },
    });
    return { unblocked: true, blockedId };
  }

  async listBlockedUsers(blockerId: string) {
    const blocks = await this.prisma.block.findMany({
      where: { blockerId },
      include: {
        blocked: {
          select: {
            id: true,
            profile: { select: { fullName: true, avatarUrl: true, profession: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return blocks.map((b) => ({
      id: b.blocked.id,
      fullName: b.blocked.profile?.fullName ?? 'User',
      avatarUrl: b.blocked.profile?.avatarUrl ?? null,
      profession: b.blocked.profile?.profession ?? null,
      blockedAt: b.createdAt,
    }));
  }
}
