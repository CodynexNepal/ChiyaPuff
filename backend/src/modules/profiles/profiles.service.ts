import { ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { AccountStatus, NotificationType, ProfileVisibility, SkillType, TargetType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UpsertProfileDto } from './dto/profiles.dto';

@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async getProfile(viewerId: string, targetUserId: string) {
    const blocked = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: targetUserId },
          { blockerId: targetUserId, blockedId: viewerId },
        ],
      },
    });
    if (blocked) {
      throw new NotFoundException({ code: 'PROFILE_NOT_FOUND', message: 'Profile not found' });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: {
        profile: true,
        skills: { select: { name: true, skillType: true } },
        interests: { select: { name: true } },
        _count: {
          select: {
            followers: true,
            following: true,
            stories: true,
          },
        },
      },
    });

    if (!user || user.status !== AccountStatus.ACTIVE) {
      throw new NotFoundException({ code: 'PROFILE_NOT_FOUND', message: 'Profile not found' });
    }

    if (viewerId !== targetUserId && user.privacyVisibility === ProfileVisibility.HIDDEN) {
      throw new ForbiddenException({
        code: 'PROFILE_HIDDEN',
        message: 'This profile is private',
      });
    }

    const isFollowing =
      viewerId !== targetUserId
        ? Boolean(
            await this.prisma.follow.findUnique({
              where: { followerId_followingId: { followerId: viewerId, followingId: targetUserId } },
            }),
          )
        : false;

    if (viewerId !== targetUserId && user.privacyVisibility === ProfileVisibility.CONNECTIONS_ONLY) {
      const targetFollowsViewer = await this.prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: targetUserId, followingId: viewerId } },
      });
      if (!isFollowing && !targetFollowsViewer) {
        throw new ForbiddenException({
          code: 'CONNECTIONS_ONLY',
          message: 'This profile is visible to connections only',
        });
      }
    }

    const presence = await (
      this.prisma as unknown as {
        userPresence: {
          findUnique: (args: Record<string, unknown>) => Promise<{
            status: string;
            lastSeenAt: Date;
          } | null>;
        };
      }
    ).userPresence.findUnique({
      where: { userId: targetUserId },
      select: { status: true, lastSeenAt: true },
    });

    const skillsOffered = user.skills
      .filter((s) => s.skillType === SkillType.OFFERED)
      .map((s) => s.name);
    const skillsWanted = user.skills
      .filter((s) => s.skillType === SkillType.WANTED)
      .map((s) => s.name);
    const verificationChecks: string[] = [];
    if (user.emailVerified) verificationChecks.push('Email verified');
    if (user.isVerifiedProfile) verificationChecks.push('Profile reviewed by admin');

    if (viewerId !== targetUserId) {
      void this.recordProfileView(viewerId, targetUserId).catch(() => {
        // non-blocking telemetry & notification
      });
    }

    return {
      id: user.id,
      emailVerified: user.emailVerified,
      isVerifiedProfile: user.isVerifiedProfile,
      verificationChecks,
      isOnline: presence?.status === 'ONLINE',
      lastSeenAt: presence?.lastSeenAt?.toISOString() ?? null,
      fullName: user.profile?.fullName ?? 'Chiya Guff Member',
      avatarUrl: user.profile?.avatarUrl ?? null,
      city: user.showLocationInDiscover ? user.profile?.city ?? null : null,
      area: user.showLocationInDiscover ? user.profile?.area ?? null : null,
      profession: user.profile?.profession ?? null,
      experienceYears: user.profile?.experienceYears ?? 0,
      bio: user.profile?.bio ?? null,
      currentGoal: user.profile?.currentGoal ?? null,
      availability: user.profile?.availability ?? null,
      discussionTopics: user.profile?.discussionTopics ?? [],
      collaborationGoals: user.profile?.collaborationGoals ?? [],
      startupInterests: user.profile?.startupInterests ?? [],
      completedGuffsCount: user.profile?.completedGuffsCount ?? 0,
      skills: skillsOffered,
      skillsOffered,
      skillsWanted,
      interests: user.interests.map((i) => i.name),
      followersCount: user._count.followers,
      followingCount: user._count.following,
      storiesCount: user._count.stories,
      isFollowing,
    };
  }

  async updateProfile(userId: string, dto: UpsertProfileDto, completeOnboarding = false) {
    // Round approximate coordinates to ~1.1km precision (2 decimal places) to protect exact location
    const latitudeApprox =
      dto.latitudeApprox !== undefined ? Math.round(dto.latitudeApprox * 100) / 100 : undefined;
    const longitudeApprox =
      dto.longitudeApprox !== undefined ? Math.round(dto.longitudeApprox * 100) / 100 : undefined;

    await this.prisma.$transaction(
      async (tx) => {
        await Promise.all([
          tx.userProfile.upsert({
            where: { userId },
            create: {
              userId,
              fullName: dto.fullName?.trim() || 'Chiya Guff Member',
              avatarUrl: dto.avatarUrl,
              city: dto.city?.trim(),
              area: dto.area?.trim(),
              latitudeApprox,
              longitudeApprox,
              profession: dto.profession?.trim(),
              experienceYears: dto.experienceYears ?? 0,
              bio: dto.bio?.trim(),
              currentGoal: dto.currentGoal?.trim() || null,
              availability: dto.availability?.trim() || null,
              discussionTopics: dto.discussionTopics ?? [],
              collaborationGoals: dto.collaborationGoals ?? [],
              startupInterests: dto.startupInterests ?? [],
            },
            update: {
              ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
              ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
              ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
              ...(dto.area !== undefined ? { area: dto.area.trim() } : {}),
              ...(latitudeApprox !== undefined ? { latitudeApprox } : {}),
              ...(longitudeApprox !== undefined ? { longitudeApprox } : {}),
              ...(dto.profession !== undefined ? { profession: dto.profession.trim() } : {}),
              ...(dto.experienceYears !== undefined ? { experienceYears: dto.experienceYears } : {}),
              ...(dto.bio !== undefined ? { bio: dto.bio.trim() } : {}),
              ...(dto.currentGoal !== undefined ? { currentGoal: dto.currentGoal.trim() || null } : {}),
              ...(dto.availability !== undefined ? { availability: dto.availability.trim() || null } : {}),
              ...(dto.discussionTopics !== undefined ? { discussionTopics: dto.discussionTopics } : {}),
              ...(dto.collaborationGoals !== undefined
                ? { collaborationGoals: dto.collaborationGoals }
                : {}),
              ...(dto.startupInterests !== undefined ? { startupInterests: dto.startupInterests } : {}),
            },
          }),
          ...(completeOnboarding
            ? [
                tx.user.update({
                  where: { id: userId },
                  data: { onboardingCompleted: true },
                }),
              ]
            : []),
        ]);

        const offeredInput = dto.skillsOffered ?? dto.skills;
        if (offeredInput !== undefined) {
          const uniqueOffered = [...new Set(offeredInput.map((s) => s.trim()).filter(Boolean))];
          await tx.userSkill.deleteMany({ where: { userId, skillType: SkillType.OFFERED } });
          if (uniqueOffered.length > 0) {
            await tx.userSkill.createMany({
              data: uniqueOffered.map((name) => ({ userId, name, skillType: SkillType.OFFERED })),
            });
          }
        }

        if (dto.skillsWanted !== undefined) {
          const uniqueWanted = [...new Set(dto.skillsWanted.map((s) => s.trim()).filter(Boolean))];
          await tx.userSkill.deleteMany({ where: { userId, skillType: SkillType.WANTED } });
          if (uniqueWanted.length > 0) {
            await tx.userSkill.createMany({
              data: uniqueWanted.map((name) => ({ userId, name, skillType: SkillType.WANTED })),
            });
          }
        }

        if (dto.interests !== undefined) {
          const uniqueInterests = [...new Set(dto.interests.map((i) => i.trim()).filter(Boolean))];
          await tx.userInterest.deleteMany({ where: { userId } });
          if (uniqueInterests.length > 0) {
            await tx.userInterest.createMany({
              data: uniqueInterests.map((name) => ({ userId, name })),
            });
          }
        }
      },
      { timeout: 15000, maxWait: 5000 },
    );

    return this.getProfile(userId, userId);
  }

  /**
   * Records a deduplicated profile view (24h window per viewer->target pair)
   * and notifies the target user once per 24h window.
   */
  private async recordProfileView(viewerId: string, targetUserId: string): Promise<void> {
    const windowStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existing = await this.prisma.profileView.findFirst({
      where: {
        viewerId,
        targetUserId,
        viewedAt: { gte: windowStart },
      },
      select: { id: true },
    });
    if (existing) return;

    await this.prisma.profileView.create({
      data: { viewerId, targetUserId, source: 'PROFILE' },
    });

    if (this.notifications) {
      const viewer = await this.prisma.userProfile.findUnique({
        where: { userId: viewerId },
        select: { fullName: true },
      });
      const viewerName = viewer?.fullName || 'Someone';
      await this.notifications.createNotification({
        userId: targetUserId,
        type: NotificationType.NEW_FOLLOWER,
        title: 'Profile Viewed',
        body: `${viewerName} viewed your profile.`,
        data: { viewerId, kind: 'PROFILE_VIEW' },
      });
    }
  }

  async getMyAnalytics(userId: string) {
    const now = Date.now();
    const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const since30d = new Date(now - 30 * 24 * 60 * 60 * 1000);

    const [
      views7d,
      views30d,
      uniqueViewersRows,
      recentViews,
      impressions7d,
      impressions30d,
      myStories,
      myProblems,
    ] = await Promise.all([
      this.prisma.profileView.count({
        where: { targetUserId: userId, viewedAt: { gte: since7d } },
      }),
      this.prisma.profileView.count({
        where: { targetUserId: userId, viewedAt: { gte: since30d } },
      }),
      this.prisma.profileView.findMany({
        where: { targetUserId: userId, viewedAt: { gte: since7d } },
        distinct: ['viewerId'],
        select: { viewerId: true },
      }),
      this.prisma.profileView.findMany({
        where: { targetUserId: userId },
        orderBy: { viewedAt: 'desc' },
        take: 25,
        include: {
          viewer: {
            select: {
              id: true,
              profile: { select: { fullName: true, avatarUrl: true, profession: true } },
            },
          },
        },
      }),
      this.prisma.contentImpression.count({
        where: { authorId: userId, createdAt: { gte: since7d } },
      }),
      this.prisma.contentImpression.count({
        where: { authorId: userId, createdAt: { gte: since30d } },
      }),
      this.prisma.guffStory.findMany({
        where: { authorId: userId },
        select: { id: true },
      }),
      this.prisma.problem.findMany({
        where: { authorId: userId },
        select: { id: true },
      }),
    ]);

    const storyIds = myStories.map((s) => s.id);
    const problemIds = myProblems.map((p) => p.id);

    const [likes7d, comments7d] =
      storyIds.length > 0 || problemIds.length > 0
        ? await Promise.all([
            this.prisma.reaction.count({
              where: {
                createdAt: { gte: since7d },
                type: 'LIKE',
                OR: [
                  ...(storyIds.length > 0
                    ? [{ targetType: TargetType.STORY, targetId: { in: storyIds } }]
                    : []),
                  ...(problemIds.length > 0
                    ? [{ targetType: TargetType.PROBLEM, targetId: { in: problemIds } }]
                    : []),
                ],
              },
            }),
            this.prisma.comment.count({
              where: {
                createdAt: { gte: since7d },
                OR: [
                  ...(storyIds.length > 0
                    ? [{ targetType: TargetType.STORY, targetId: { in: storyIds } }]
                    : []),
                  ...(problemIds.length > 0
                    ? [{ targetType: TargetType.PROBLEM, targetId: { in: problemIds } }]
                    : []),
                ],
              },
            }),
          ])
        : [0, 0];

    const engagementRatePct =
      impressions7d > 0
        ? Number((((likes7d + comments7d) / impressions7d) * 100).toFixed(1))
        : 0;

    // Deduplicate recent viewers preserving most recent view timestamp
    const seenViewer = new Set<string>();
    const recentViewers: Array<{
      id: string;
      fullName: string;
      avatarUrl: string | null;
      profession: string | null;
      viewedAt: string;
    }> = [];
    for (const row of recentViews) {
      if (seenViewer.has(row.viewerId)) continue;
      seenViewer.add(row.viewerId);
      recentViewers.push({
        id: row.viewer.id,
        fullName: row.viewer.profile?.fullName ?? 'Member',
        avatarUrl: row.viewer.profile?.avatarUrl ?? null,
        profession: row.viewer.profile?.profession ?? null,
        viewedAt: row.viewedAt.toISOString(),
      });
      if (recentViewers.length >= 15) break;
    }

    return {
      profileViews7d: views7d,
      profileViews30d: views30d,
      uniqueViewers7d: uniqueViewersRows.length,
      contentImpressions7d: impressions7d,
      contentImpressions30d: impressions30d,
      engagementRatePct,
      recentViewers,
    };
  }
}
