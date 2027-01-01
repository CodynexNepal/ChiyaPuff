import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Module,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CircleRsvpStatus, NotificationType } from '@prisma/client';
import { IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

export class CreateCircleDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  topic!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  area!: string;

  @IsDateString()
  scheduledAt!: string;

  @IsOptional()
  @IsInt()
  @Min(4)
  @Max(8)
  maxMembers?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

@ApiTags('Chiya Circles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('circles')
export class CirclesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateCircleDto) {
    const scheduled = new Date(dto.scheduledAt);
    if (scheduled <= new Date()) {
      throw new BadRequestException({ code: 'INVALID_DATE', message: 'Circle must be scheduled in the future' });
    }
    return this.prisma.chiyaCircle.create({
      data: {
        hostId: user.id,
        title: dto.title.trim(),
        topic: dto.topic.trim(),
        area: dto.area.trim(),
        scheduledAt: scheduled,
        maxMembers: dto.maxMembers ?? 6,
        description: dto.description?.trim(),
        members: {
          create: { userId: user.id, status: CircleRsvpStatus.CONFIRMED },
        },
      },
      include: {
        host: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true } } } },
        members: true,
      },
    });
  }

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const circles = await this.prisma.chiyaCircle.findMany({
      where: { scheduledAt: { gte: new Date(Date.now() - 2 * 60 * 60 * 1000) } },
      orderBy: { scheduledAt: 'asc' },
      take: 30,
      include: {
        host: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true } } } },
        members: {
          where: { status: { in: [CircleRsvpStatus.CONFIRMED, CircleRsvpStatus.WAITLIST] } },
          select: { userId: true, status: true },
        },
      },
    });

    return circles.map((c) => {
      const confirmedCount = c.members.filter((m) => m.status === CircleRsvpStatus.CONFIRMED).length;
      const waitlistCount = c.members.filter((m) => m.status === CircleRsvpStatus.WAITLIST).length;
      const myRsvp = c.members.find((m) => m.userId === user.id)?.status ?? null;
      return {
        id: c.id,
        hostId: c.hostId,
        host: c.host,
        title: c.title,
        topic: c.topic,
        area: c.area,
        scheduledAt: c.scheduledAt,
        maxMembers: c.maxMembers,
        description: c.description,
        confirmedCount,
        waitlistCount,
        myRsvp,
      };
    });
  }

  @Post(':id/rsvp')
  async rsvp(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const circle = await this.prisma.chiyaCircle.findUnique({
      where: { id },
      include: { members: { where: { status: CircleRsvpStatus.CONFIRMED } } },
    });
    if (!circle) throw new NotFoundException({ code: 'CIRCLE_NOT_FOUND', message: 'Circle not found' });

    const nextStatus =
      circle.members.length < circle.maxMembers
        ? CircleRsvpStatus.CONFIRMED
        : CircleRsvpStatus.WAITLIST;

    const membership = await this.prisma.chiyaCircleMember.upsert({
      where: { circleId_userId: { circleId: id, userId: user.id } },
      create: { circleId: id, userId: user.id, status: nextStatus },
      update: { status: nextStatus },
    });

    if (circle.hostId !== user.id) {
      await this.notifications.createNotification({
        userId: circle.hostId,
        type: NotificationType.MEETUP_CONFIRMED,
        title: nextStatus === CircleRsvpStatus.CONFIRMED ? 'New Circle RSVP' : 'New Circle Waitlist',
        body: `Someone ${nextStatus === CircleRsvpStatus.CONFIRMED ? 'confirmed a seat' : 'joined the waitlist'} for "${circle.title}".`,
        data: { circleId: id },
      });
    }

    return membership;
  }

  @Delete(':id/rsvp')
  async cancelRsvp(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const existing = await this.prisma.chiyaCircleMember.findUnique({
      where: { circleId_userId: { circleId: id, userId: user.id } },
    });
    if (!existing) return { cancelled: true };

    const promoted = await this.prisma.$transaction(async (tx) => {
      await tx.chiyaCircleMember.delete({
        where: { circleId_userId: { circleId: id, userId: user.id } },
      });
      if (existing.status === CircleRsvpStatus.CONFIRMED) {
        const nextWaitlisted = await tx.chiyaCircleMember.findFirst({
          where: { circleId: id, status: CircleRsvpStatus.WAITLIST },
          orderBy: { joinedAt: 'asc' },
        });
        if (nextWaitlisted) {
          await tx.chiyaCircleMember.update({
            where: { id: nextWaitlisted.id },
            data: { status: CircleRsvpStatus.CONFIRMED },
          });
          return nextWaitlisted.userId;
        }
      }
      return null;
    });

    if (promoted) {
      const circle = await this.prisma.chiyaCircle.findUnique({ where: { id } });
      await this.notifications.createNotification({
        userId: promoted,
        type: NotificationType.MEETUP_CONFIRMED,
        title: 'Circle Seat Confirmed',
        body: `A seat opened up and you are confirmed for "${circle?.title || 'Tea Circle'}".`,
        data: { circleId: id },
      });
    }

    return { cancelled: true };
  }
}

@Module({
  controllers: [CirclesController],
})
export class CirclesModule {}
