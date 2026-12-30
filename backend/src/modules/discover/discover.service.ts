import { Injectable } from '@nestjs/common';
import { AccountStatus, Prisma, ProfileVisibility } from '@prisma/client';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { DiscoverQueryDto } from './dto/discover.dto';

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
          ...(query.q
            ? {
                OR: [
                  { fullName: { contains: query.q, mode: 'insensitive' } },
                  { profession: { contains: query.q, mode: 'insensitive' } },
                  { bio: { contains: query.q, mode: 'insensitive' } },
                  { city: { contains: query.q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
      },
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
}
