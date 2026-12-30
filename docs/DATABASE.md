# Chiya Guff — Database Architecture

Normalized PostgreSQL schema managed via Prisma ORM (`backend/prisma/schema.prisma`).

## Core Entities (25 Tables)

| Domain | Tables | Key Constraints & Indexes |
|---|---|---|
| Identity & Profiles | `users`, `user_profiles`, `user_interests`, `user_skills`, `categories` | Unique email, soft-delete/status, fuzzy city/area only (no public exact lat/lng), GIN/composite indexes on profession & city |
| Proposals & Meetups | `proposals`, `proposal_history`, `meetups`, `meetup_participants`, `meetup_confirmations` | Strict state machine (`PENDING`, `ACCEPTED`, `REJECTED`, `COUNTER_PROPOSED`, `CONFIRMED`, `CANCELLED`, `COMPLETED`, `EXPIRED`); transactional meetup creation on mutual confirmation; unique `(meetup_id, user_id)` confirmations |
| Problem of the Day | `problems`, `problem_interests`, `problem_comments` | Status (`OPEN`, `IN_DISCUSSION`, `RESOLVED`, `ARCHIVED`); unique `(problem_id, user_id)` interest |
| Guff Stories | `guff_stories`, `story_participants`, `story_media` | Draft/Published/Archived visibility; mutual participant consent (`consent_status`: `PENDING`, `APPROVED`, `DECLINED`) before co-branded display; image-only media (`IMAGE` type, no video) |
| Community Feed & Social | `follows`, `reactions`, `comments` | Unique `(follower_id, following_id)`; unique `(user_id, target_type, target_id)` on `reactions` ensuring 1 active reaction (`LIKE`/`DISLIKE`) per user per post; self-referential `parent_id` for nested comment replies |
| Notifications | `notifications`, `notification_preferences` | Read timestamps, typed payloads, channel preferences (push, in-app, email) |
| Safety & Governance | `reports`, `blocks`, `moderation_actions`, `audit_logs` | Unique `(blocker_id, blocked_id)`; immutable `audit_logs` recording actor, action, entity, metadata, IP |

## State Machines & Transactional Guarantees

### Chiya Proposal Lifecycle
- `PENDING` → `ACCEPTED` | `REJECTED` | `COUNTER_PROPOSED` | `CANCELLED` | `EXPIRED`
- `COUNTER_PROPOSED` → `ACCEPTED` | `REJECTED` | `COUNTER_PROPOSED` | `CANCELLED` | `EXPIRED`
- `ACCEPTED` → `CONFIRMED` | `CANCELLED` (when both participants confirm final details, a `Meetup` + `MeetupParticipant` rows + scheduled reminder job are created atomically inside `prisma.$transaction`).
- `CONFIRMED` → `COMPLETED` | `CANCELLED`

Invalid transitions are rejected with `409 Conflict` (`INVALID_STATE_TRANSITION`) and every valid transition appends an immutable row to `proposal_history`.
