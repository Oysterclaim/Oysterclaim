# New Settlement Notifications V1
**Date:** March 6, 2026

## Goal
When a new/open settlement is published, notify users whose selected brand keys match that settlement.

## Implemented backend pieces
1. DB schema + queue function:
   - `supabase/migrations/20260306103000_new_settlement_notifications_v1.sql`
2. Edge function contract (`queue` + `dispatch`):
   - `supabase/functions/new-settlement-notifications/index.ts`
3. Automation trigger + cron dispatch:
   - `supabase/migrations/20260306120000_new_settlement_notifications_automation_v1.sql`

## Data model (V1)
1. `public.user_notification_preferences`
   - per-user opt-in (`new_settlement_enabled`)
2. `public.user_brand_preferences`
   - per-user selected brand keys (`amazon`, `wells_fargo`, etc.)
3. `public.user_push_subscriptions`
   - per-user push tokens (`ios`/`android`/`web`, active/inactive)
4. `public.settlement_notification_outbox`
   - idempotent queue of push jobs with `dedupe_key`
5. `public.ops_new_settlement_notifications_daily_v1`
   - daily created/sent/failed/skipped rollup

## Matching logic (V1)
1. Claim brand keys come from:
   - `claim_aliases` where `alias_type='brand'`
   - fallback `claim_catalog.brand`
2. Brand values are mapped to onboarding-style keys with:
   - `map_claim_brand_alias_to_brand_key_v1(...)`
3. Eligible users must have:
   - matching `user_brand_preferences.brand_key`
   - `user_push_subscriptions.status='active'`
   - notifications enabled (`new_settlement_enabled=true` or no row)

## Idempotency
`settlement_notification_outbox.dedupe_key` is unique and set to:
`new_settlement:<user_id>:<claim_id>`

So re-running queue for the same claim will not duplicate sends.

## Edge function contract
Endpoint: `new-settlement-notifications`

Auth:
1. Service role bearer token, or
2. `x-sync-secret` matching `NOTIFICATION_SIGNAL_SECRET`

### Action: `queue`
Request:
```json
{
  "action": "queue",
  "claimId": "some-claim-id",
  "trigger": "catalog_publish"
}
```

Response:
```json
{
  "ok": true,
  "action": "queue",
  "claimId": "some-claim-id",
  "trigger": "catalog_publish",
  "queuedCount": 42,
  "eligibleCount": 53,
  "skippedCount": 11
}
```

### Action: `dispatch`
Request:
```json
{
  "action": "dispatch",
  "limit": 100,
  "dryRun": false
}
```

Response:
```json
{
  "ok": true,
  "action": "dispatch",
  "dryRun": false,
  "pending": 100,
  "withToken": 97,
  "missingToken": 3,
  "sent": 93,
  "failed": 4,
  "skipped": 3
}
```

## Event names (canonical)
Written to `app_events` by the edge function:
1. `new_settlement_notification_queue_requested`
2. `new_settlement_notification_queue_completed`
3. `new_settlement_notification_dispatch_started`
4. `new_settlement_notification_dispatch_completed`
5. `new_settlement_notification_sent`
6. `new_settlement_notification_failed`
7. `new_settlement_notification_skipped_no_token`

Client/app events now emitted:
1. `new_settlement_brand_preferences_synced`
2. `new_settlement_brand_preferences_sync_failed`
3. `new_settlement_push_subscription_synced`
4. `new_settlement_push_subscription_sync_failed`
5. `new_settlement_notification_opened`

## Client work status
1. Done: onboarding brand keys now sync to `user_brand_preferences` after quiz save.
2. Done: app startup now syncs onboarding brand keys + push subscription.
3. Done: push-open tracking event `new_settlement_notification_opened`.
4. Remaining optional attribution events:
   - `claim_add_from_new_settlement_notification`
   - `claim_submitted_from_new_settlement_notification`

## Quick ops queries
1. Notification funnel by day:
```sql
select * from public.ops_new_settlement_notifications_daily_v1
order by day desc, claim_id;
```
2. Pending queue:
```sql
select claim_id, status, count(*) 
from public.settlement_notification_outbox
group by claim_id, status
order by claim_id, status;
```
