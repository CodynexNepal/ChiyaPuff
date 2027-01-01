import { Body, Controller, Delete, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationType, ReactionType, TargetType } from '@prisma/client';
import { IsEnum, IsUUID } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeService } from '../../events/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';

export class UpsertReactionDto {
  @IsEnum(TargetType)
  targetType!: TargetType;

  @IsUUID()
  targetId!: string;

  @IsEnum(ReactionType)
  type!: ReactionType;
}

export class RemoveReactionDto {
  @IsEnum(TargetType)
  targetType!: TargetType;

  @IsUUID()
  targetId!: string;
}

@ApiTags('Reactions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reactions')
export class ReactionsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
  ) {}

  @Put()
  async upsert(@CurrentUser() user: AuthUser, @Body() dto: UpsertReactionDto) {
    const reaction = await this.prisma.reaction.upsert({
      where: {
        userId_targetType_targetId: {
          userId: user.id,
          targetType: dto.targetType,
          targetId: dto.targetId,
        },
      },
      create: {
        userId: user.id,
        targetType: dto.targetType,
        targetId: dto.targetId,
        type: dto.type,
      },
      update: { type: dto.type },
    });

    const [likes, dislikes] = await this.prisma.$transaction([
      this.prisma.reaction.count({
        where: { targetType: dto.targetType, targetId: dto.targetId, type: ReactionType.LIKE },
      }),
      this.prisma.reaction.count({
        where: { targetType: dto.targetType, targetId: dto.targetId, type: ReactionType.DISLIKE },
      }),
    ]);

    if (dto.type === ReactionType.LIKE) {
      if (dto.targetType === TargetType.STORY) {
        const story = await this.prisma.guffStory.findUnique({
          where: { id: dto.targetId },
          select: { authorId: true, title: true },
        });
        if (story && story.authorId !== user.id) {
          await this.notifications.createNotification({
            userId: story.authorId,
            type: NotificationType.STORY_REACTION,
            title: 'Story Liked',
            body: `Someone liked your Tea Story "${story.title}".`,
            data: { targetType: dto.targetType, targetId: dto.targetId },
          });
        }
      } else {
        const problem = await this.prisma.problem.findUnique({
          where: { id: dto.targetId },
          select: { authorId: true, title: true },
        });
        if (problem && problem.authorId !== user.id) {
          await this.notifications.createNotification({
            userId: problem.authorId,
            type: NotificationType.PROBLEM_ACTIVITY,
            title: 'Challenge Liked',
            body: `Someone liked "${problem.title}".`,
            data: { targetType: dto.targetType, targetId: dto.targetId },
          });
        }
      }
    }

    this.realtime.emit({ topic: 'feed' });
    return { reaction, counts: { likes, dislikes } };
  }

  @Delete()
  async remove(@CurrentUser() user: AuthUser, @Body() dto: RemoveReactionDto) {
    await this.prisma.reaction.deleteMany({
      where: {
        userId: user.id,
        targetType: dto.targetType,
        targetId: dto.targetId,
      },
    });
    return { removed: true };
  }
}
