import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountStatus, ProfileVisibility, SkillType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { UpsertProfileDto } from './dto/profiles.dto';

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}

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
}
