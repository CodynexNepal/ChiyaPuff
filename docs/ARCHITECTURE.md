# Chiya Guff — System Architecture

## 1. Overview

Chiya Guff is structured as three strictly independent applications sharing no runtime code or secrets, communicating exclusively over a versioned REST API (`/api/v1`):

```text
┌─────────────────────────┐          ┌─────────────────────────┐
│   app/ (React Native)   │          │  dashboard/ (Next.js)   │
│  Expo · TS · SecureStore│          │  Admin Web · Tailwind   │
└───────────┬─────────────┘          └───────────┬─────────────┘
            │ HTTPS + Bearer JWT                 │ HTTPS + Bearer JWT (Admin)
            └──────────────────┬─────────────────┘
                               ▼
                 ┌───────────────────────────┐
                 │  backend/ (NestJS · TS)   │
                 │  REST /api/v1 · Swagger   │
                 │  BullMQ / Background Jobs │
                 └──────┬─────────────┬──────┘
                        │             │
                        ▼             ▼
               ┌──────────────┐ ┌──────────────┐
               │ PostgreSQL 18│ │    Redis     │
               │ (Prisma ORM) │ │ (Queues/Cache│
               └──────────────┘ └──────────────┘
```

## 2. Application Boundaries

### 2.1 `app/` — Customer Mobile Application
- **Stack**: React Native, Expo SDK 52+, TypeScript, React Navigation / Expo Router, Axios, React Hook Form, Yup, Zustand, `expo-secure-store`, `expo-notifications`, `expo-image-picker`, `expo-location`.
- **Targets**: Android & iOS native builds (`eas.json` / `app.json` with deep linking scheme `chiyaguff://`).
- **Security**: Access & refresh tokens stored exclusively in `expo-secure-store` (Keychain/Keystore). No backend secrets.

### 2.2 `backend/` — Core API & Background Worker
- **Stack**: Node.js, TypeScript, NestJS, Prisma ORM, PostgreSQL, Redis (with graceful in-memory fallback when Redis is unavailable in local dev), BullMQ / scheduled reminder jobs, Helmet, class-validator, Swagger/OpenAPI.
- **Modules**: `auth`, `users`, `profiles`, `discover`, `proposals`, `meetups`, `problems`, `stories`, `feed`, `reactions`, `comments`, `follows`, `notifications`, `reports`, `admin`, `categories`, `uploads`, `health`.
- **Security**: Argon2/bcrypt password hashing, JWT access + rotating refresh tokens, RBAC (`USER`, `MODERATOR`, `ADMIN`, `SUPER_ADMIN`), rate limiting, strict state-machine transitions in DB transactions, input validation, sanitized responses (never exposing precise coordinates or sensitive fields).

### 2.3 `dashboard/` — Web Administration Dashboard
- **Stack**: Next.js (App Router), React, TypeScript, Tailwind CSS, Axios, React Hook Form, Yup.
- **Access**: Strictly for `ADMIN`, `MODERATOR`, and `SUPER_ADMIN` roles—enforced on every backend `/api/v1/admin/*` endpoint.
- **Capabilities**: Overview analytics, user management & restrictions, verification approvals, proposal & meetup monitoring, Guff Story & comment moderation, Problem of the Day management, category management, reports queue, notification broadcasts, and immutable audit logs.

## 3. Non-Negotiable Architectural Rules
1. Each folder (`app/`, `backend/`, `dashboard/`) has its own `package.json`, `tsconfig.json`, and `.env.example`.
2. Zero business logic duplication in clients; state transitions, authorization, and rate limits are enforced on `backend/`.
3. Video uploads and AI conversation features are strictly excluded by product scope.
