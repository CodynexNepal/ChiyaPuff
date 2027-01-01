import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma, ProblemStatus } from '@prisma/client';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeService } from '../../events/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreateProblemCommentDto,
  CreateProblemDto,
  ListProblemsQueryDto,
  ProblemInterestDto,
  UpdateProblemDto,
} from './dto/problems.dto';

@Injectable()
export class ProblemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  async create(authorId: string, dto: CreateProblemDto) {
    const created = await this.prisma.problem.create({
      data: {
        authorId,
        categoryId: dto.categoryId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        location: dto.location?.trim(),
        requiredSkills: dto.requiredSkills ?? [],
        expectedOutcome: dto.expectedOutcome.trim(),
        ...(dto.opportunityCategory ? { opportunityCategory: dto.opportunityCategory } : {}),
        ...(dto.opportunityMeta ? { opportunityMeta: dto.opportunityMeta as Prisma.InputJsonValue } : {}),
      },
      include: {
        author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
        category: true,
      },
    });
    this.realtime.emit({ topic: 'problems' });
    this.realtime.emit({ topic: 'feed' });
    return created;
  }

  async list(query: ListProblemsQueryDto) {
    const where: Prisma.ProblemWhereInput = {
      status: query.status ? (query.status as ProblemStatus) : { not: ProblemStatus.ARCHIVED },
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.opportunityCategory ? { opportunityCategory: query.opportunityCategory } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.problem.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          category: true,
          _count: { select: { interests: true, comments: true } },
        },
      }),
      this.prisma.problem.count({ where }),
    ]);

    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async getById(id: string) {
    const problem = await this.prisma.problem.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
        category: true,
        interests: {
          include: {
            user: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          },
        },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: {
            author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          },
        },
      },
    });
    if (!problem) {
      throw new NotFoundException({ code: 'PROBLEM_NOT_FOUND', message: 'Problem not found' });
    }
    return problem;
  }

  async update(userId: string, id: string, dto: UpdateProblemDto) {
    const existing = await this.prisma.problem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'PROBLEM_NOT_FOUND', message: 'Problem not found' });
    if (existing.authorId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the author can edit this problem' });
    }

    return this.prisma.problem.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.location !== undefined ? { location: dto.location.trim() } : {}),
        ...(dto.requiredSkills !== undefined ? { requiredSkills: dto.requiredSkills } : {}),
        ...(dto.expectedOutcome !== undefined ? { expectedOutcome: dto.expectedOutcome.trim() } : {}),
      },
    });
  }

  async resolve(userId: string, id: string) {
    const existing = await this.prisma.problem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'PROBLEM_NOT_FOUND', message: 'Problem not found' });
    if (existing.authorId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the author can resolve this problem' });
    }

    return this.prisma.problem.update({
      where: { id },
      data: { status: ProblemStatus.RESOLVED, resolvedAt: new Date() },
    });
  }

  async expressInterest(userId: string, problemId: string, dto: ProblemInterestDto) {
    const problem = await this.prisma.problem.findUnique({ where: { id: problemId } });
    if (!problem) throw new NotFoundException({ code: 'PROBLEM_NOT_FOUND', message: 'Problem not found' });

    const interest = await this.prisma.problemInterest.upsert({
      where: { problemId_userId: { problemId, userId } },
      create: { problemId, userId, note: dto.note?.trim() },
      update: { note: dto.note?.trim() },
    });

    if (problem.authorId !== userId) {
      await this.notifications.createNotification({
        userId: problem.authorId,
        type: NotificationType.PROBLEM_ACTIVITY,
        title: 'Someone is interested in your problem',
        body: `A member expressed interest in "${problem.title}".`,
        data: { problemId },
      });
    }

    return interest;
  }

  async withdrawInterest(userId: string, problemId: string) {
    await this.prisma.problemInterest.deleteMany({ where: { problemId, userId } });
    return { removed: true };
  }

  async addComment(userId: string, problemId: string, dto: CreateProblemCommentDto) {
    const problem = await this.prisma.problem.findUnique({ where: { id: problemId } });
    if (!problem) throw new NotFoundException({ code: 'PROBLEM_NOT_FOUND', message: 'Problem not found' });

    const comment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.problemComment.create({
        data: {
          problemId,
          authorId: userId,
          content: dto.content.trim(),
          isSolution: dto.isSolution ?? false,
        },
        include: {
          author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
        },
      });
      if (problem.status === ProblemStatus.OPEN) {
        await tx.problem.update({
          where: { id: problemId },
          data: { status: ProblemStatus.IN_DISCUSSION },
        });
      }
      return created;
    });

    if (problem.authorId !== userId) {
      await this.notifications.createNotification({
        userId: problem.authorId,
        type: NotificationType.PROBLEM_ACTIVITY,
        title: dto.isSolution ? 'New solution suggested' : 'New discussion on your problem',
        body: `"${problem.title}" received a new response.`,
        data: { problemId },
      });
    }

    return comment;
  }

  async updateComment(userId: string, problemId: string, commentId: string, content: string) {
    const existing = await this.prisma.problemComment.findUnique({ where: { id: commentId } });
    if (!existing || existing.problemId !== problemId) {
      throw new NotFoundException({ code: 'COMMENT_NOT_FOUND', message: 'Comment not found' });
    }
    if (existing.authorId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Cannot edit another user comment' });
    }
    return this.prisma.problemComment.update({
      where: { id: commentId },
      data: { content: content.trim() },
      include: {
        author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
      },
    });
  }

  async removeComment(userId: string, problemId: string, commentId: string) {
    const existing = await this.prisma.problemComment.findUnique({ where: { id: commentId } });
    if (!existing || existing.problemId !== problemId) {
      throw new NotFoundException({ code: 'COMMENT_NOT_FOUND', message: 'Comment not found' });
    }
    if (existing.authorId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Cannot delete another user comment' });
    }
    await this.prisma.problemComment.delete({ where: { id: commentId } });
    return { deleted: true, id: commentId };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.problem.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({ code: 'PROBLEM_NOT_FOUND', message: 'Problem not found' });
    }
    if (existing.authorId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the author can delete this problem' });
    }
    await this.prisma.problem.delete({ where: { id } });
    return { deleted: true, id };
  }
}
