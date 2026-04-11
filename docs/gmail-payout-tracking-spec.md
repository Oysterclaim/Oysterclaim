# Gmail Payout Tracking - Implementation Spec

## 1. Goal

Implement real settlement email tracking so Claimly can:

1. detect payout and claim status emails from Gmail,
2. notify users about important updates,
3. surface updates in-app with claim linkage,
4. trigger fee flow when payout is detected.

This spec is for backend-first tracking with Supabase and Gmail API.

## 2. Current State

Implemented today:

1. Gmail OAuth connect flow in app.
2. Refresh token storage in `public.gmail_tokens`.
3. UI checks "connected/not connected" only.

Not implemented today:

1. No Gmail scanning job.
2. No email classification engine.
3. No updates feed table.
4. No payout detection to queue status.
5. No push notifications for updates.

## 3. Scope

### 3.1 In Scope (V1)

1. Background Gmail scan for connected users.
2. Settlement update detection (including payout emails).
3. Persist update events in Supabase.
4. Expose updates via API for app consumption.
5. Mark update as read/dismissed.
6. Create payout signal that app can map to queue status.

### 3.2 Out of Scope (V1)

1. Full NLP model classification.
2. Instant Gmail push webhook (`users.watch`) setup.
3. Full server-authoritative queue migration.
4. Multi-provider email support (Outlook, Yahoo).

## 4. Architecture

### 4.1 High-Level Flow

1. User connects Gmail in app.
2. Token is stored in `gmail_tokens`.
3. Scheduled edge function scans connected users.
4. Function fetches recent Gmail messages.
5. Function classifies settlement-related updates.
6. Function writes normalized events to DB.
7. App pulls unread events and shows notifications/feed.
8. For payout events, app prompts fee flow and status update.

### 4.2 Components

1. Supabase tables:
   - `gmail_tokens` (existing)
   - `gmail_sync_state` (new)
   - `gmail_update_events` (new)
2. Edge Functions:
   - `gmail-sync-user` (scan one user)
   - `gmail-sync-batch` (scan many users; cron target)
3. App endpoints:
   - `GET updates` (via Supabase query / RPC)
   - `PATCH mark read`
4. Scheduler:
   - Supabase cron every 15 minutes for `gmail-sync-batch`

## 5. Data Model

### 5.1 `gmail_sync_state` (new)

Purpose: track scan cursor/state per user.

Columns:

1. `user_id uuid primary key references auth.users(id) on delete cascade`
2. `last_scan_at timestamptz`
3. `last_success_at timestamptz`
4. `last_error text`
5. `last_error_at timestamptz`
6. `last_history_id text` (optional; for future watch/history API)
7. `created_at timestamptz default now()`
8. `updated_at timestamptz default now()`

### 5.2 `gmail_update_events` (new)

Purpose: normalized settlement updates detected from Gmail.

Columns:

1. `id uuid primary key default gen_random_uuid()`
2. `user_id uuid not null references auth.users(id) on delete cascade`
3. `gmail_message_id text not null`
4. `gmail_thread_id text`
5. `message_date timestamptz`
6. `from_email text`
7. `from_domain text`
8. `subject text`
9. `snippet text`
10. `event_type text not null`
11. `event_subtype text`
12. `claim_id text` (nullable; from app claim catalog id)
13. `confidence numeric(5,4) not null default 0`
14. `is_read boolean not null default false`
15. `raw_metadata jsonb not null default '{}'::jsonb`
16. `created_at timestamptz default now()`

Constraints/indexes:

1. Unique `(user_id, gmail_message_id)` for dedupe.
2. Index on `(user_id, is_read, created_at desc)`.
3. Index on `(user_id, event_type, created_at desc)`.

Event type enum-like values (text constrained):

1. `payout_detected`
2. `claim_received`
3. `claim_approved`
4. `claim_denied`
5. `deadline_reminder`
6. `settlement_update`
7. `unknown`

### 5.3 RLS

