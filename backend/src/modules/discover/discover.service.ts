import { Injectable } from '@nestjs/common';
import { AccountStatus, Prisma, ProblemStatus, ProfileVisibility, ProposalStatus, SkillType } from '@prisma/client';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { DiscoverQueryDto, SynergyQueryDto } from './dto/discover.dto';

type SkillCluster =
  | 'ENGINEERING'
  | 'DESIGN'
  | 'PRODUCT'
  | 'GROWTH'
  | 'DATA_AI'
  | 'FINANCE_OPS';

const CLUSTER_KEYWORDS: Record<SkillCluster, string[]> = {
  ENGINEERING: ['react', 'node', 'typescript', 'python', 'backend', 'frontend', 'mobile', 'flutter', 'ios', 'android', 'devops', 'cloud', 'engineer', 'developer', 'software', 'rust', 'go', 'java'],
  DESIGN: ['ui', 'ux', 'design', 'figma', 'brand', 'illustrator', 'motion', 'graphic', 'creative'],
  PRODUCT: ['product', 'pm', 'strategy', 'roadmap', 'founder', 'ceo', 'cto', 'co-founder', 'entrepreneur'],
  GROWTH: ['growth', 'marketing', 'sales', 'seo', 'content', 'community', 'gtm', 'business', 'partnership'],
  DATA_AI: ['ai', 'ml', 'machine learning', 'llm', 'data', 'analytics', 'nlp', 'rag', 'science'],
  FINANCE_OPS: ['finance', 'fintech', 'accounting', 'legal', 'operations', 'ops', 'vc', 'investor', 'fundraising'],
};

function classifyClusters(terms: string[]): Set<SkillCluster> {
  const clusters = new Set<SkillCluster>();
  const joined = terms.map((t) => t.toLowerCase()).join(' ');
  for (const [cluster, keywords] of Object.entries(CLUSTER_KEYWORDS) as Array<
    [SkillCluster, string[]]
  >) {
    if (keywords.some((kw) => joined.includes(kw))) {
      clusters.add(cluster);
    }
  }
  return clusters;
}

function normalizeSet(values: string[]): Set<string> {
  return new Set(values.map((v) => v.trim().toLowerCase()).filter(Boolean));
}

