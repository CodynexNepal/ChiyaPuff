import { Body, Controller, Delete, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReactionType, TargetType } from '@prisma/client';
import { IsEnum, IsUUID } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeService } from '../../events/realtime.service';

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
