import {
  Body,
  Controller,
  Get,
  Headers,
  Module,
  Param,
  ParseEnumPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TargetType } from '@prisma/client';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AnalyticsService } from './analytics.service';
import {
  AnalyticsRangeQueryDto,
  RecordEngagementEventDto,
  RecordImpressionsBatchDto,
} from './dto/analytics.dto';

@ApiTags('Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @RateLimit({ name: 'analytics-impressions', capacity: 30, refillPerSecond: 1, keyBy: 'user' })
  @Post('impressions/batch')
  recordImpressionsBatch(
    @CurrentUser() user: AuthUser,
    @Body() dto: RecordImpressionsBatchDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.analyticsService.recordImpressionsBatch(user.id, dto, userAgent);
  }

  @RateLimit({ name: 'analytics-events', capacity: 40, refillPerSecond: 1, keyBy: 'user' })
  @Post('events')
  recordEngagementEvent(
    @CurrentUser() user: AuthUser,
    @Body() dto: RecordEngagementEventDto,
  ) {
    return this.analyticsService.recordEngagementEvent(user.id, dto);
  }

  @Get('posts/:targetType/:postId')
  getPostAnalytics(
    @CurrentUser() user: AuthUser,
    @Param('targetType', new ParseEnumPipe(TargetType)) targetType: TargetType,
    @Param('postId') postId: string,
    @Query() query: AnalyticsRangeQueryDto,
  ) {
    return this.analyticsService.getPostAnalytics(user.id, targetType, postId, query);
  }

  @Get('me')
  getProfileAnalytics(
    @CurrentUser() user: AuthUser,
    @Query() query: AnalyticsRangeQueryDto,
  ) {
    return this.analyticsService.getProfileAnalytics(user.id, query);
  }

  @Get('me/top-posts')
  getTopPosts(
    @CurrentUser() user: AuthUser,
    @Query() query: AnalyticsRangeQueryDto,
  ) {
    return this.analyticsService.getTopPosts(user.id, query);
  }

  @Get('me/audience')
  getAudienceBreakdown(
    @CurrentUser() user: AuthUser,
    @Query() query: AnalyticsRangeQueryDto,
  ) {
    return this.analyticsService.getAudienceBreakdown(user.id, query);
  }

  @Get('me/impact')
  getImpactFunnel(
    @CurrentUser() user: AuthUser,
    @Query() query: AnalyticsRangeQueryDto,
  ) {
    return this.analyticsService.getImpactFunnel(user.id, query);
  }
}

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
