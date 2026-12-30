# Chiya Guff — API Contracts (`/api/v1`)

## Standard Response Envelope

### Success
```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  },
  "timestamp": "2026-12-30T00:00:00.000Z"
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": []
  },
  "timestamp": "2026-12-30T00:00:00.000Z"
}
```

## Endpoint Modules

- **Auth (`/api/v1/auth`)**: `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /verify-email`, `POST /forgot-password`, `POST /reset-password`, `GET /me`
- **Users (`/api/v1/users`)**: `GET /me`, `PATCH /me/privacy`, `DELETE /me`, `POST /me/blocks/:userId`, `DELETE /me/blocks/:userId`, `GET /me/blocks`
- **Profiles (`/api/v1/profiles`)**: `GET /:userId`, `PUT /me`, `POST /me/onboarding`, `POST /me/avatar`
- **Discover (`/api/v1/discover`)**: `GET /` (filters: `q`, `city`, `profession`, `skill`, `interest`, `categoryId`, `nearby`, `sort`, `page`, `limit`), `GET /suggested`
- **Proposals (`/api/v1/proposals`)**: `POST /`, `GET /`, `GET /:id`, `POST /:id/accept`, `POST /:id/reject`, `POST /:id/counter`, `POST /:id/confirm`, `POST /:id/cancel`, `GET /:id/history`
- **Meetups (`/api/v1/meetups`)**: `GET /`, `GET /:id`, `PATCH /:id/reschedule`, `POST /:id/cancel`, `POST /:id/confirm-attendance`, `POST /:id/complete`
- **Problems (`/api/v1/problems`)**: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `POST /:id/resolve`, `POST /:id/interest`, `DELETE /:id/interest`, `POST /:id/comments`, `GET /:id/comments`
- **Stories (`/api/v1/stories`)**: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `POST /:id/publish`, `POST /:id/consent` (approve/decline participant tag)
- **Feed (`/api/v1/feed`)**: `GET /` (`tab=chronological|interests|following`, `page`, `limit`)
- **Reactions (`/api/v1/reactions`)**: `PUT /` (idempotent toggle/switch `LIKE` | `DISLIKE` on `STORY` | `PROBLEM`), `DELETE /`
- **Comments (`/api/v1/comments`)**: `POST /`, `GET /`, `DELETE /:id`
- **Follows (`/api/v1/follows`)**: `POST /:userId`, `DELETE /:userId`, `GET /:userId/followers`, `GET /:userId/following`
- **Notifications (`/api/v1/notifications`)**: `GET /`, `GET /unread-count`, `PATCH /:id/read`, `PATCH /read-all`, `GET /preferences`, `PUT /preferences`, `POST /push-token`
- **Reports (`/api/v1/reports`)**: `POST /`
- **Admin (`/api/v1/admin`)**:
  - `GET /analytics/overview`
  - `GET /users`, `PATCH /users/:id/status`, `PATCH /users/:id/verify`, `PATCH /users/:id/role`
  - `GET /proposals`, `GET /meetups`
  - `GET /stories`, `PATCH /stories/:id/moderate`
  - `GET /problems`, `PATCH /problems/:id/moderate`
  - `GET /comments`, `DELETE /comments/:id`
  - `GET /reports`, `PATCH /reports/:id/resolve`
  - `GET /categories`, `POST /categories`, `PATCH /categories/:id`
  - `POST /notifications/broadcast`
  - `GET /audit-logs`
