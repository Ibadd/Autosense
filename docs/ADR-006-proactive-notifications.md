# ADR-006: Proactive Notifications (Web Push VAPID + Brevo Email, Rp0)

- **Status:** Accepted
- **Date:** 2026-12-08
- **Milestone:** Phase 7 — Proactive Notifications

## Context

AutoSense already computes deterministic maintenance statuses (`up_to_date`, `due_soon`, `due`, `overdue`) and renders in-app reminder badges + `.ics` calendar exports (Phase 5). However, vehicle owners only see those reminders when they remember to open the app. Phase 7 introduces zero-cost (Rp0) proactive daily reminders delivered via **Web Push (VAPID)** and **Brevo Transactional Email** (free tier: 300 emails/day, supports personal verified Gmail without a custom domain).

## Decisions

### 1. Database Schema & Strict Per-User RLS (`20261208000001_phase7_proactive_notifications.sql`)
- **`public.notification_preferences`** (keyed by `user_id`): stores `web_push_enabled`, `email_enabled`, `notify_days_before` (default `{7,1}`), `notify_km_before` (default `500`), `preferred_hour_wib` (default `8`), and `preferred_language` (`en` | `id`). Users can only CRUD their own row.
- **`public.push_subscriptions`** (keyed by `id`, unique `(user_id, endpoint)`): stores Web Push subscription endpoints (`endpoint`, `p256dh`, `auth`, `user_agent`, `last_used_at`). Users can only CRUD their own devices.
- **`public.notification_delivery_logs`**: records every delivery (`web_push` | `email`), trigger (`h-7` | `h-1` | `km_threshold` | `test`), status (`sent` | `failed` | `skipped`), and a unique `dedupe_key` to prevent duplicate alerts on the same WIB calendar day. Users have read-only (`SELECT`) access to their own logs; Edge Functions write logs using `service_role`.
- Explicit `REVOKE ALL FROM anon` and `GRANT ... TO authenticated` are applied alongside RLS policies.

### 2. Web Push (VAPID, Rp0) & PWA Service Worker Extension
- Extended `public/sw.js` with `push` and `notificationclick` listeners without modifying or weakening the existing same-origin app-shell cache or user-scoped `localStorage` offline read cache (`ADR-005`).
- Generated a P-256 ECDSA VAPID key pair; `VAPID_PRIVATE_KEY` and `CRON_SECRET` are stored exclusively in Supabase Edge Function secrets and never committed to git.
- `VITE_VAPID_PUBLIC_KEY` is supported as a public frontend env var, with automatic fallback to `send-test-notification` (`action: 'status'`) so Web Push works immediately even before a Vercel redeploy.
- Whenever a push service responds with HTTP `404` or `410 Gone`, the Edge Function automatically deletes the stale row from `push_subscriptions`.
- On user sign-out (`AuthContext.signOut()`), local `PushManager` subscriptions are unsubscribed best-effort alongside clearing offline caches.

### 3. Brevo Email Integration & Graceful `not_configured` Handling
- Edge Functions send transactional emails via `POST https://api.brevo.com/v3/smtp/email` using `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and `BREVO_SENDER_NAME` (default `AutoSense`).
- Responsive HTML + plain-text email templates support both EN and ID, listing vehicle name, service item, due date/km, and a direct link to `https://autosense-red.vercel.app/maintenance`.
- If `BREVO_API_KEY` or `BREVO_SENDER_EMAIL` is not yet configured, both `send-test-notification` and `dispatch-scheduled-reminders` return/log a clean `not_configured` / `skipped` status without crashing or blocking Web Push delivery.

### 4. Daily Scheduler & Anti-Spam Deduplication
- `dispatch-scheduled-reminders` is protected by `CRON_SECRET` (`x-cron-secret` header / Bearer token) using constant-time comparison and enforces a 45-second internal execution deadline.
- Deduplication key format: `${userId}:${scheduleId}:${triggerType}:${channel}:${YYYY-MM-DD_WIB}`.
- Scheduled daily at **08:00 WIB (01:00 UTC)** via Supabase `pg_cron` + `pg_net` (or GitHub Actions fallback if `pg_cron`/`pg_net` is unavailable).

## Security & Privacy
- No private keys, API keys, or `CRON_SECRET` are ever stored in git or exposed in `VITE_*` variables.
- Browser notification permission is requested directly inside the user toggle click handler to comply with Safari/iOS user-gesture rules, with inline guidance for iOS Safari users to *Add to Home Screen* first.