function findMatchingProblem(
  problems: Array<{ id: string; title: string; requiredSkills: string[] }>,
  helperTerms: Set<string>,
): { id: string; title: string; matchedTerm: string } | null {
  for (const prob of problems) {
    for (const req of prob.requiredSkills) {
      const normalized = req.trim().toLowerCase();
      if (!normalized) continue;
      for (const term of helperTerms) {
        if (term.includes(normalized) || normalized.includes(term)) {
          return { id: prob.id, title: prob.title, matchedTerm: req };
        }
      }
    }
    const titleLower = prob.title.toLowerCase();
    for (const term of helperTerms) {
      if (term.length >= 3 && titleLower.includes(term)) {
        return { id: prob.id, title: prob.title, matchedTerm: term };
      }
    }
  }
  return null;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

@Injectable()
export class DiscoverService {
  constructor(private readonly prisma: PrismaService) {}

  async discover(viewerId: string, query: DiscoverQueryDto) {
    const blockedRelations = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    });
    const excludedIds = new Set<string>([viewerId]);
    for (const rel of blockedRelations) {
      excludedIds.add(rel.blockerId);
      excludedIds.add(rel.blockedId);
    }

    let viewerCity: string | undefined;
    let viewerLat: number | undefined = query.lat;
    let viewerLng: number | undefined = query.lng;
    if (query.nearby === 'true') {
      const me = await this.prisma.userProfile.findUnique({
        where: { userId: viewerId },
        select: { city: true, latitudeApprox: true, longitudeApprox: true },
      });
      if (viewerLat === undefined || viewerLng === undefined) {
        viewerLat = me?.latitudeApprox ?? undefined;
        viewerLng = me?.longitudeApprox ?? undefined;
      }
      if (viewerLat === undefined || viewerLng === undefined) {
        viewerCity = me?.city ?? undefined;
      }
    }

    const useGeoNearby =
      query.nearby === 'true' && viewerLat !== undefined && viewerLng !== undefined;
    const radiusKm = query.radiusKm ?? 50;

    const where: Prisma.UserWhereInput = {
      id: { notIn: [...excludedIds] },
      status: AccountStatus.ACTIVE,
      privacyVisibility: ProfileVisibility.PUBLIC,
      ...(query.skill ? { skills: { some: { name: { contains: query.skill, mode: 'insensitive' } } } } : {}),
      ...(query.interest
        ? { interests: { some: { name: { contains: query.interest, mode: 'insensitive' } } } }
        : {}),
      profile: {
        is: {
          ...(query.city || viewerCity
            ? { city: { contains: query.city ?? viewerCity, mode: 'insensitive' } }
            : {}),
          ...(query.profession
            ? { profession: { contains: query.profession, mode: 'insensitive' } }
            : {}),
        },
      },
      ...(query.q
        ? {
            OR: [
              { profile: { is: { fullName: { contains: query.q, mode: 'insensitive' } } } },
              { profile: { is: { profession: { contains: query.q, mode: 'insensitive' } } } },
              { profile: { is: { bio: { contains: query.q, mode: 'insensitive' } } } },
              { profile: { is: { city: { contains: query.q, mode: 'insensitive' } } } },
              { skills: { some: { name: { contains: query.q, mode: 'insensitive' } } } },
              { interests: { some: { name: { contains: query.q, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.UserOrderByWithRelationInput =
      query.sort === 'experience'
        ? { profile: { experienceYears: 'desc' } }
        : query.sort === 'guffs'
          ? { profile: { completedGuffsCount: 'desc' } }
          : { lastActiveAt: 'desc' };

    const skip = (query.page - 1) * query.limit;
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: query.limit,
        orderBy,
        select: {
          id: true,
          isVerifiedProfile: true,
          showLocationInDiscover: true,
          profile: {
            select: {
              fullName: true,
              avatarUrl: true,
              city: true,
              area: true,
              latitudeApprox: true,
              longitudeApprox: true,
              profession: true,
              experienceYears: true,
              bio: true,
              startupInterests: true,
              completedGuffsCount: true,
            },
          },
          skills: { select: { name: true } },
          interests: { select: { name: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    const followingRows =
      users.length > 0
        ? await this.prisma.follow.findMany({
            where: {
              followerId: viewerId,
              followingId: { in: users.map((u) => u.id) },
            },
            select: { followingId: true },
          })
        : [];
    const followingSet = new Set(followingRows.map((r) => r.followingId));

    const presenceRows =
      users.length > 0
        ? await (
            this.prisma as unknown as {
              userPresence: {
                findMany: (args: Record<string, unknown>) => Promise<
                  Array<{ userId: string; status: string; lastSeenAt: Date }>
                >;
              };
            }
          ).userPresence.findMany({
            where: { userId: { in: users.map((u) => u.id) } },
            select: { userId: true, status: true, lastSeenAt: true },
          })
        : [];
    const presenceMap = new Map(presenceRows.map((p) => [p.userId, p]));

    const mapped = users.map((u) => {
      let distanceKm: number | null = null;
      if (
        useGeoNearby &&
        u.showLocationInDiscover &&
        u.profile?.latitudeApprox != null &&
        u.profile?.longitudeApprox != null
      ) {
        distanceKm = Number(
          haversineKm(
            viewerLat!,
            viewerLng!,
            u.profile.latitudeApprox,
            u.profile.longitudeApprox,
          ).toFixed(1),
        );
      }

      const pres = presenceMap.get(u.id);
      return {
        id: u.id,
        isVerifiedProfile: u.isVerifiedProfile,
        isFollowing: followingSet.has(u.id),
        isOnline: pres?.status === 'ONLINE',
        lastSeenAt: pres?.lastSeenAt?.toISOString() ?? null,
        fullName: u.profile?.fullName ?? 'Member',
        avatarUrl: u.profile?.avatarUrl ?? null,
        city: u.showLocationInDiscover ? u.profile?.city ?? null : null,
        area: u.showLocationInDiscover ? u.profile?.area ?? null : null,
        distanceKm,
        profession: u.profile?.profession ?? null,
        experienceYears: u.profile?.experienceYears ?? 0,
        bio: u.profile?.bio ?? null,
        startupInterests: u.profile?.startupInterests ?? [],
        completedGuffsCount: u.profile?.completedGuffsCount ?? 0,
        skills: u.skills.map((s) => s.name),
        interests: u.interests.map((i) => i.name),
      };
    });

    const items = useGeoNearby
      ? mapped
          .filter((item) => item.distanceKm === null || item.distanceKm <= radiusKm)
          .sort((a, b) => {
            if (a.distanceKm !== null && b.distanceKm !== null) {
              return a.distanceKm - b.distanceKm;
            }
            if (a.distanceKm !== null) return -1;
            if (b.distanceKm !== null) return 1;
            return 0;
          })
      : mapped;

    return {
      items,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async suggested(viewerId: string) {
    const myInterests = await this.prisma.userInterest.findMany({
      where: { userId: viewerId },
      select: { name: true },
    });
    const interestNames = myInterests.map((i) => i.name);

    const blocked = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    });
    const excludedIds = new Set<string>([viewerId]);
    blocked.forEach((b) => {
      excludedIds.add(b.blockerId);
      excludedIds.add(b.blockedId);
    });

    const users = await this.prisma.user.findMany({
      where: {
        id: { notIn: [...excludedIds] },
        status: AccountStatus.ACTIVE,
        privacyVisibility: ProfileVisibility.PUBLIC,
        ...(interestNames.length > 0
          ? { interests: { some: { name: { in: interestNames } } } }
          : {}),
      },
      take: 10,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        isVerifiedProfile: true,
        showLocationInDiscover: true,
        profile: {
          select: {
            fullName: true,
            avatarUrl: true,
            city: true,
            profession: true,
            bio: true,
            completedGuffsCount: true,
          },
        },
        skills: { select: { name: true } },
        interests: { select: { name: true } },
      },
    });

    return users.map((u) => ({
      id: u.id,
      isVerifiedProfile: u.isVerifiedProfile,
      fullName: u.profile?.fullName ?? 'Member',
      avatarUrl: u.profile?.avatarUrl ?? null,
      city: u.showLocationInDiscover ? u.profile?.city ?? null : null,
      profession: u.profile?.profession ?? null,
      bio: u.profile?.bio ?? null,
      completedGuffsCount: u.profile?.completedGuffsCount ?? 0,
      skills: u.skills.map((s) => s.name),
      interests: u.interests.map((i) => i.name),
    }));
  }

  /**
   * Chiya Synergy Engine:
   * Computes a multi-factor, explainable 0-100 compatibility score combining:
   * 1. Complementary skill clusters & shared interests/startup focus (0-30)
   * 2. Active Problem-to-Builder alignment (0-25)
   * 3. Geo-proximity & live presence recency (0-20)
   * 4. Follow-through trust reputation (0-15)
   * 5. Experience & stage balance (0-10)
   */
  async synergy(viewerId: string, query: SynergyQueryDto) {
    const limit = query.limit ?? 10;

    const [viewer, viewerProblems, blocked, activeProposals, dismissed] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: viewerId },
        select: {
          id: true,
          profile: {
            select: {
              fullName: true,
              city: true,
              latitudeApprox: true,
              longitudeApprox: true,
              profession: true,
              experienceYears: true,
              startupInterests: true,
              currentGoal: true,
              availability: true,
            },
          },
          skills: { select: { name: true, skillType: true } },
          interests: { select: { name: true } },
        },
      }),
      this.prisma.problem.findMany({
        where: {
          authorId: viewerId,
          status: { in: [ProblemStatus.OPEN, ProblemStatus.IN_DISCUSSION] },
        },
        select: { id: true, title: true, requiredSkills: true },
        take: 10,
      }),
      this.prisma.block.findMany({
        where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.proposal.findMany({
        where: {
          OR: [{ senderId: viewerId }, { recipientId: viewerId }],
          status: {
            in: [
              ProposalStatus.PENDING,
              ProposalStatus.ACCEPTED,
              ProposalStatus.COUNTER_PROPOSED,
              ProposalStatus.CONFIRMED,
            ],
          },
        },
        select: { senderId: true, recipientId: true },
      }),
      this.prisma.dismissedSuggestion.findMany({
        where: { viewerId },
        select: { targetId: true },
      }),
    ]);

    const excludedIds = new Set<string>([viewerId]);
    for (const rel of blocked) {
      excludedIds.add(rel.blockerId);
      excludedIds.add(rel.blockedId);
    }
    for (const prop of activeProposals) {
      excludedIds.add(prop.senderId);
      excludedIds.add(prop.recipientId);
    }
    for (const d of dismissed) {
      excludedIds.add(d.targetId);
    }

    const candidates = await this.prisma.user.findMany({
      where: {
        id: { notIn: [...excludedIds] },
        status: AccountStatus.ACTIVE,
        privacyVisibility: ProfileVisibility.PUBLIC,
      },
      take: 60,
      orderBy: { lastActiveAt: 'desc' },
      select: {
        id: true,
        isVerifiedProfile: true,
        showLocationInDiscover: true,
        lastActiveAt: true,
        profile: {
          select: {
            fullName: true,
            avatarUrl: true,
            city: true,
            area: true,
            latitudeApprox: true,
            longitudeApprox: true,
            profession: true,
            experienceYears: true,
            bio: true,
            startupInterests: true,
            completedGuffsCount: true,
          },
        },
        skills: { select: { name: true } },
        interests: { select: { name: true } },
        problems: {
          where: {
            status: { in: [ProblemStatus.OPEN, ProblemStatus.IN_DISCUSSION] },
          },
          select: { id: true, title: true, requiredSkills: true },
          take: 5,
        },
      },
    });

    const presenceRows =
      candidates.length > 0
        ? await (
            this.prisma as unknown as {
              userPresence: {
                findMany: (args: Record<string, unknown>) => Promise<
                  Array<{ userId: string; status: string; lastSeenAt: Date }>
                >;
              };
            }
          ).userPresence.findMany({
            where: { userId: { in: candidates.map((c) => c.id) } },
            select: { userId: true, status: true, lastSeenAt: true },
          })
        : [];
    const presenceMap = new Map(presenceRows.map((p) => [p.userId, p]));

    const viewerLat = query.lat ?? viewer?.profile?.latitudeApprox ?? undefined;
    const viewerLng = query.lng ?? viewer?.profile?.longitudeApprox ?? undefined;
    const viewerCity = viewer?.profile?.city?.trim().toLowerCase();
    const viewerExp = viewer?.profile?.experienceYears ?? 0;

    const viewerSkillNames = viewer?.skills.map((s) => s.name) ?? [];
    const viewerInterestNames = [
      ...(viewer?.interests.map((i) => i.name) ?? []),
      ...(viewer?.profile?.startupInterests ?? []),
    ];
    const viewerInterestSet = normalizeSet(viewerInterestNames);
    const viewerSkillSet = normalizeSet([
      ...viewerSkillNames,
      ...(viewer?.profile?.profession ? [viewer.profile.profession] : []),
    ]);
    const viewerClusters = classifyClusters([
      ...viewerSkillNames,
      ...(viewer?.profile?.profession ? [viewer.profile.profession] : []),
    ]);

    const nowMs = Date.now();

    const scored = candidates.map((c) => {
      const candidateSkills = c.skills.map((s) => s.name);
      const candidateInterests = c.interests.map((i) => i.name);
      const candidateTopics = [
        ...candidateInterests,
        ...(c.profile?.startupInterests ?? []),
      ];
      const candidateInterestSet = normalizeSet(candidateTopics);
      const candidateSkillSet = normalizeSet([
        ...candidateSkills,
        ...(c.profile?.profession ? [c.profile.profession] : []),
      ]);
      const candidateClusters = classifyClusters([
        ...candidateSkills,
        ...(c.profile?.profession ? [c.profile.profession] : []),
      ]);

      const reasons: Array<{ weight: number; text: string }> = [];

      // 1. Shared interests & complementary skill clusters (0-30)
      const sharedTopics: string[] = [];
      for (const topic of candidateTopics) {
        if (viewerInterestSet.has(topic.trim().toLowerCase()) && !sharedTopics.includes(topic)) {
          sharedTopics.push(topic);
        }
      }
      const interestScore = Math.min(18, sharedTopics.length * 6);
      if (sharedTopics.length > 0) {
        reasons.push({
          weight: interestScore,
          text: `Shared focus: ${sharedTopics.slice(0, 2).join(' & ')}`,
        });
      }

      let complementaryClusters = 0;
      const newClusters: string[] = [];
      for (const cl of candidateClusters) {
        if (!viewerClusters.has(cl)) {
          complementaryClusters += 1;
          newClusters.push(cl.replace('_', '/').toLowerCase());
        }
      }
      const skillScore = Math.min(12, complementaryClusters * 6 + (candidateSkills.length > 0 ? 3 : 0));
      if (complementaryClusters > 0 && candidateSkills.length > 0) {
        reasons.push({
          weight: skillScore,
          text: `Complementary skills (${candidateSkills.slice(0, 2).join(', ')})`,
        });
      }

      // 2. Problem-to-Builder Alignment (0-25)
      let problemScore = 0;
      let matchedProblemId: string | null = null;
      let matchedProblemTitle: string | null = null;

      const theyHelpMe = findMatchingProblem(viewerProblems, candidateSkillSet);
      const iHelpThem = findMatchingProblem(c.problems, viewerSkillSet);

      if (theyHelpMe) {
        problemScore = 25;
        matchedProblemId = theyHelpMe.id;
        matchedProblemTitle = theyHelpMe.title;
        reasons.push({
          weight: 25,
          text: `Can help with "${theyHelpMe.title.slice(0, 34)}${theyHelpMe.title.length > 34 ? '...' : ''}"`,
        });
      } else if (iHelpThem) {
        problemScore = 22;
        matchedProblemId = iHelpThem.id;
        matchedProblemTitle = iHelpThem.title;
        reasons.push({
          weight: 22,
          text: `Needs your ${iHelpThem.matchedTerm} insight`,
        });
      }

      // 3. Geo-proximity & active presence (0-20)
      let distanceKm: number | null = null;
      let geoScore = 0;
      if (
        viewerLat !== undefined &&
        viewerLng !== undefined &&
        c.showLocationInDiscover &&
        c.profile?.latitudeApprox != null &&
        c.profile?.longitudeApprox != null
      ) {
        distanceKm = Number(
          haversineKm(
            viewerLat,
            viewerLng,
            c.profile.latitudeApprox,
            c.profile.longitudeApprox,
          ).toFixed(1),
        );
        if (distanceKm <= 3) geoScore = 15;
        else if (distanceKm <= 10) geoScore = 12;
        else if (distanceKm <= 25) geoScore = 8;
        else if (distanceKm <= 50) geoScore = 4;
      } else if (
        viewerCity &&
        c.showLocationInDiscover &&
        c.profile?.city?.trim().toLowerCase() === viewerCity
      ) {
        geoScore = 8;
      }

      const pres = presenceMap.get(c.id);
      const isOnline = pres?.status === 'ONLINE';
      const activeWithin24h =
        c.lastActiveAt != null &&
        nowMs - c.lastActiveAt.getTime() <= 24 * 60 * 60 * 1000;
      const presenceScore = isOnline ? 5 : activeWithin24h ? 3 : 0;

      if (distanceKm !== null && distanceKm <= 10) {
        reasons.push({
          weight: geoScore + presenceScore,
          text: `${distanceKm} km away`,
        });
      }

      // 4. Trust & follow-through reputation (0-15)
      const guffs = c.profile?.completedGuffsCount ?? 0;
      const trustScore =
        Math.min(10, Math.round(Math.log2(1 + guffs) * 3.5)) +
        (c.isVerifiedProfile ? 5 : 0);
      if (guffs >= 3) {
        reasons.push({
          weight: trustScore,
          text: `${guffs} completed Chiya Guffs`,
        });
      }

      // 5. Experience & stage balance (0-10)
      const expDiff = Math.abs(viewerExp - (c.profile?.experienceYears ?? 0));
      const stageScore = expDiff <= 2 ? 10 : expDiff <= 6 ? 7 : 4;

      const rawTotal =
        interestScore + skillScore + problemScore + geoScore + presenceScore + trustScore + stageScore;
      const synergyScore = Math.max(15, Math.min(99, rawTotal));

      const topReasons = reasons
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 3)
        .map((r) => r.text);

      if (topReasons.length === 0) {
        topReasons.push(c.profile?.profession ? `${c.profile.profession} in the community` : 'Active builder on Cup of Tea');
      }

      const firstName = (c.profile?.fullName ?? 'there').split(' ')[0];
      const suggestedIcebreaker = matchedProblemTitle
        ? `Hey ${firstName}! I noticed our overlap around "${matchedProblemTitle.slice(0, 48)}" — would love to grab a 30-min chiya and swap ideas.`
        : sharedTopics.length > 0
          ? `Hey ${firstName}! Saw we both care about ${sharedTopics.slice(0, 2).join(' & ')}. Up for a quick chiya this week to trade notes?`
          : `Hey ${firstName}! Your background in ${candidateSkills[0] || c.profile?.profession || 'building'} caught my eye — would love to connect over a cup of chiya.`;

      return {
        id: c.id,
        isVerifiedProfile: c.isVerifiedProfile,
        isOnline,
        lastSeenAt: pres?.lastSeenAt?.toISOString() ?? null,
        fullName: c.profile?.fullName ?? 'Member',
        avatarUrl: c.profile?.avatarUrl ?? null,
        city: c.showLocationInDiscover ? c.profile?.city ?? null : null,
        area: c.showLocationInDiscover ? c.profile?.area ?? null : null,
        distanceKm,
        profession: c.profile?.profession ?? null,
        experienceYears: c.profile?.experienceYears ?? 0,
        bio: c.profile?.bio ?? null,
        startupInterests: c.profile?.startupInterests ?? [],
        completedGuffsCount: guffs,
        skills: candidateSkills,
        interests: candidateInterests,
        synergyScore,
        matchReasons: topReasons,
        matchedProblemId,
        matchedProblemTitle,
        suggestedIcebreaker,
      };
    });

    return scored
      .sort((a, b) => b.synergyScore - a.synergyScore)
      .slice(0, limit);
  }

  async dismissSuggestion(viewerId: string, targetId: string) {
    if (viewerId === targetId) return { dismissed: false };
    await this.prisma.dismissedSuggestion.upsert({
      where: { viewerId_targetId: { viewerId, targetId } },
      create: { viewerId, targetId },
      update: {},
    });
    return { dismissed: true, targetId };
  }
}
