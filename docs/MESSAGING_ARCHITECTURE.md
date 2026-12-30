# Chiya Puff — Real-Time Messaging Platform Architecture & Plan

## 1. Phase 1: Existing Project Audit

### 1.1 Workspace Structure
- `app/`: React Native (`0.88.2`) + Expo (`~58.1.5`) + TypeScript + React Navigation (`@react-navigation/native`, `@react-navigation/bottom-tabs`, `@react-navigation/native-stack`) + Zustand (`5.0.2`) + Axios (`1.7.9`) + React Hook Form + Yup + `expo-secure-store` + `expo-audio` + `expo-notifications` + `expo-image-picker`.
- `backend/`: NestJS (`10.4.15`) + TypeScript + Prisma (`5.22.0`) + PostgreSQL (Neon) + `ioredis` (`5.4.1`) + BullMQ (`6.9.8`) + `CircuitBreakerRegistry` + `TokenBucketRateLimiter` + `EventsModule` (SSE) + S3-compatible object storage (`@aws-sdk/client-s3`).
- `dashboard/`: Next.js (`15.1.3`) + React (`19.0.0`) + TypeScript + Tailwind CSS (`3.4.17`) + Axios + React Hook Form + Yup.

### 1.2 Reusable Existing Foundations (No Duplication)
- **Identities & Auth**: `User`, `UserProfile`, `JwtAuthGuard`, `RolesGuard`, refresh token rotation, and `expo-secure-store` / `HttpOnly` cookies remain the single source of truth.
- **Safety & Trust**: `Block` (`blocks`), `Report` (`reports`), and `AuditLog` (`audit_logs`) are reused directly by the messaging engine to enforce block checks and moderation without exposing private message content to admins.
- **Resilience & Async Infrastructure**: `RedisService`, `JobQueueService` (BullMQ), `CircuitBreakerRegistry`, and `TokenBucketRateLimiter` will back presence, WebSocket pub/sub, notification retries, and media/push jobs.

---

## 2. Target Real-Time Messaging Architecture

### 2.1 Modular Service Boundary
All backend messaging code will live inside a dedicated, loosely coupled bounded context:
```text
backend/src/modules/messaging/
├── messaging.module.ts
├── gateways/          # Socket.IO gateway (auth, heartbeat, typing, presence, ack, sync)
├── controllers/       # REST APIs (/api/v1/messaging/*) for history, search, groups, media
├── services/          # Conversation, Message, Receipt, Group, Presence, Media, Search
├── dto/               # Strict class-validator DTOs
└── entities/          # Domain types & cursor helpers
```
Communicating with `NotificationsModule`, `UsersModule`, and `AdminModule` via well-defined NestJS service interfaces allows future extraction into an independent microservice.

### 2.2 Dual-Plane Delivery & Durability
- **WebSocket Control & Real-Time Plane (Socket.IO + Redis Adapter)**:
  - JWT-authenticated handshake (`socket.handshake.auth.token` or `cg_access_token` cookie).
  - Persistent rooms per conversation (`conv:<conversationId>`) and per user (`user:<userId>`) for multi-device fan-out.
  - Ephemeral typing indicators, online/offline presence, and `lastSeen` stored in Redis with TTLs.
  - Heartbeat & automatic reconnection with cursor-based delta sync (`afterSeq` / `afterCreatedAt`).
- **PostgreSQL Authoritative Persistence Plane**:
  - Client generates `clientMessageId` (UUIDv4) before sending.
  - Server enforces `(conversationId, senderId, clientMessageId)` uniqueness for idempotent persistence, assigns monotonic per-conversation `seq` + authoritative `createdAt`, and emits `message:ack` (`SENT`) back to all sender devices.
  - Delivery (`DELIVERED`) and Read (`READ`) receipts are persisted in `message_receipts` and broadcast in real time.
  - Mobile client maintains an offline outgoing queue in Zustand (persisted safely) with exponential backoff retry so messages never disappear offline.

