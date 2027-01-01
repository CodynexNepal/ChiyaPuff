import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BuildRoomRole, BuildRoomStatus, NotificationType, ReputationEventType } from '@prisma/client';
import { IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

export class CreateRoomDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  goal!: string;

  @IsOptional()
  @IsUUID()
  problemId?: string;

  @IsOptional()
  @IsUUID()
  meetupId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  links?: string[];
}

export class AddRoomMemberDto {
  @IsUUID()
  userId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  roleLabel?: string;
}

export class CreateRoomTaskDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsUUID()
  assigneeId?: string;
}

export class ToggleRoomTaskDto {
  @IsBoolean()
  isDone!: boolean;
}

export class CreateRoomUpdateDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  content!: string;
}

@ApiTags('Build Rooms')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('rooms')
export class RoomsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateRoomDto) {
    return this.prisma.buildRoom.create({
      data: {
        ownerId: user.id,
        title: dto.title.trim(),
        goal: dto.goal.trim(),
        problemId: dto.problemId,
        meetupId: dto.meetupId,
        links: dto.links ?? [],
        members: {
          create: { userId: user.id, role: BuildRoomRole.OWNER, roleLabel: 'Founder' },
        },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true } } } },
          },
        },
        tasks: true,
        updates: true,
      },
    });
  }

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    return this.prisma.buildRoom.findMany({
      where: { members: { some: { userId: user.id } } },
      orderBy: { updatedAt: 'desc' },
      include: {
        members: {
          include: {
            user: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true } } } },
          },
        },
        tasks: { orderBy: { createdAt: 'asc' } },
        updates: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            author: { select: { id: true, profile: { select: { fullName: true } } } },
          },
        },
      },
    });
  }

  private async assertMember(roomId: string, userId: string) {
    const member = await this.prisma.buildRoomMember.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });
    if (!member) {
      throw new ForbiddenException({ code: 'NOT_ROOM_MEMBER', message: 'Invite-only Build Room' });
    }
    return member;
  }

  @Post(':id/members')
  async addMember(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: AddRoomMemberDto,
  ) {
    const requester = await this.assertMember(id, user.id);
    if (requester.role !== BuildRoomRole.OWNER) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the room owner can invite members' });
    }
    const room = await this.prisma.buildRoom.findUnique({ where: { id } });
    if (!room) throw new NotFoundException({ code: 'ROOM_NOT_FOUND', message: 'Build Room not found' });

    const member = await this.prisma.buildRoomMember.upsert({
      where: { roomId_userId: { roomId: id, userId: dto.userId } },
      create: {
        roomId: id,
        userId: dto.userId,
        role: BuildRoomRole.MEMBER,
        roleLabel: dto.roleLabel?.trim() || 'Builder',
      },
      update: { roleLabel: dto.roleLabel?.trim() || 'Builder' },
    });

    if (dto.userId !== user.id) {
      await this.notifications.createNotification({
        userId: dto.userId,
        type: NotificationType.PROBLEM_ACTIVITY,
        title: 'Build Room Invitation',
        body: `You were invited to join "${room.title}" in Build Together.`,
        data: { roomId: id },
      });
    }

    return member;
  }

  @Delete(':id/members/:memberId')
  async removeMember(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('memberId') memberId: string,
  ) {
    const requester = await this.assertMember(id, user.id);
    if (memberId !== user.id && requester.role !== BuildRoomRole.OWNER) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only owner can remove another member' });
    }
    if (memberId === user.id && requester.role === BuildRoomRole.OWNER) {
      throw new BadRequestException({ code: 'OWNER_CANNOT_LEAVE', message: 'Room owner cannot leave' });
    }
    await this.prisma.buildRoomMember.delete({
      where: { roomId_userId: { roomId: id, userId: memberId } },
    });
    return { removed: true };
  }

  @Post(':id/tasks')
  async addTask(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateRoomTaskDto,
  ) {
    await this.assertMember(id, user.id);
    return this.prisma.buildRoomTask.create({
      data: { roomId: id, title: dto.title.trim(), assigneeId: dto.assigneeId },
    });
  }

  @Patch(':id/tasks/:taskId')
  async toggleTask(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('taskId') taskId: string,
    @Body() dto: ToggleRoomTaskDto,
  ) {
    await this.assertMember(id, user.id);
    return this.prisma.buildRoomTask.update({
      where: { id: taskId },
      data: { isDone: dto.isDone },
    });
  }

  @Post(':id/updates')
  async addUpdate(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateRoomUpdateDto,
  ) {
    await this.assertMember(id, user.id);
    const update = await this.prisma.buildRoomUpdate.create({
      data: { roomId: id, authorId: user.id, content: dto.content.trim() },
      include: { author: { select: { id: true, profile: { select: { fullName: true } } } } },
    });
    const room = await this.prisma.buildRoom.findUnique({
      where: { id },
      include: { members: { select: { userId: true } } },
    });
    if (room) {
      for (const m of room.members) {
        if (m.userId !== user.id) {
          await this.notifications.createNotification({
            userId: m.userId,
            type: NotificationType.PROBLEM_ACTIVITY,
            title: `Update in ${room.title}`,
            body: dto.content.trim().slice(0, 140),
            data: { roomId: id },
          });
        }
      }
    }
    return update;
  }

  @Post(':id/ship')
  async markShipped(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const room = await this.prisma.buildRoom.findUnique({
      where: { id },
      include: { members: true },
    });
    if (!room) throw new NotFoundException({ code: 'ROOM_NOT_FOUND', message: 'Build Room not found' });
    if (room.ownerId !== user.id) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the room owner can mark shipped' });
    }

    const shipped = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.buildRoom.update({
        where: { id },
        data: { status: BuildRoomStatus.SHIPPED, shippedAt: new Date() },
      });
      for (const m of room.members) {
        await tx.reputationEvent.upsert({
          where: {
            userId_type_sourceId: {
              userId: m.userId,
              type: ReputationEventType.PROJECT_SHIPPED,
              sourceId: id,
            },
          },
          create: {
            userId: m.userId,
            type: ReputationEventType.PROJECT_SHIPPED,
            evidence: `Shipped "${room.title}" in Build Together`,
            sourceId: id,
          },
          update: {},
        });
      }
      return updated;
    });

    for (const m of room.members) {
      if (m.userId !== user.id) {
        await this.notifications.createNotification({
          userId: m.userId,
          type: NotificationType.PROBLEM_ACTIVITY,
          title: 'Project Shipped!',
          body: `"${room.title}" was marked as shipped.`,
          data: { roomId: id },
        });
      }
    }

    return shipped;
  }
}

@Module({
  controllers: [RoomsController],
})
export class RoomsModule {}
