import { Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationType, TargetType } from '@prisma/client';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeService } from '../../events/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';

export class CreateCommentDto {
  @IsEnum(TargetType)
  targetType!: TargetType;

  @IsUUID()
  targetId!: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content!: string;
}

export class ListCommentsQueryDto {
  @IsEnum(TargetType)
  targetType!: TargetType;

  @IsUUID()
  targetId!: string;
}

export class UpdateCommentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content!: string;
}

@ApiTags('Comments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('comments')
export class CommentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateCommentDto) {
    const comment = await this.prisma.comment.create({
      data: {
        authorId: user.id,
        targetType: dto.targetType,
        targetId: dto.targetId,
        parentId: dto.parentId,
        content: dto.content.trim(),
      },
      include: {
        author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
      },
    });

    if (dto.parentId) {
      const parent = await this.prisma.comment.findUnique({ where: { id: dto.parentId } });
      if (parent && parent.authorId !== user.id) {
        await this.notifications.createNotification({
          userId: parent.authorId,
          type: NotificationType.COMMENT_REPLY,
          title: 'New Reply',
          body: 'Someone replied to your comment.',
          data: { targetType: dto.targetType, targetId: dto.targetId, commentId: comment.id },
        });
      }
    }

    this.realtime.emit({ topic: 'feed' });
    return comment;
  }

  @Get()
  async list(@Query() query: ListCommentsQueryDto) {
    return this.prisma.comment.findMany({
      where: {
        targetType: query.targetType,
        targetId: query.targetId,
        parentId: null,
        isDeleted: false,
      },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
        replies: {
          where: { isDeleted: false },
          orderBy: { createdAt: 'asc' },
          include: {
            author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          },
        },
      },
    });
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCommentDto,
  ) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment || comment.isDeleted) {
      throw new NotFoundException({ code: 'COMMENT_NOT_FOUND', message: 'Comment not found' });
    }
    if (comment.authorId !== user.id) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Cannot edit another user comment' });
    }
    const updated = await this.prisma.comment.update({
      where: { id },
      data: { content: dto.content.trim() },
      include: {
        author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
      },
    });
    this.realtime.emit({ topic: 'feed' });
    return updated;
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) throw new NotFoundException({ code: 'COMMENT_NOT_FOUND', message: 'Comment not found' });
    if (comment.authorId !== user.id) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Cannot delete another user comment' });
    }
    await this.prisma.comment.update({
      where: { id },
      data: { isDeleted: true, content: '[deleted]' },
    });
    return { deleted: true };
  }
}
