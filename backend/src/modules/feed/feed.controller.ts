import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ProblemStatus, ReactionType, StoryVisibility, TargetType } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEnum, IsIn, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma.service';

export class FeedQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['chronological', 'interests', 'following', 'trending'])
  tab?: 'chronological' | 'interests' | 'following' | 'trending' = 'chronological';

  @IsOptional()
  @IsIn(['ALL', 'STORY', 'PROBLEM'])
  type?: 'ALL' | 'STORY' | 'PROBLEM' = 'ALL';

  @IsOptional()
  @IsString()
  q?: string;
}

export class ImpressionItemDto {
  @IsEnum(TargetType)
  targetType!: TargetType;

  @IsUUID()
  targetId!: string;

  @IsUUID()
  authorId!: string;
}

export class RecordImpressionsDto {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ImpressionItemDto)
  items!: ImpressionItemDto[];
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

    const viewerFollows = await this.prisma.follow.findMany({
      where: { followerId: user.id },
      select: { followingId: true },
    });
    const followingSet = new Set(viewerFollows.map((f) => f.followingId));
    const followingIds = query.tab === 'following' ? [...followingSet] : undefined;

    const searchQ = query.q?.trim();
    const fetchStories = query.type !== 'PROBLEM';
    const fetchProblems = query.type !== 'STORY';
    const fetchLimit = Math.max(query.limit * 2, 20);

    const [stories, problems, viewerInterests] = await Promise.all([
      fetchStories
        ? this.prisma.guffStory.findMany({
            where: {
              visibility: StoryVisibility.PUBLIC,
              authorId: {
                notIn: [...blockedIds],
                ...(followingIds ? { in: followingIds } : {}),
              },
              ...(searchQ
                ? {
                    OR: [
                      { title: { contains: searchQ, mode: 'insensitive' } },
                      { summary: { contains: searchQ, mode: 'insensitive' } },
                    ],
                  }
                : {}),
            },
            take: fetchLimit,
            orderBy: { publishedAt: 'desc' },
            include: {
              author: {
                select: {
                  id: true,
                  isVerifiedProfile: true,
                  profile: { select: { fullName: true, avatarUrl: true, profession: true } },
                },
              },
              media: { orderBy: { sortOrder: 'asc' } },
            },
          })
        : Promise.resolve([]),
      fetchProblems
        ? this.prisma.problem.findMany({
            where: {
              status: {
                in: [
                  ProblemStatus.OPEN,
                  ProblemStatus.IN_DISCUSSION,
                  ProblemStatus.EXPLORING,
                  ProblemStatus.TEAM_FORMED,
                ],
              },
              authorId: {
                notIn: [...blockedIds],
                ...(followingIds ? { in: followingIds } : {}),
              },
              ...(searchQ
                ? {
                    OR: [
                      { title: { contains: searchQ, mode: 'insensitive' } },
                      { description: { contains: searchQ, mode: 'insensitive' } },
                    ],
                  }
                : {}),
            },
            take: fetchLimit,
            orderBy: { createdAt: 'desc' },
            include: {
              author: {
                select: {
                  id: true,
                  isVerifiedProfile: true,
                  profile: { select: { fullName: true, avatarUrl: true, profession: true } },
                },
              },
              category: true,
              _count: { select: { interests: true, comments: true } },
            },
          })
        : Promise.resolve([]),
      query.tab === 'interests'
        ? this.prisma.userInterest.findMany({
            where: { userId: user.id },
            select: { name: true },
          })
        : Promise.resolve([]),
    ]);

    const storyIds = stories.map((s) => s.id);
    const problemIds = problems.map((p) => p.id);

    const [reactions, commentGroups] = await Promise.all([
      storyIds.length > 0 || problemIds.length > 0
        ? this.prisma.reaction.findMany({
            where: {
              OR: [
                ...(storyIds.length > 0
                  ? [{ targetType: TargetType.STORY, targetId: { in: storyIds } }]
                  : []),
                ...(problemIds.length > 0
                  ? [{ targetType: TargetType.PROBLEM, targetId: { in: problemIds } }]
                  : []),
              ],
            },
          })
        : Promise.resolve([]),
      storyIds.length > 0 || problemIds.length > 0
        ? this.prisma.comment.groupBy({
            by: ['targetType', 'targetId'],
            where: {
              OR: [
                ...(storyIds.length > 0
                  ? [{ targetType: TargetType.STORY, targetId: { in: storyIds } }]
                  : []),
                ...(problemIds.length > 0
                  ? [{ targetType: TargetType.PROBLEM, targetId: { in: problemIds } }]
                  : []),
              ],
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const commentCountMap = new Map<string, number>();
    for (const grp of commentGroups) {
      commentCountMap.set(`${grp.targetType}:${grp.targetId}`, grp._count._all);
    }

    const reactionStats = (targetType: TargetType, targetId: string) => {
      const relevant = reactions.filter(
        (r) => r.targetType === targetType && r.targetId === targetId,
      );
      const likes = relevant.filter((r) => r.type === ReactionType.LIKE).length;
      const dislikes = relevant.filter((r) => r.type === ReactionType.DISLIKE).length;
      const myReaction = relevant.find((r) => r.userId === user.id)?.type ?? null;
      return { likes, dislikes, myReaction };
    };

    const interestTerms = viewerInterests.map((i) => i.name.trim().toLowerCase()).filter(Boolean);

    const feedItems = [
      ...stories.map((s) => {
        const stats = reactionStats(TargetType.STORY, s.id);
        const commentsCount = commentCountMap.get(`${TargetType.STORY}:${s.id}`) ?? 0;
        const topicMatch =
          interestTerms.length > 0 &&
          (s.discussionTopics ?? []).some((t) =>
            interestTerms.some((term) => t.toLowerCase().includes(term)),
          );
        return {
          itemType: 'STORY' as const,
          id: s.id,
          createdAt: s.publishedAt ?? s.createdAt,
          payload: s,
          reactions: stats,
          commentsCount,
          isFollowingAuthor: followingSet.has(s.authorId),
          _relevanceBoost: topicMatch ? 1 : 0,
        };
      }),
      ...problems.map((p) => {
        const stats = reactionStats(TargetType.PROBLEM, p.id);
        const commentsCount =
          commentCountMap.get(`${TargetType.PROBLEM}:${p.id}`) ?? p._count?.comments ?? 0;
        const skillMatch =
          interestTerms.length > 0 &&
          (p.requiredSkills ?? []).some((sk) =>
            interestTerms.some((term) => sk.toLowerCase().includes(term)),
          );
        return {
          itemType: 'PROBLEM' as const,
          id: p.id,
          createdAt: p.createdAt,
          payload: p,
          reactions: stats,
          commentsCount,
          isFollowingAuthor: followingSet.has(p.authorId),
          _relevanceBoost: skillMatch ? 1 : 0,
        };
      }),
    ];

    if (query.tab === 'trending') {
      feedItems.sort((a, b) => {
        const scoreA = a.reactions.likes * 2 + a.commentsCount * 3 - a.reactions.dislikes;
        const scoreB = b.reactions.likes * 2 + b.commentsCount * 3 - b.reactions.dislikes;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    } else if (query.tab === 'interests') {
      feedItems.sort((a, b) => {
        if (b._relevanceBoost !== a._relevanceBoost) {
          return b._relevanceBoost - a._relevanceBoost;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    } else {
      feedItems.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const start = (query.page - 1) * query.limit;
    const paged = feedItems
      .slice(start, start + query.limit)
      .map(({ _relevanceBoost: _unused, ...rest }) => rest);

    return {
      items: paged,
      meta: {
        ...buildPaginationMeta(query.page, query.limit, feedItems.length),
        ...(followingIds !== undefined ? { followingCount: followingIds.length } : {}),
      },
    };
  }

  @Post('impressions')
  async recordImpressions(
    @CurrentUser() user: AuthUser,
    @Body() dto: RecordImpressionsDto,
  ) {
    const candidates = (dto.items || []).filter((it) => it.authorId !== user.id);
    if (candidates.length === 0) return { recorded: 0 };

    const windowStart = new Date(Date.now() - 6 * 60 * 60 * 1000);
    const existing = await this.prisma.contentImpression.findMany({
      where: {
        viewerId: user.id,
        createdAt: { gte: windowStart },
        targetId: { in: candidates.map((c) => c.targetId) },
      },
      select: { targetType: true, targetId: true },
    });
    const existingSet = new Set(existing.map((e) => `${e.targetType}:${e.targetId}`));

    const fresh = candidates.filter(
      (c) => !existingSet.has(`${c.targetType}:${c.targetId}`),
    );
    if (fresh.length === 0) return { recorded: 0 };

    await this.prisma.contentImpression.createMany({
      data: fresh.map((c) => ({
        viewerId: user.id,
        targetType: c.targetType,
        targetId: c.targetId,
        authorId: c.authorId,
        source: 'FEED',
      })),
    });

    return { recorded: fresh.length };
  }
}
