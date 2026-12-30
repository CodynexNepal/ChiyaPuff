-- Performance composite indexes for Discover, Feed, Problems, Follows, and Messaging
CREATE INDEX IF NOT EXISTS "user_profiles_city_exp_guffs_idx"
  ON "user_profiles" ("city", "experience_years", "completed_guffs_count");

CREATE INDEX IF NOT EXISTS "user_profiles_geo_idx"
  ON "user_profiles" ("latitude_approx", "longitude_approx");

CREATE INDEX IF NOT EXISTS "problems_author_status_created_idx"
  ON "problems" ("author_id", "status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "guff_stories_visibility_published_idx"
  ON "guff_stories" ("visibility", "published_at" DESC);

CREATE INDEX IF NOT EXISTS "guff_stories_author_visibility_published_idx"
  ON "guff_stories" ("author_id", "visibility", "published_at" DESC);

CREATE INDEX IF NOT EXISTS "follows_following_created_idx"
  ON "follows" ("following_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "messages_conv_seq_desc_idx"
  ON "messages" ("conversation_id", "seq" DESC);

CREATE INDEX IF NOT EXISTS "conversation_members_user_unread_idx"
  ON "conversation_members" ("user_id", "left_at", "archived_at", "unread_count");
