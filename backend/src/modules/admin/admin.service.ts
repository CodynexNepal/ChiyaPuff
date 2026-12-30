import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AccountStatus,
  ModerationActionType,
  NotificationType,
  UserRole,
} from '@prisma/client';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuditService } from '../../common/services/audit.service';
import { PrismaService } from '../../database/prisma.service';
import { JobQueueService } from '../../jobs/job-queue.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  BroadcastNotificationDto,
  CreateCategoryDto,
  ModerateProblemDto,
  ModerateStoryDto,
  ResolveReportDto,
  UpdateCategoryDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
  VerifyUserDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly jobQueue: JobQueueService,
  ) {}

  async getOverviewAnalytics() {
    const [
      totalUsers,
      activeUsers,
      totalProposals,
      confirmedMeetups,
      completedMeetups,
      openProblems,
      publishedStories,
      openReports,
    ] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: AccountStatus.ACTIVE } }),
      this.prisma.proposal.count(),
      this.prisma.meetup.count({ where: { status: 'SCHEDULED' } }),
      this.prisma.meetup.count({ where: { status: 'COMPLETED' } }),
      this.prisma.problem.count({ where: { status: { in: ['OPEN', 'IN_DISCUSSION'] } } }),
      this.prisma.guffStory.count({ where: { visibility: 'PUBLIC' } }),
      this.prisma.report.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } }),
    ]);

    return {
      totalUsers,
      activeUsers,
      totalProposals,
      confirmedMeetups,
      completedMeetups,
      openProblems,
      publishedStories,
      openReports,
    };
  }

  async listUsers(query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          emailVerified: true,
          isVerifiedProfile: true,
          createdAt: true,
          profile: { select: { fullName: true, city: true, profession: true, completedGuffsCount: true } },
        },
      }),
      this.prisma.user.count(),
    ]);
    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async updateUserStatus(actorId: string, targetUserId: string, dto: UpdateUserStatusDto) {
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { status: dto.status },
      select: { id: true, email: true, status: true },
    });

    const actionType =
      dto.status === AccountStatus.BANNED
        ? ModerationActionType.BAN_USER
        : dto.status === AccountStatus.SUSPENDED
          ? ModerationActionType.SUSPEND_USER
          : ModerationActionType.RESTORE_USER;

    await this.prisma.moderationAction.create({
      data: {
        actorId,
        actionType,
        targetType: 'USER',
        targetId: targetUserId,
        reason: dto.reason,
      },
    });
    await this.audit.log({
      actorId,
      action: `ADMIN_${actionType}`,
      entityType: 'USER',
      entityId: targetUserId,
      metadata: { reason: dto.reason },
    });

    return updated;
  }

  async verifyUser(actorId: string, targetUserId: string, dto: VerifyUserDto) {
    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { isVerifiedProfile: dto.isVerifiedProfile },
      select: { id: true, isVerifiedProfile: true },
    });
    await this.audit.log({
      actorId,
      action: dto.isVerifiedProfile ? 'ADMIN_VERIFY_USER' : 'ADMIN_UNVERIFY_USER',
      entityType: 'USER',
      entityId: targetUserId,
    });
    return updated;
  }

  async updateUserRole(actorId: string, actorRole: UserRole, targetUserId: string, dto: UpdateUserRoleDto) {
    if (actorRole !== UserRole.SUPER_ADMIN && dto.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only SUPER_ADMIN can assign SUPER_ADMIN role',
      });
    }
    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { role: dto.role },
      select: { id: true, role: true },
    });
    await this.audit.log({
      actorId,
      action: 'ADMIN_UPDATE_ROLE',
      entityType: 'USER',
      entityId: targetUserId,
      metadata: { role: dto.role },
    });
    return updated;
  }

  async listProposals(query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.proposal.findMany({
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          sender: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          recipient: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
      }),
      this.prisma.proposal.count(),
    ]);
    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async listMeetups(query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.meetup.findMany({
        skip,
        take: query.limit,
        orderBy: { scheduledAt: 'desc' },
        include: {
          participants: {
            include: { user: { select: { id: true, profile: { select: { fullName: true } } } } },
          },
        },
      }),
      this.prisma.meetup.count(),
    ]);
    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async listStories(query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.guffStory.findMany({
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          author: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
      }),
      this.prisma.guffStory.count(),
    ]);
    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async moderateStory(actorId: string, storyId: string, dto: ModerateStoryDto) {
    const updated = await this.prisma.guffStory.update({
      where: { id: storyId },
      data: { visibility: dto.visibility },
    });
    await this.prisma.moderationAction.create({
      data: {
        actorId,
        actionType: dto.visibility === 'REMOVED' ? ModerationActionType.REMOVE_STORY : ModerationActionType.HIDE_STORY,
        targetType: 'STORY',
        targetId: storyId,
        reason: dto.reason,
      },
    });
    await this.audit.log({
      actorId,
      action: 'ADMIN_MODERATE_STORY',
      entityType: 'STORY',
      entityId: storyId,
      metadata: { visibility: dto.visibility, reason: dto.reason },
    });
    return updated;
  }

  async listProblems(query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.problem.findMany({
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          author: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          category: true,
        },
      }),
      this.prisma.problem.count(),
    ]);
    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async moderateProblem(actorId: string, problemId: string, dto: ModerateProblemDto) {
    const updated = await this.prisma.problem.update({
      where: { id: problemId },
      data: { status: dto.status },
    });
    await this.audit.log({
      actorId,
      action: 'ADMIN_MODERATE_PROBLEM',
      entityType: 'PROBLEM',
      entityId: problemId,
      metadata: { status: dto.status, reason: dto.reason },
    });
    return updated;
  }

  async deleteComment(actorId: string, commentId: string) {
    await this.prisma.comment.update({
      where: { id: commentId },
      data: { isDeleted: true, content: '[removed by moderator]' },
    });
    await this.audit.log({
      actorId,
      action: 'ADMIN_DELETE_COMMENT',
      entityType: 'COMMENT',
      entityId: commentId,
    });
    return { deleted: true };
  }

  async listReports(query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.report.findMany({
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          reporter: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
      }),
      this.prisma.report.count(),
    ]);
    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async resolveReport(actorId: string, reportId: string, dto: ResolveReportDto) {
    const updated = await this.prisma.report.update({
      where: { id: reportId },
      data: {
        status: dto.status,
        resolvedBy: actorId,
        resolution: dto.resolution,
        resolvedAt: new Date(),
      },
    });
    await this.audit.log({
      actorId,
      action: 'ADMIN_RESOLVE_REPORT',
      entityType: 'REPORT',
      entityId: reportId,
      metadata: { status: dto.status, resolution: dto.resolution },
    });
    return updated;
  }

  async listCategories() {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  async createCategory(actorId: string, dto: CreateCategoryDto) {
    const slug = dto.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const category = await this.prisma.category.create({
      data: { name: dto.name.trim(), slug, description: dto.description?.trim() },
    });
    await this.audit.log({
      actorId,
      action: 'ADMIN_CREATE_CATEGORY',
      entityType: 'CATEGORY',
      entityId: category.id,
    });
    return category;
  }

  async updateCategory(actorId: string, id: string, dto: UpdateCategoryDto) {
    const category = await this.prisma.category.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description?.trim(),
        isActive: dto.isActive,
      },
    });
    await this.audit.log({
      actorId,
      action: 'ADMIN_UPDATE_CATEGORY',
      entityType: 'CATEGORY',
      entityId: id,
    });
    return category;
  }

  async broadcastNotification(actorId: string, dto: BroadcastNotificationDto) {
    const activeUsers = await this.prisma.user.findMany({
      where: { status: AccountStatus.ACTIVE },
      select: { id: true },
      take: 500,
    });
    const userIds = activeUsers.map((u) => u.id);
    const chunkSize = 50;
    for (let i = 0; i < userIds.length; i += chunkSize) {
      await this.jobQueue.enqueue('admin-broadcast', {
        title: dto.title,
        body: dto.body,
        userIds: userIds.slice(i, i + chunkSize),
      });
    }
    await this.audit.log({
      actorId,
      action: 'ADMIN_BROADCAST_NOTIFICATION',
      entityType: 'NOTIFICATION',
      metadata: { title: dto.title, recipients: activeUsers.length },
    });
    return { sentCount: activeUsers.length, queued: true };
  }

  getQueueStats() {
    return this.jobQueue.getStats();
  }

  async listAuditLogs(query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, email: true, role: true } },
        },
      }),
      this.prisma.auditLog.count(),
    ]);
    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }
}
