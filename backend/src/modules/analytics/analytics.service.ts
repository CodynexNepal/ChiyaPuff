import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EngagementEventType, Prisma, TargetType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  AnalyticsRangeQueryDto,
  RecordEngagementEventDto,
  RecordImpressionsBatchDto,
} from './dto/analytics.dto';

const BOT_UA_REGEX =
  /bot|crawler|spider|headless|puppeteer|playwright|curl|wget|python-requests|httpclient/i;

const CACHE_TTL_MS = 30_000;

function toUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class AnalyticsService {
  private readonly cache = new Map<string, { expiresAt: number; value: unknown }>();

  constructor(private readonly prisma: PrismaService) {}

  private getCached<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.value as T;
  }

  private setCached(key: string, value: unknown): void {
    if (this.cache.size > 500) this.cache.clear();
    this.cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
  }

  resolveDateRange(query: AnalyticsRangeQueryDto): {
    start: Date;
    end: Date;
    prevStart: Date;
    prevEnd: Date;
    days: number;
  } {
    const now = new Date();
    let end = toUtcDay(now);
    end.setUTCDate(end.getUTCDate() + 1); // exclusive upper bound

    let days = 28;
    if (query.range === '7d') days = 7;
    else if (query.range === '90d') days = 90;
    else if (query.range === 'custom') {
      if (!query.from || !query.to) {
        throw new BadRequestException({
          code: 'INVALID_DATE_RANGE',
          message: 'Custom range requires both from and to dates',
        });
      }
      const fromD = toUtcDay(new Date(query.from));
      const toD = toUtcDay(new Date(query.to));
      if (Number.isNaN(fromD.getTime()) || Number.isNaN(toD.getTime()) || fromD > toD) {
        throw new BadRequestException({
          code: 'INVALID_DATE_RANGE',
          message: 'Invalid custom date range',
        });
      }
      const diffDays = Math.ceil((toD.getTime() - fromD.getTime()) / 86_400_000) + 1;
      if (diffDays > 365) {
        throw new BadRequestException({
          code: 'DATE_RANGE_TOO_LARGE',
          message: 'Custom range cannot exceed 365 days',
        });
      }
      days = diffDays;
      const customEnd = new Date(toD);
      customEnd.setUTCDate(customEnd.getUTCDate() + 1);
      end = customEnd;
    }

    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - days);

    const prevEnd = new Date(start);
    const prevStart = new Date(prevEnd);
    prevStart.setUTCDate(prevStart.getUTCDate() - days);

    return { start, end, prevStart, prevEnd, days };
  }

  private async resolvePostAuthor(
    targetType: TargetType,
    targetId: string,
  ): Promise<{ authorId: string; title: string } | null> {
    if (targetType === TargetType.STORY) {
      const s = await this.prisma.guffStory.findUnique({
        where: { id: targetId },
        select: { authorId: true, title: true },
      });
      return s;
    }
    const p = await this.prisma.problem.findUnique({
      where: { id: targetId },
      select: { authorId: true, title: true },
    });
    return p;
  }

  async recordImpressionsBatch(
    viewerId: string,
    dto: RecordImpressionsBatchDto,
    userAgent?: string,
  ) {
    if (userAgent && BOT_UA_REGEX.test(userAgent)) {
      return { accepted: 0, skipped: dto.items.length, reason: 'bot_filtered' };
    }

    const qualified = dto.items.filter(
      (it) => (it.dwellMs ?? 1000) >= 1000 && (it.viewportPct ?? 50) >= 50,
    );
    if (qualified.length === 0) {
      return { accepted: 0, skipped: dto.items.length };
    }

    const storyIds = qualified
      .filter((i) => i.targetType === TargetType.STORY)
      .map((i) => i.targetId);
    const problemIds = qualified
      .filter((i) => i.targetType === TargetType.PROBLEM)
      .map((i) => i.targetId);

    const [stories, problems] = await Promise.all([
      storyIds.length > 0
        ? this.prisma.guffStory.findMany({
            where: { id: { in: storyIds } },
            select: { id: true, authorId: true },
          })
        : Promise.resolve([]),
      problemIds.length > 0
        ? this.prisma.problem.findMany({
            where: { id: { in: problemIds } },
            select: { id: true, authorId: true },
          })
        : Promise.resolve([]),
    ]);

    const authorMap = new Map<string, string>();
    for (const s of stories) authorMap.set(`${TargetType.STORY}:${s.id}`, s.authorId);
    for (const p of problems) authorMap.set(`${TargetType.PROBLEM}:${p.id}`, p.authorId);

    // Filter out non-existent posts and author self-views
    const valid = qualified.filter((it) => {
      const authorId = authorMap.get(`${it.targetType}:${it.targetId}`);
      return Boolean(authorId && authorId !== viewerId);
    });

    if (valid.length === 0) {
      return { accepted: 0, skipped: dto.items.length };
    }

    // 30-minute session deduplication window + eventKey idempotency
    const dedupeWindow = new Date(Date.now() - 30 * 60 * 1000);
    const eventKeys = valid.map((v) => v.eventKey).filter((k): k is string => Boolean(k));

    const [recentImpressions, existingKeys] = await Promise.all([
      this.prisma.contentImpression.findMany({
        where: {
          viewerId,
          createdAt: { gte: dedupeWindow },
          targetId: { in: valid.map((v) => v.targetId) },
        },
        select: { targetType: true, targetId: true },
      }),
      eventKeys.length > 0
        ? this.prisma.contentImpression.findMany({
            where: { eventKey: { in: eventKeys } },
            select: { eventKey: true },
          })
        : Promise.resolve([]),
    ]);

    const recentSet = new Set(recentImpressions.map((r) => `${r.targetType}:${r.targetId}`));
    const keySet = new Set(existingKeys.map((k) => k.eventKey));

    const toInsert: Array<{
      targetType: TargetType;
      targetId: string;
      authorId: string;
      dwellMs: number;
      viewportPct: number;
      eventKey?: string;
      source: string;
    }> = [];
    const seenInBatch = new Set<string>();

    for (const item of valid) {
      const composite = `${item.targetType}:${item.targetId}`;
      if (seenInBatch.has(composite)) continue;
      if (recentSet.has(composite)) continue;
      if (item.eventKey && keySet.has(item.eventKey)) continue;
      seenInBatch.add(composite);
      toInsert.push({
        targetType: item.targetType,
        targetId: item.targetId,
        authorId: authorMap.get(composite)!,
        dwellMs: item.dwellMs ?? 1000,
        viewportPct: item.viewportPct ?? 50,
        eventKey: item.eventKey,
        source: item.source || 'FEED',
      });
    }

    if (toInsert.length === 0) {
      return { accepted: 0, skipped: dto.items.length };
    }

    const today = toUtcDay(new Date());

    await this.prisma.$transaction(async (tx) => {
      await tx.contentImpression.createMany({
        data: toInsert.map((row) => ({
          viewerId,
          targetType: row.targetType,
          targetId: row.targetId,
          authorId: row.authorId,
          dwellMs: row.dwellMs,
          viewportPct: row.viewportPct,
          eventKey: row.eventKey,
          source: row.source,
        })),
        skipDuplicates: true,
      });

      const existingReach = await tx.postUniqueReach.findMany({
        where: {
          viewerId,
          targetId: { in: toInsert.map((r) => r.targetId) },
        },
        select: { targetType: true, targetId: true },
      });
      const reachSet = new Set(existingReach.map((r) => `${r.targetType}:${r.targetId}`));
      const newReachRows = toInsert.filter(
        (r) => !reachSet.has(`${r.targetType}:${r.targetId}`),
      );

      if (newReachRows.length > 0) {
        await tx.postUniqueReach.createMany({
          data: newReachRows.map((r) => ({
            targetType: r.targetType,
            targetId: r.targetId,
            authorId: r.authorId,
            viewerId,
          })),
          skipDuplicates: true,
        });
      }

      const newReachSet = new Set(newReachRows.map((r) => `${r.targetType}:${r.targetId}`));
      for (const row of toInsert) {
        const isNewReach = newReachSet.has(`${row.targetType}:${row.targetId}`) ? 1 : 0;
        await tx.postDailyAnalytics.upsert({
          where: {
            targetType_targetId_day: {
              targetType: row.targetType,
              targetId: row.targetId,
              day: today,
            },
          },
          create: {
            targetType: row.targetType,
            targetId: row.targetId,
            authorId: row.authorId,
            day: today,
            impressions: 1,
            uniqueReach: isNewReach,
          },
          update: {
            impressions: { increment: 1 },
            ...(isNewReach ? { uniqueReach: { increment: 1 } } : {}),
          },
        });
      }
    });

    return { accepted: toInsert.length, skipped: dto.items.length - toInsert.length };
  }

  async recordEngagementEvent(actorId: string, dto: RecordEngagementEventDto) {
    const post = await this.resolvePostAuthor(dto.targetType, dto.targetId);
    if (!post) {
      throw new NotFoundException({ code: 'POST_NOT_FOUND', message: 'Post not found' });
    }
    if (post.authorId === actorId) {
      return { recorded: false, reason: 'self_action_excluded' };
    }

    const uniqueOnceEvents = new Set<EngagementEventType>([
      EngagementEventType.SAVE,
      EngagementEventType.FOLLOW,
    ]);
    const dayStr = dayKey(new Date());
    const dedupeKey = uniqueOnceEvents.has(dto.eventType)
      ? `${dto.eventType}:${actorId}:${dto.targetType}:${dto.targetId}`
      : dto.eventType === EngagementEventType.PROFILE_VISIT
        ? `PROFILE_VISIT:${actorId}:${dto.targetType}:${dto.targetId}:${dayStr}`
        : undefined;

    const today = toUtcDay(new Date());

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.contentEngagementEvent.create({
          data: {
            actorId,
            authorId: post.authorId,
            targetType: dto.targetType,
            targetId: dto.targetId,
            eventType: dto.eventType,
            dedupeKey,
          },
        });

        const incMap: Partial<Record<EngagementEventType, Prisma.PostDailyAnalyticsUpdateInput>> = {
          [EngagementEventType.CLICK]: { clicks: { increment: 1 } },
          [EngagementEventType.SHARE]: { shares: { increment: 1 } },
          [EngagementEventType.SAVE]: { saves: { increment: 1 } },
          [EngagementEventType.PROFILE_VISIT]: { profileVisits: { increment: 1 } },
          [EngagementEventType.FOLLOW]: { follows: { increment: 1 } },
          [EngagementEventType.PROPOSAL_SENT]: { proposals: { increment: 1 } },
          [EngagementEventType.MEETUP_CONFIRMED]: { meetups: { increment: 1 } },
        };

        await tx.postDailyAnalytics.upsert({
          where: {
            targetType_targetId_day: {
              targetType: dto.targetType,
              targetId: dto.targetId,
              day: today,
            },
          },
          create: {
            targetType: dto.targetType,
            targetId: dto.targetId,
            authorId: post.authorId,
            day: today,
            clicks: dto.eventType === EngagementEventType.CLICK ? 1 : 0,
            shares: dto.eventType === EngagementEventType.SHARE ? 1 : 0,
            saves: dto.eventType === EngagementEventType.SAVE ? 1 : 0,
            profileVisits: dto.eventType === EngagementEventType.PROFILE_VISIT ? 1 : 0,
            follows: dto.eventType === EngagementEventType.FOLLOW ? 1 : 0,
            proposals: dto.eventType === EngagementEventType.PROPOSAL_SENT ? 1 : 0,
            meetups: dto.eventType === EngagementEventType.MEETUP_CONFIRMED ? 1 : 0,
          },
          update: incMap[dto.eventType] ?? {},
        });
      });
      return { recorded: true };
    } catch {
      return { recorded: false, deduplicated: true };
    }
  }

  async getPostAnalytics(
    userId: string,
    targetType: TargetType,
    postId: string,
    query: AnalyticsRangeQueryDto,
  ) {
    const post = await this.resolvePostAuthor(targetType, postId);
    if (!post) {
      throw new NotFoundException({ code: 'POST_NOT_FOUND', message: 'Post not found' });
    }
    if (post.authorId !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only the post author can view private post analytics',
      });
    }

    const cacheKey = `post:${targetType}:${postId}:${query.range}:${query.from ?? ''}:${query.to ?? ''}`;
    const cached = this.getCached<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const { start, end, prevStart, prevEnd, days } = this.resolveDateRange(query);

    const [
      impressions,
      prevImpressions,
      uniqueReach,
      reactions,
      prevReactions,
      comments,
      prevComments,
      dailyRows,
    ] = await Promise.all([
      this.prisma.contentImpression.count({
        where: { targetType, targetId: postId, createdAt: { gte: start, lt: end } },
      }),
      this.prisma.contentImpression.count({
        where: { targetType, targetId: postId, createdAt: { gte: prevStart, lt: prevEnd } },
      }),
      this.prisma.postUniqueReach.count({
        where: { targetType, targetId: postId, firstSeen: { gte: start, lt: end } },
      }),
      this.prisma.reaction.count({
        where: { targetType, targetId: postId, createdAt: { gte: start, lt: end } },
      }),
      this.prisma.reaction.count({
        where: { targetType, targetId: postId, createdAt: { gte: prevStart, lt: prevEnd } },
      }),
      targetType === TargetType.STORY
        ? this.prisma.comment.count({
            where: { targetType, targetId: postId, createdAt: { gte: start, lt: end } },
          })
        : this.prisma.problemComment.count({
            where: { problemId: postId, createdAt: { gte: start, lt: end } },
          }),
      targetType === TargetType.STORY
        ? this.prisma.comment.count({
            where: { targetType, targetId: postId, createdAt: { gte: prevStart, lt: prevEnd } },
          })
        : this.prisma.problemComment.count({
            where: { problemId: postId, createdAt: { gte: prevStart, lt: prevEnd } },
          }),
      this.prisma.postDailyAnalytics.findMany({
        where: { targetType, targetId: postId, day: { gte: start, lt: end } },
        orderBy: { day: 'asc' },
      }),
    ]);

    const clicks = dailyRows.reduce((s, r) => s + r.clicks, 0);
    const shares = dailyRows.reduce((s, r) => s + r.shares, 0);
    const saves = dailyRows.reduce((s, r) => s + r.saves, 0);
    const profileVisits = dailyRows.reduce((s, r) => s + r.profileVisits, 0);
    const followsGained = dailyRows.reduce((s, r) => s + r.follows, 0);
    const proposals = dailyRows.reduce((s, r) => s + r.proposals, 0);
    const meetups = dailyRows.reduce((s, r) => s + r.meetups, 0);

    const totalEngagements = reactions + comments + shares + saves;
    const engagementRate =
      impressions > 0 ? Number(((totalEngagements / impressions) * 100).toFixed(2)) : 0;
    const ctr = impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0;

    // Build continuous daily + cumulative series
    const rowMap = new Map(dailyRows.map((r) => [dayKey(r.day), r]));
    const series: Array<{
      day: string;
      impressions: number;
      cumulativeImpressions: number;
      uniqueReach: number;
    }> = [];
    let running = 0;
    for (let i = 0; i < days; i++) {
      const d = new Date(start);
      d.setUTCDate(start.getUTCDate() + i);
      const key = dayKey(d);
      const row = rowMap.get(key);
      const imp = row?.impressions ?? 0;
      running += imp;
      series.push({
        day: key,
        impressions: imp,
        cumulativeImpressions: running,
        uniqueReach: row?.uniqueReach ?? 0,
      });
    }

    const result = {
      postId,
      targetType,
      title: post.title,
      range: query.range ?? '28d',
      metrics: {
        impressions,
        uniqueReach,
        totalEngagements,
        engagementRate,
        ctr,
        reactions,
        comments,
        clicks,
        shares,
        saves,
        profileVisits,
        followsGained,
        proposals,
        meetups,
      },
      comparison: {
        impressionsDelta: impressions - prevImpressions,
        engagementsDelta: totalEngagements - (prevReactions + prevComments),
      },
      series,
    };

    this.setCached(cacheKey, result);
    return result;
  }

  async getProfileAnalytics(userId: string, query: AnalyticsRangeQueryDto) {
    const cacheKey = `me:${userId}:${query.range}:${query.from ?? ''}:${query.to ?? ''}`;
    const cached = this.getCached<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const { start, end } = this.resolveDateRange(query);

    const [profileViews, postImpressions, uniqueReach, followsGained, dailyRows] =
      await Promise.all([
        this.prisma.profileView.count({
          where: { targetUserId: userId, viewedAt: { gte: start, lt: end } },
        }),
        this.prisma.contentImpression.count({
          where: { authorId: userId, createdAt: { gte: start, lt: end } },
        }),
        this.prisma.postUniqueReach.count({
          where: { authorId: userId, firstSeen: { gte: start, lt: end } },
        }),
        this.prisma.follow.count({
          where: { followingId: userId, createdAt: { gte: start, lt: end } },
        }),
        this.prisma.postDailyAnalytics.findMany({
          where: { authorId: userId, day: { gte: start, lt: end } },
          orderBy: { day: 'asc' },
        }),
      ]);

    const result = {
      range: query.range ?? '28d',
      profileViews,
      postImpressions,
      uniqueReach,
      followsGained,
      clicks: dailyRows.reduce((s, r) => s + r.clicks, 0),
      shares: dailyRows.reduce((s, r) => s + r.shares, 0),
      saves: dailyRows.reduce((s, r) => s + r.saves, 0),
    };
    this.setCached(cacheKey, result);
    return result;
  }

  async getTopPosts(userId: string, query: AnalyticsRangeQueryDto) {
    const { start, end } = this.resolveDateRange(query);
    const grouped = await this.prisma.postDailyAnalytics.groupBy({
      by: ['targetType', 'targetId'],
      where: { authorId: userId, day: { gte: start, lt: end } },
      _sum: {
        impressions: true,
        uniqueReach: true,
        clicks: true,
        shares: true,
        saves: true,
        proposals: true,
      },
      orderBy: { _sum: { impressions: 'desc' } },
      take: 10,
    });

    const items = await Promise.all(
      grouped.map(async (g) => {
        const post = await this.resolvePostAuthor(g.targetType, g.targetId);
        return {
          targetType: g.targetType,
          targetId: g.targetId,
          title: post?.title ?? 'Untitled',
          impressions: g._sum.impressions ?? 0,
          uniqueReach: g._sum.uniqueReach ?? 0,
          clicks: g._sum.clicks ?? 0,
          shares: g._sum.shares ?? 0,
          saves: g._sum.saves ?? 0,
          proposals: g._sum.proposals ?? 0,
        };
      }),
    );

    return items;
  }

  async getAudienceBreakdown(userId: string, query: AnalyticsRangeQueryDto) {
    const { start, end } = this.resolveDateRange(query);
    const reachRows = await this.prisma.postUniqueReach.findMany({
      where: { authorId: userId, firstSeen: { gte: start, lt: end } },
      select: { viewerId: true },
      take: 500,
    });
    const viewerIds = [...new Set(reachRows.map((r) => r.viewerId))];
    if (viewerIds.length < 3) {
      return {
        totalSampled: viewerIds.length,
        privacyNotice: 'Audience breakdown requires at least 3 unique viewers to protect privacy.',
        byCity: [],
        byProfession: [],
      };
    }

    const profiles = await this.prisma.userProfile.findMany({
      where: { userId: { in: viewerIds } },
      select: { city: true, profession: true },
    });

    const countBuckets = (values: Array<string | null | undefined>) => {
      const map = new Map<string, number>();
      for (const v of values) {
        const clean = v?.trim();
        if (!clean) continue;
        map.set(clean, (map.get(clean) ?? 0) + 1);
      }
      // Privacy threshold: only return buckets with >= 3 viewers
      return [...map.entries()]
        .filter(([, count]) => count >= 3)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([label, count]) => ({ label, count }));
    };

    return {
      totalSampled: viewerIds.length,
      byCity: countBuckets(profiles.map((p) => p.city)),
      byProfession: countBuckets(profiles.map((p) => p.profession)),
    };
  }

  async getImpactFunnel(userId: string, query: AnalyticsRangeQueryDto) {
    const { start, end } = this.resolveDateRange(query);
    const [
      impressions,
      reach,
      engagements,
      profileVisits,
      proposalsGenerated,
      meetupsCompleted,
      collaborationsStarted,
    ] = await Promise.all([
      this.prisma.contentImpression.count({
        where: { authorId: userId, createdAt: { gte: start, lt: end } },
      }),
      this.prisma.postUniqueReach.count({
        where: { authorId: userId, firstSeen: { gte: start, lt: end } },
      }),
      this.prisma.contentEngagementEvent.count({
        where: { authorId: userId, createdAt: { gte: start, lt: end } },
      }),
      this.prisma.profileView.count({
        where: { targetUserId: userId, viewedAt: { gte: start, lt: end } },
      }),
      this.prisma.proposal.count({
        where: {
          OR: [{ recipientId: userId }, { senderId: userId }],
          createdAt: { gte: start, lt: end },
        },
      }),
      this.prisma.meetup.count({
        where: {
          participants: { some: { userId } },
          status: 'COMPLETED',
          completedAt: { gte: start, lt: end },
        },
      }),
      this.prisma.buildRoom.count({
        where: {
          members: { some: { userId } },
          createdAt: { gte: start, lt: end },
        },
      }),
    ]);

    return {
      funnel: [
        { stage: 'Impressions', count: impressions },
        { stage: 'Unique Reach', count: reach },
        { stage: 'Engagements', count: engagements },
        { stage: 'Profile Visits', count: profileVisits },
        { stage: 'Tea Proposals', count: proposalsGenerated },
        { stage: 'Completed Meetups', count: meetupsCompleted },
        { stage: 'Build Collaborations', count: collaborationsStarted },
      ],
    };
  }
}
