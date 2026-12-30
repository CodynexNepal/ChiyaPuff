import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConsentStatus, NotificationType, StoryVisibility } from '@prisma/client';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { RealtimeService } from '../../events/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateStoryDto, StoryConsentDto, UpdateStoryDto } from './dto/stories.dto';

@Injectable()
export class StoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  async create(authorId: string, dto: CreateStoryDto) {
    const participantIds = (dto.participantIds ?? []).filter((id) => id !== authorId);
    const visibility = dto.visibility ?? StoryVisibility.DRAFT;

    const story = await this.prisma.guffStory.create({
      data: {
        authorId,
        meetupId: dto.meetupId,
        title: dto.title.trim(),
        summary: dto.summary.trim(),
        content: dto.content.trim(),
        discussionTopics: dto.discussionTopics ?? [],
        keyTakeaways: dto.keyTakeaways ?? [],
        conclusions: dto.conclusions?.trim(),
        lessons: dto.lessons?.trim(),
        collaborationOutcome: dto.collaborationOutcome?.trim(),
        visibility,
        publishedAt: visibility === StoryVisibility.PUBLIC ? new Date() : null,
        participants: {
          create: participantIds.map((userId) => ({
            userId,
            consentStatus: ConsentStatus.PENDING,
          })),
        },
        media: {
          create: (dto.imageUrls ?? []).map((imageUrl, idx) => ({
            imageUrl,
            sortOrder: idx,
          })),
        },
      },
      include: {
        participants: true,
        media: true,
      },
    });

    for (const pid of participantIds) {
      await this.notifications.createNotification({
        userId: pid,
        type: NotificationType.STORY_TAGGED,
        title: 'You were tagged in a Guff Story',
        body: `Review and approve your tag on "${story.title}".`,
        data: { storyId: story.id },
      });
    }

    this.realtime.emit({ topic: 'stories' });
    this.realtime.emit({ topic: 'feed' });
    return story;
  }

  async list(viewerId: string, query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const where = {
      OR: [
        { visibility: StoryVisibility.PUBLIC },
        { authorId: viewerId },
      ],
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.guffStory.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
          media: { orderBy: { sortOrder: 'asc' } },
          participants: {
            where: { consentStatus: ConsentStatus.APPROVED },
            include: {
              user: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true } } } },
            },
          },
        },
      }),
      this.prisma.guffStory.count({ where }),
    ]);

    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async getById(viewerId: string, id: string) {
    const story = await this.prisma.guffStory.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true, profession: true } } } },
        media: { orderBy: { sortOrder: 'asc' } },
        participants: {
          include: {
            user: { select: { id: true, profile: { select: { fullName: true, avatarUrl: true } } } },
          },
        },
      },
    });

    if (!story) {
      throw new NotFoundException({ code: 'STORY_NOT_FOUND', message: 'Story not found' });
    }
    if (story.visibility === StoryVisibility.DRAFT && story.authorId !== viewerId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Story is a private draft' });
    }
    this.realtime.emit({ topic: 'stories' });
    this.realtime.emit({ topic: 'feed' });
    return story;
  }

  async update(userId: string, id: string, dto: UpdateStoryDto) {
    const existing = await this.prisma.guffStory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'STORY_NOT_FOUND', message: 'Story not found' });
    if (existing.authorId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the author can edit this story' });
    }

    return this.prisma.guffStory.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        summary: dto.summary?.trim(),
        content: dto.content?.trim(),
        discussionTopics: dto.discussionTopics,
        keyTakeaways: dto.keyTakeaways,
        conclusions: dto.conclusions?.trim(),
        lessons: dto.lessons?.trim(),
        collaborationOutcome: dto.collaborationOutcome?.trim(),
        visibility: dto.visibility,
      },
    });
  }

  async publish(userId: string, id: string) {
    const existing = await this.prisma.guffStory.findUnique({
      where: { id },
      include: { participants: true },
    });
    if (!existing) throw new NotFoundException({ code: 'STORY_NOT_FOUND', message: 'Story not found' });
    if (existing.authorId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the author can publish this story' });
    }

    if (
      existing.meetupId &&
      existing.participants.length > 0 &&
      !existing.participants.every((p) => p.consentStatus === ConsentStatus.APPROVED)
    ) {
      throw new BadRequestException({
        code: 'PARTICIPANT_CONSENT_REQUIRED',
        message: 'All tagged meetup participants must approve before publishing as a shared story',
      });
    }

    return this.prisma.guffStory.update({
      where: { id },
      data: { visibility: StoryVisibility.PUBLIC, publishedAt: new Date() },
    });
  }

  async respondConsent(userId: string, storyId: string, dto: StoryConsentDto) {
    const tag = await this.prisma.storyParticipant.findUnique({
      where: { storyId_userId: { storyId, userId } },
    });
    if (!tag) {
      throw new NotFoundException({ code: 'TAG_NOT_FOUND', message: 'You are not tagged on this story' });
    }
    return this.prisma.storyParticipant.update({
      where: { id: tag.id },
      data: { consentStatus: dto.consentStatus, respondedAt: new Date() },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.guffStory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'STORY_NOT_FOUND', message: 'Story not found' });
    if (existing.authorId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only the author can delete this story' });
    }
    await this.prisma.guffStory.delete({ where: { id } });
    return { deleted: true };
  }
}
