# Cup of Tea — Content Impression & Analytics Engine

## 1. Impression Counting Rules
- **Viewport & Dwell Threshold**: An impression is counted only when at least **50% of the post card** is continuously visible in the viewport for at least **1,000 ms (1 second)**.
  - Mobile (`FeedScreen.tsx`): Enforced natively via `FlatList` `viewabilityConfig={{ itemVisiblePercentThreshold: 50, minimumViewTime: 1000 }}`.
  - Web: Enforced via `IntersectionObserver` (`threshold: 0.5`) with a `1000ms` continuous dwell timer.
- **No Inflated Triggers**: API fetches, React component mounts/renders, pull-to-refresh re-renders, and back-navigation do not generate impressions.
- **Bot & Crawler Exclusion**: Server-side `User-Agent` inspection filters automated bots, crawlers, and headless clients (`BOT_UA_REGEX`).
- **Self-View Exclusion**: The post author's own views and engagements are excluded from both impression counts and engagement metrics.
- **Deduplication & Idempotency**:
  - Client batches events every 2 seconds to `POST /api/v1/analytics/impressions/batch`.
  - Server enforces both `eventKey` idempotency (`content_impressions.event_key` unique index) and a **30-minute session deduplication window** per `(viewer_id, target_type, target_id)`.

## 2. Unique Reach & Engagement Formulas
- **Unique Reach**: Tracked in `post_unique_reach` with `@@unique([targetType, targetId, viewerId])`.
- **Engagement Rate**: `(Reactions + Comments + Shares + Saves) / Impressions × 100`.
- **CTR**: `Post Clicks / Impressions × 100`.
- **Unique Actions**: `SAVE` and `FOLLOW` events are deduplicated once per `(actor, targetType, targetId)`. `PROFILE_VISIT` is deduplicated once per day.

## 3. Privacy & Retention
- **Author-Only Post Analytics**: `GET /api/v1/analytics/posts/:targetType/:postId` verifies `post.authorId === user.id` and rejects all other users with `403 Forbidden`.
- **Aggregated Audience Breakdown**: `GET /api/v1/analytics/me/audience` returns city/profession buckets only when at least **3 unique viewers** match a bucket, preventing individual identification.
- **Profile View Notifications**: `recordProfileView` deduplicates per `(viewer_id, target_user_id)` within a **24-hour window** to prevent notification spam.
- **Retention**: Raw `content_impressions` and `content_engagement_events` can be pruned after 180 days while retaining `post_daily_analytics` rollups indefinitely.
