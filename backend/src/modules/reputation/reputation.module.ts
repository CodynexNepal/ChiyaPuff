import { Controller, Get, Module, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReputationEventType } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PrismaService } from '../../database/prisma.service';

@ApiTags('Reputation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reputation')
export class ReputationController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':userId')
  async getReputation(@Param('userId') userId: string) {
    const events = await this.prisma.reputationEvent.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    const meetupsKept = events.filter((e) => e.type === ReputationEventType.MEETUP_KEPT).length;
    const helpConfirmed = events.filter((e) => e.type === ReputationEventType.HELP_CONFIRMED).length;
    const projectsShipped = events.filter((e) => e.type === ReputationEventType.PROJECT_SHIPPED).length;

    return {
      summary: {
        meetupsKept,
        helpConfirmed,
        projectsShipped,
      },
      evidence: events,
    };
  }
}

@Module({
  controllers: [ReputationController],
})
export class ReputationModule {}
