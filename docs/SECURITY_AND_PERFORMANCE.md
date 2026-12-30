# Chiya Guff — Security & Performance Report

## Security Controls Verified
1. **Authentication & Token Storage**:
   - Passwords hashed with `bcryptjs` (cost 12).
   - Refresh tokens hashed at rest in `users.refresh_token_hash` and rotated on refresh.
   - Mobile app stores tokens exclusively in `expo-secure-store` (iOS Keychain / Android Keystore).
2. **Authorization & RBAC**:
   - `JwtAuthGuard` verifies active account status on every protected route.
   - `RolesGuard` enforces `MODERATOR`, `ADMIN`, `SUPER_ADMIN` on `/api/v1/admin/*`.
3. **Input Validation & Abuse Prevention**:
   - Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`).
   - `helmet()` security headers + global `ThrottlerGuard` (120 req/min).
   - Image-only uploads (`image/jpeg`, `image/png`, `image/webp`) with 5 MB size cap; video uploads rejected.
4. **Privacy**:
   - Public coordinates rounded to ~1.1 km (`latitude_approx`, `longitude_approx`) and hidden when `show_location_in_discover = false`.
   - Mutual blocking removes follow relationships and excludes blocked users from Discovery, Feed, and Proposals.

## Performance Controls
1. **Database Indexing**: Composite indexes on `proposals(sender_id, status)`, `proposals(recipient_id, status)`, `meetups(status, scheduled_at)`, `notifications(user_id, is_read, created_at)`, `reactions(target_type, target_id, type)`.
2. **Bounded Queries**: All list endpoints enforce `PaginationQueryDto` (`limit <= 100`).
3. **Transactional Integrity**: Proposal confirmation → Meetup creation, and account deletion/anonymization run inside `prisma.$transaction`.
