import { BadRequestException, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationType } from '@prisma/client';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@ApiTags('Follows')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('follows')
export class FollowsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Post(':userId')
  async follow(@CurrentUser() user: AuthUser, @Param('userId') targetUserId: string) {
    if (user.id === targetUserId) {
      throw new BadRequestException({ code: 'CANNOT_FOLLOW_SELF', message: 'You cannot follow yourself' });
    }
    await this.prisma.follow.upsert({
      where: { followerId_followingId: { followerId: user.id, followingId: targetUserId } },
      create: { followerId: user.id, followingId: targetUserId },
      update: {},
    });
    await this.notifications.createNotification({
      userId: targetUserId,
      type: NotificationType.NEW_FOLLOWER,
      title: 'New Follower',
      body: 'Someone started following your Chiya Guff journey.',
      data: { followerId: user.id },
    });
    return { following: true, targetUserId };
  }

  @Delete(':userId')
  async unfollow(@CurrentUser() user: AuthUser, @Param('userId') targetUserId: string) {
    await this.prisma.follow.deleteMany({
      where: { followerId: user.id, followingId: targetUserId },
    });
    return { following: false, targetUserId };
  }

  @Get(':userId/followers')
  async followers(@Param('userId') userId: string) {
    return this.prisma.follow.findMany({
      where: { followingId: userId },
      include: {
        follower: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get(':userId/following')
  async following(@Param('userId') userId: string) {
    return this.prisma.follow.findMany({
      where: { followerId: userId },
      include: {
        following: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
