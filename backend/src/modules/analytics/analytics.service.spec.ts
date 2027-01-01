import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { TargetType } from '@prisma/client';
import { AnalyticsService } from './analytics.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prismaMock: Record<string, any>;

  beforeEach(() => {
    prismaMock = {
      guffStory: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      problem: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      contentImpression: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        count: jest.fn().mockResolvedValue(0),
      },
      postUniqueReach: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        count: jest.fn().mockResolvedValue(0),
      },
      postDailyAnalytics: {
        upsert: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
      },
      reaction: { count: jest.fn().mockResolvedValue(0) },
      comment: { count: jest.fn().mockResolvedValue(0) },
      problemComment: { count: jest.fn().mockResolvedValue(0) },
      $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => cb(prismaMock)),
    };

    service = new AnalyticsService(prismaMock as any);
  });

  it('rejects impressions below 50% viewport or 1000ms dwell threshold', async () => {
    const res = await service.recordImpressionsBatch('viewer-1', {
      items: [
        { targetType: TargetType.STORY, targetId: 's1', dwellMs: 999, viewportPct: 80 },
        { targetType: TargetType.STORY, targetId: 's2', dwellMs: 1500, viewportPct: 49 },
      ],
    });
    expect(res.accepted).toBe(0);
    expect(prismaMock.guffStory.findMany).not.toHaveBeenCalled();
  });

  it('filters out automated bots and crawlers', async () => {
    const res = await service.recordImpressionsBatch(
      'viewer-1',
      { items: [{ targetType: TargetType.STORY, targetId: 's1', dwellMs: 1500, viewportPct: 80 }] },
      'Mozilla/5.0 (compatible; Googlebot/2.1)',
    );
    expect(res.accepted).toBe(0);
    expect(res.reason).toBe('bot_filtered');
  });

  it('excludes author self-views from impression counts', async () => {
    prismaMock.guffStory.findMany.mockResolvedValue([{ id: 's1', authorId: 'author-1' }]);
    const res = await service.recordImpressionsBatch('author-1', {
      items: [{ targetType: TargetType.STORY, targetId: 's1', dwellMs: 1500, viewportPct: 75 }],
    });
    expect(res.accepted).toBe(0);
    expect(prismaMock.contentImpression.createMany).not.toHaveBeenCalled();
  });

  it('deduplicates duplicate items within the same batch and updates unique reach', async () => {
    prismaMock.guffStory.findMany.mockResolvedValue([{ id: 's1', authorId: 'author-1' }]);
    const res = await service.recordImpressionsBatch('viewer-1', {
      items: [
        { targetType: TargetType.STORY, targetId: 's1', dwellMs: 1200, viewportPct: 60 },
        { targetType: TargetType.STORY, targetId: 's1', dwellMs: 2000, viewportPct: 90 },
      ],
    });
    expect(res.accepted).toBe(1);
    expect(res.skipped).toBe(1);
    expect(prismaMock.postUniqueReach.createMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.postDailyAnalytics.upsert).toHaveBeenCalledTimes(1);
  });

  it('prevents non-authors from viewing private post analytics', async () => {
    prismaMock.guffStory.findUnique.mockResolvedValue({ authorId: 'author-1', title: 'My Story' });
    await expect(
      service.getPostAnalytics('other-user', TargetType.STORY, 's1', { range: '28d' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('computes accurate engagement rate and CTR with daily + cumulative series', async () => {
    prismaMock.guffStory.findUnique.mockResolvedValue({ authorId: 'author-1', title: 'My Story' });
    prismaMock.contentImpression.count.mockResolvedValueOnce(100).mockResolvedValueOnce(50);
    prismaMock.postUniqueReach.count.mockResolvedValue(60);
    prismaMock.reaction.count.mockResolvedValueOnce(10).mockResolvedValueOnce(5);
    prismaMock.comment.count.mockResolvedValueOnce(5).mockResolvedValueOnce(2);
    prismaMock.postDailyAnalytics.findMany.mockResolvedValue([
      {
        day: new Date(),
        impressions: 100,
        uniqueReach: 60,
        clicks: 12,
        shares: 3,
        saves: 2,
        profileVisits: 4,
        follows: 2,
        proposals: 1,
        meetups: 1,
      },
    ]);

    const res = (await service.getPostAnalytics('author-1', TargetType.STORY, 's1', {
      range: '7d',
    })) as any;

    // Engagement Rate = (10 + 5 + 3 + 2) / 100 * 100 = 20%
    expect(res.metrics.engagementRate).toBe(20);
    // CTR = 12 / 100 * 100 = 12%
    expect(res.metrics.ctr).toBe(12);
    expect(res.metrics.impressions).toBe(100);
    expect(res.metrics.uniqueReach).toBe(60);
    expect(res.comparison.impressionsDelta).toBe(50);
    expect(res.series).toHaveLength(7);
  });

  it('validates custom date ranges and rejects ranges over 365 days', () => {
    expect(() =>
      service.resolveDateRange({
        range: 'custom',
        from: '2026-01-01',
        to: '2025-12-01',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.resolveDateRange({
        range: 'custom',
        from: '2024-01-01',
        to: '2026-01-01',
      }),
    ).toThrow(BadRequestException);
  });
});
