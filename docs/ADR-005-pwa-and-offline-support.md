# ADR-005: Progressive Web App (PWA) & Offline Read Support

- **Status:** Accepted
- **Date:** 2026-12-06
- **Milestone:** Post-Roadmap Enhancement — Installable PWA & Offline Support

## Context

Vehicle owners frequently open AutoSense inside parking garages, workshops, or areas with weak mobile signal to check service history, odometer readings, or upcoming maintenance intervals. AutoSense should install cleanly on Android, iOS, and desktop browsers and remain readable offline without risking stale auth tokens or cross-account data leaks.

## Decisions

### 1. Zero-Dependency Web App Manifest & Brand Icons
- Added `public/manifest.webmanifest` (`display: "standalone"`, `start_url: "/dashboard"`, shortcuts to Dashboard, Maintenance, and Insights & OBD).
- Added AutoSense speedometer emblem icons (`public/favicon.svg`, `public/pwa-192.png`, `public/pwa-512.png`, `public/pwa-maskable-512.png`, and `public/apple-touch-icon.png`) and iOS/mobile meta tags (`apple-mobile-web-app-capable`, `theme-color`, `viewport-fit=cover`) in `index.html`.

### 2. Strict Same-Origin Service Worker (`public/sw.js`)
- Uses a lightweight custom Service Worker (zero Vite 8 plugin incompatibilities):
  - **Cross-origin bypass:** Never intercepts or caches Supabase Auth, PostgREST, Storage, Edge Functions, or external AI endpoints.
  - **Navigation (`mode === 'navigate'`):** Network-first with cached `/index.html` fallback (plus an offline HTML notice if never visited before).
  - **Hashed assets (`/assets/*`):** Cache-first for instant repeat loads and offline SPA navigation.
  - **Static shell assets:** Stale-while-revalidate.
- Configured `vercel.json` with `Cache-Control: no-cache, no-store, must-revalidate` on `/sw.js` and `application/manifest+json` on `/manifest.webmanifest`.
- Updates require explicit user confirmation via a fixed bottom toast ("Reload") before sending `SKIP_WAITING`, avoiding disruptive mid-form reloads.

### 3. User-Scoped, TTL-Bounded Offline Read Cache
- Added `src/lib/pwa/offlineCache.ts` with TanStack Query `networkMode: 'offlineFirst'`.
- Persists only allowlisted read queries (`vehicles`, `maintenance_schedules`, `maintenance_records`, `odometer_readings`, `user_profile`, `obd_import_sessions`, `maintenance_templates`, `diagnostic_sessions`) keyed strictly by `userId` with a 7-day TTL and 2 MB cap.
- Automatically drops large `obd_import_sessions` first if approaching the storage cap, validates parsed JSON shape inside `try/catch`, and wipes all offline caches immediately upon `signOut()`.
- Mutations and AI features still require network connectivity so data reliability and RLS remain authoritative.
