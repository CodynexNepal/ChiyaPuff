# Chiya Guff — Deployment & Operations Guide

## 1. Backend (`backend/`)
1. Provision PostgreSQL 18+ and Redis 7+.
2. Copy `backend/.env.example` to `backend/.env` and set production `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CORS_ORIGINS`.
3. Run database migrations & seed:
   ```bash
   cd backend
   npx prisma migrate deploy
   npm run prisma:seed
   npm run build
   npm run start:prod
   ```
4. **Backups**: Schedule daily `pg_dump` snapshots with 30-day retention and test point-in-time recovery quarterly.

## 2. Web Administration Dashboard (`dashboard/`)
1. Set `NEXT_PUBLIC_API_URL=https://api.chiyaguff.com/api/v1`.
2. Build and deploy independently (Vercel, Node server, or container):
   ```bash
   cd dashboard
   npm run build
   npm run start
   ```

## 3. React Native Mobile App (`app/`)
1. Set `EXPO_PUBLIC_API_URL=https://api.chiyaguff.com/api/v1`.
2. Configure EAS Build (`eas build --platform android --profile production` and `eas build --platform ios --profile production`).
3. Deep linking scheme `chiyaguff://` is configured in `app/app.json`.