### 2.3 Security, Privacy & Encryption Roadmap
- **Transport & Auth**: TLS in transit, JWT + refresh token rotation, per-device `UserSession` / `Device` tracking with revocation, `TokenBucketRateLimiter` on message send / group invite / upload endpoints, and backend RBAC checks on every group/conversation action.
- **Admin Privacy Boundary**: Admin dashboard tracks aggregate metrics (active connections, message throughput, delivery failures, storage usage, abuse reports) and metadata—**never** raw private message content.
- **E2EE Architecture (Signal Protocol)**: Evaluated X3DH + Double Ratchet (1:1) and Sender Keys (groups). Phase 1–11 deliver TLS + server-validated access control + device sessions; E2EE key bundles (`IdentityKey`, `SignedPreKey`, `OneTimePreKey`), safety-number verification, and multi-device key sync will only be marked complete once implemented and verified with automated cryptographic tests.

### 2.4 Scaling & Load-Testing Strategy
- **Target Progression**: `1,000` concurrent connections (single-node + Redis) → `10,000` concurrent connections (horizontally scaled NestJS pods behind Nginx WebSocket sticky/hash routing + `@socket.io/redis-adapter`) → `100,000+` (partitioned Redis clusters + read replicas + dedicated media CDN).
- **Load Testing (`k6`)**: Automated k6 scripts measuring p50/p95/p99 message delivery latency, WebSocket handshake & reconnect stability, PostgreSQL query latency, Redis pub/sub throughput, and Node.js event-loop lag.

---

## 3. Phased Execution Plan (Phases 1–14)

| Phase | Scope | Key Deliverables |
|---|---|---|
| **Phase 1** | Project Inspection & Architecture | Audit existing codebase, document architecture & phased plan (`MESSAGING_ARCHITECTURE.md`) |
| **Phase 2** | Database Schema & Migrations | Prisma models (`Device`, `UserSession`, `Conversation`, `ConversationMember`, `Message`, `MessageReceipt`, `MessageReaction`, `MessageBookmark`, `Attachment`, `GroupInvitation`, `PushToken`, `UserPresence`) + indexes & migrations |
| **Phase 3** | Device & Session Management | Device registration, session listing & revocation, multi-device tracking |
| **Phase 4** | WebSocket Messaging Engine | Socket.IO gateway, JWT socket auth, Redis presence/typing, heartbeat, cursor sync |
| **Phase 5** | Persistent Private Chat | 1:1 conversations, idempotent send, reply, forward, edit, delete (me/everyone), pin, star, reactions, archive, mute, clear |
| **Phase 6** | Delivery & Read Receipts | `SENDING → SENT → DELIVERED → READ → FAILED` lifecycle, per-message & bulk read cursors |
| **Phase 7** | Group Conversations | Groups, multiple admins, member permissions, invite links, join requests, announcements, `@mentions`, group read receipts |
| **Phase 8** | Media & Voice Messaging | S3 upload/signed proxy for images, videos, audio, voice notes, docs/PDFs, location & contact sharing; mobile voice recorder & waveform |
| **Phase 9** | Push Notifications | FCM/APNs multi-device dispatch, active-conversation suppression, mute respect, deduplication, BullMQ retries |
| **Phase 10** | Search & Offline Sync | PostgreSQL full-text/indexed search (conversations, messages, media, dates) + mobile offline queue & delta sync |
| **Phase 11** | Admin Dashboard | Next.js analytics (Recharts), user/group/report/job/health monitoring with strict content privacy |
| **Phase 12** | Security & Automated Tests | Unit, integration, WebSocket, multi-device, offline recovery, group permission, and block-enforcement tests |
| **Phase 13** | Load Testing & Optimization | `k6` WebSocket + REST load tests, query & index tuning, memory/event-loop profiling |
| **Phase 14** | Production Deployment | Dockerfiles, `docker-compose`, Nginx WebSocket proxy config, `.env.example`, deployment docs |
