import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProblemStatus, ReactionType, StoryVisibility, TargetType } from '@prisma/client';
import { IsIn, IsOptional } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma.service';

export class FeedQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['chronological', 'interests', 'following'])
  tab?: 'chronological' | 'interests' | 'following' = 'chronological';
}

@ApiTags('Feed')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('feed')
export class FeedController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getFeed(@CurrentUser() user: AuthUser, @Query() query: FeedQueryDto) {
    const blocked = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: user.id }, { blockedId: user.id }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedIds = new Set<string>();
    blocked.forEach((b) => {
      blockedIds.add(b.blockerId);
      blockedIds.add(b.blockedId);
    });

    let followingIds: string[] | undefined;
    if (query.tab === 'following') {
      const follows = await this.prisma.follow.findMany({
        where: { followerId: user.id },
        select: { followingId: true },
      });
      followingIds = follows.map((f) => f.followingId);
    }

    const [stories, problems] = await Promise.all([
      this.prisma.guffStory.findMany({
        where: {
          visibility: StoryVisibility.PUBLIC,
          authorId: {
            notIn: [...blockedIds],
            ...(followingIds ? { in: followingIds } : {}),
          },
        },
        take: query.limit,
        orderBy: { publishedAt: 'desc' },
        include: {
          author: { select: { id: true, isVerifiedProfile: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          media: { orderBy: { sortOrder: 'asc' } },
        },
      }),
      this.prisma.problem.findMany({
        where: {
          status: { in: [ProblemStatus.OPEN, ProblemStatus.IN_DISCUSSION] },
          authorId: {
            notIn: [...blockedIds],
            ...(followingIds ? { in: followingIds } : {}),
          },
        },
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          author: { select: { id: true, isVerifiedProfile: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          category: true,
          _count: { select: { interests: true, comments: true } },
        },
      }),
    ]);

    const storyIds = stories.map((s) => s.id);
    const problemIds = problems.map((p) => p.id);

    const reactions = await this.prisma.reaction.findMany({
      where: {
        OR: [
          { targetType: TargetType.STORY, targetId: { in: storyIds } },
          { targetType: TargetType.PROBLEM, targetId: { in: problemIds } },
        ],
      },
    });

    const reactionStats = (targetType: TargetType, targetId: string) => {
      const relevant = reactions.filter((r) => r.targetType === targetType && r.targetId === targetId);
      const likes = relevant.filter((r) => r.type === ReactionType.LIKE).length;
      const dislikes = relevant.filter((r) => r.type === ReactionType.DISLIKE).length;
      const myReaction = relevant.find((r) => r.userId === user.id)?.type ?? null;
      return { likes, dislikes, myReaction };
    };

    const feedItems = [
      ...stories.map((s) => ({
        itemType: 'STORY' as const,
        id: s.id,
        createdAt: s.publishedAt ?? s.createdAt,
        payload: s,
        reactions: reactionStats(TargetType.STORY, s.id),
      })),
      ...problems.map((p) => ({
        itemType: 'PROBLEM' as const,
        id: p.id,
        createdAt: p.createdAt,
        payload: p,
        reactions: reactionStats(TargetType.PROBLEM, p.id),
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const start = (query.page - 1) * query.limit;
    const paged = feedItems.slice(start, start + query.limit);

    return {
      items: paged,
      meta: {
        ...buildPaginationMeta(query.page, query.limit, feedItems.length),
        ...(followingIds !== undefined ? { followingCount: followingIds.length } : {}),
      },
    };
  }
}