Both new tables:

1. Enable RLS.
2. Policy: user can read/update only own rows.
3. Service role bypasses RLS for sync function.

## 6. Gmail Sync Logic

### 6.1 Query Strategy

Start with broad but bounded query:

`newer_than:30d (settlement OR claim OR payout OR payment OR administrator OR class action)`

And sender-domain boost list (config table or in-function map), eg:

1. `@e.epiqpay.com`
2. `@kroll.com`
3. `@rg2claims.com`
4. `@veritaglobal.net`
5. `@claims-administrator.com`

### 6.2 Classification Rules (V1)

Rule-based scoring:

1. Base score from sender-domain match.
2. Add score for payout keywords:
   - `payment sent`, `you have been paid`, `venmo payment`, `zelle`, `check mailed`.
3. Add score for claim lifecycle keywords:
   - `claim received`, `approved`, `deficiency`, `denied`, `deadline`.
4. Assign `event_type` by highest matching rule.
5. Require score threshold (eg `>= 0.65`) to create non-`unknown` event.

### 6.3 Claim Linking

Link event to claim id by:

1. subject/domain mapping against known claim catalog,
2. claim website domain match,
3. fallback null `claim_id` if ambiguous.

## 7. Edge Functions

### 7.1 `gmail-sync-user`

Input:

1. `userId` (service/internal)
2. optional `lookbackHours`

Behavior:

1. load refresh token from `gmail_tokens`,
2. mint access token via Google token endpoint,
3. fetch candidate messages from Gmail API,
4. classify + dedupe + upsert events,
5. update `gmail_sync_state`.

Return:

1. counts: scanned, matched, inserted, updated
2. error detail (if any)

### 7.2 `gmail-sync-batch`

Behavior:

1. fetch connected users from `gmail_tokens`,
2. process in chunks (eg 50 users/chunk),
3. call shared scan logic for each user,
4. emit summary metrics.

Triggered by cron every 15 minutes.

## 8. App Integration

### 8.1 New In-App Updates Feed

Add a feed source:

1. query unread `gmail_update_events`,
2. show in Notifications bell list,
3. badge count = unread events count.

### 8.2 Payout Handling

When unread `payout_detected` arrives:

1. show high-priority notification card,
2. provide action: "Mark claim paid",
3. on action, set local queue status to `paid` and open fee modal.

Note: V1 keeps queue local. Event drives UI action instead of forced auto-write.

### 8.3 Mark Read

On card open/dismiss:

1. set `is_read = true`.
2. update bell badge.

## 9. Security and Privacy

1. Scope stays `gmail.readonly` only.
2. Store refresh token server-side only.
3. Do not store full message body by default.
4. Store only minimal metadata (`subject`, `snippet`, sender, timestamp).
5. Add audit logs for sync errors, not email content.

## 10. Rollout Plan

### Phase A - Backend Foundations

1. Add migrations (`gmail_sync_state`, `gmail_update_events`, RLS, indexes).
2. Implement `gmail-sync-user`.
3. Implement `gmail-sync-batch`.
4. Add cron schedule.

### Phase B - App Consumption

1. Add updates query hook.
2. Add notifications feed UI + unread badge.
3. Add mark-read action.

### Phase C - Payout UX

1. Add payout event action to queue.
2. Trigger fee flow from payout event path.
3. Add metrics and error telemetry.

## 11. Acceptance Criteria

1. Connected user receives new settlement email.
2. Within 15 minutes, a `gmail_update_events` row exists.
3. App bell shows unread count.
4. User can open update and mark it read.
5. Payout event can trigger "mark paid" flow and fee modal.
6. Duplicate sync runs do not duplicate events.

## 12. Open Questions

1. Should V1 auto-set queue status to `paid` or keep explicit user confirmation?
2. Do we require push notifications in V1 or just in-app polling?
3. Should sender-domain rules live in DB table for hot updates?
4. Retention window for `gmail_update_events` (eg 180 days)?

