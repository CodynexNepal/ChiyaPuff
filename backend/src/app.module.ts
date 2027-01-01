import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { join } from 'path';
import { TokenBucketGuard } from './common/guards/token-bucket.guard';
import { APP_GUARD } from '@nestjs/core';
import { CommonModule } from './common/common.module';
import { PrismaModule } from './database/prisma.module';
import { EventsModule } from './events/events.module';
import { JobsModule } from './jobs/jobs.module';
import { MeetupReminderJob } from './jobs/meetup-reminder.job';
import { AdminModule } from './modules/admin/admin.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuthModule } from './modules/auth/auth.module';
import { CommentsModule } from './modules/comments/comments.module';
import { DiscoverModule } from './modules/discover/discover.module';
import { FeedModule } from './modules/feed/feed.module';
import { FollowsModule } from './modules/follows/follows.module';
import { HealthModule } from './modules/health/health.module';
import { MeetupsModule } from './modules/meetups/meetups.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ProblemsModule } from './modules/problems/problems.module';
import { ProfilesModule } from './modules/profiles/profiles.module';
import { ProposalsModule } from './modules/proposals/proposals.module';
import { ReactionsModule } from './modules/reactions/reactions.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ReputationModule } from './modules/reputation/reputation.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { StoriesModule } from './modules/stories/stories.module';
import { CirclesModule } from './modules/circles/circles.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        join(process.cwd(), '.env'),
        join(process.cwd(), 'backend', '.env'),
        join(__dirname, '..', '.env'),
        join(__dirname, '..', '..', '.env'),
      ],
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    CommonModule,
    EventsModule,
    JobsModule,
    NotificationsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    ProfilesModule,
    DiscoverModule,
    ProposalsModule,
    MeetupsModule,
    MessagingModule,
    ProblemsModule,
    StoriesModule,
    FeedModule,
    ReactionsModule,
    CommentsModule,
    FollowsModule,
    ReportsModule,
    RoomsModule,
    ReputationModule,
    CirclesModule,
    UploadsModule,
    AdminModule,
    AnalyticsModule,
  ],
  providers: [
    MeetupReminderJob,
    {
      provide: APP_GUARD,
      useClass: TokenBucketGuard,
    },
  ],
})
export class AppModule {}
