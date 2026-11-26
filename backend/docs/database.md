# Database design

PostgreSQL 13+. One schema, 27 tables, defined in `migrations/001_init.sql`.

Conventions:
- **Money** is integer **paise** (₹1 = 100). Nothing is stored as a float.
- **Service dates** are IST calendar dates (`date`). **Times of day** are minutes after IST midnight (`smallint`, e.g. 570 = 9:30 am). **Instants** are `timestamptz`.
- **Enumerations** are `text` with a `CHECK`, so a value can be added with a plain `ALTER` later.
- **Primary keys** are UUIDs (`gen_random_uuid()`), except append-only logs, which use `bigserial` so they sort by insert order.

## ERD

```mermaid
erDiagram
  users ||--o| user_preferences : has
  users ||--o| emergency_contacts : has
  users ||--o{ sessions : "signs in with"
  users ||--o{ otp_challenges : "requests"
  users ||--o{ user_places : "saves home/work"
  catalog_places ||--o{ user_places : "picked from"
  service_zones ||--o{ user_places : "inside"
  users ||--o{ waitlist_entries : joins
  users ||--o{ payment_methods : has
  users ||--o{ subscriptions : buys
  user_places ||--o{ subscriptions : "from / to"
  subscriptions ||--o{ subscription_slots : "weekly template"
  subscriptions ||--o{ hybrid_week_picks : "hybrid weeks"
  subscriptions ||--o| subscriptions : "renewed from"
  subscriptions ||--o{ rides : generates
  users ||--o{ rides : rides
  drivers ||--o{ rides : drives
  vehicles ||--o{ rides : "used for"
  users ||--o{ payments : pays
  subscriptions ||--o{ payments : "paid by"
  rides ||--o| payments : "extra day"
  payments ||--o{ refunds : "refunded from"
  rides ||--o| refunds : "refund for"
  users ||--o{ wallet_transactions : ledger
  rides ||--o{ wallet_transactions : "credit for"
  users ||--o{ support_tickets : raises
  rides ||--o{ support_tickets : about
  users ||--o{ messages : thread
  rides ||--o{ messages : "driver chat"
  users ||--o{ sos_events : raises
  rides ||--o{ trip_shares : shared
  users ||--o{ notifications : receives
  users ||--o{ idempotency_keys : "replays"
```

## Tables

### Identity and sign-in

| Table | Purpose | Key rules |
|---|---|---|
| `users` | One row per account (riders, ops, admin). | Phone must be a 10-digit Indian mobile (`^[6-9][0-9]{9}$`). Name 2–40 chars. Role `rider/ops/admin`. Status `active/suspended/deleted`, and `deleted_at` is set exactly when status is `deleted`. **Partial unique index on `phone` where not deleted**: one live account per number, and deleting an account frees the number. |
| `user_preferences` | Notification switches, permission answers, default auto-renew. | 1:1 with user. Permission values `unknown/granted/denied/skipped`. |
| `emergency_contacts` | The one person told on SOS. | 1:1 with user. Relation is one of the app's five choices. The API also refuses the rider's own number. |
| `otp_challenges` | Each code sent. Only an HMAC of the code is stored. | `attempts` ≤ 3. `change_phone` challenges must carry `user_id`. Index on `(phone, created_at desc)` for the resend/hourly limits. |
| `phone_lockouts` | Numbers paused after 3 wrong codes (15 min). | PK on phone. |
| `sessions` | Sign-in sessions. Only the SHA-256 of the token is stored. | Unique `token_hash`. Sliding 30-day `expires_at`. `revoked_at` on logout, suspension or deletion. |

### Places and service area

| Table | Purpose | Key rules |
|---|---|---|
| `service_zones` | Where Bloop runs (`live`) or collects interest (`waitlist`). A circle: centre and radius. | Bengaluru is live (15 km). Five other cities are on the waitlist. |
| `catalog_places` | Searchable address list. Ids match the app's own (`esp`, `kor`, …). | Kind `home/office`. Index on `lower(name)` for prefix search. |
| `user_places` | The rider's saved Home and Work. | One per kind per user (`UNIQUE(user_id, kind)`). The API refuses points outside a live zone (`OUT_OF_AREA`) and identical home and work (`SAME_PLACE`). |
| `waitlist_entries` | "Tell me when you open near me." | Unique per phone, area and city (case-insensitive). |

### Fleet

| Table | Purpose | Key rules |
|---|---|---|
| `vehicles` | Bloop-owned EV cabs and e-autos. | Type `cab/auto`. Plate unique. Status `active/spare/maintenance/retired`. |
| `drivers` | Bloop drivers. | Phone unique. Rating 1–5. Status `active/off/inactive`. |

### Plans and rides

| Table | Purpose | Key rules |
|---|---|---|
| `subscriptions` | A purchased plan. | Status `pending_payment → active → ended/cancelled`, or `expired` if never paid. **At most one `pending_payment`/`active` plan per rider** (partial unique index). Hybrid plans must be weekly and have `min_days` 2–4; daily plans have none. Price, total and dates must be consistent. `from_snapshot`/`to_snapshot` (jsonb) freeze the addresses at purchase, so later edits don't rewrite history. |
| `subscription_slots` | The weekly template: which weekday (Mon–Sat) gets a ride each way, and at what time. | Morning 5:00–12:00 (300–720). Evening 14:00–23:45 (840–1425). `effective_from` keeps a history of time changes. |
| `hybrid_week_picks` | Days a hybrid rider picked for a given week. | `week_start` must be a Monday. 1–6 weekdays. |
| `holidays` | Days with no service, per city. | Declaring one moves that day's rides to `holiday` and credits the wallet. |
| `rides` | One row per ride (date × direction). | **`UNIQUE(subscription_id, service_date, direction)`**: no double booking of the same leg. Status `scheduled, assigned, on_the_way, arrived, in_progress, completed, skipped, failed, no_show, holiday, cancelled`. A driver is required from `assigned` on. Mon–Sat only. `shift_min` is −120…+60. 4-digit start and end PINs. `version` is bumped on every change. |

### Money

| Table | Purpose | Key rules |
|---|---|---|
| `payment_methods` | Saved UPI/card labels and provider tokens. | One default per user. |
| `payments` | Every charge: plan, renewal, extra day, hybrid week. | Unique `receipt_no`, `provider_order_id` and `provider_payment_id`. Status `created/paid/failed/refunded`, and `paid_at` is required when paid. `amount_paise` (charged) and `wallet_paise` (from wallet) are both ≥ 0, and their sum is > 0. **Unique `(user_id, idempotency_key)`**, so a retried purchase can't charge twice. |
| `refunds` | Cash refunds back to the payment source. | **One per ride** (`ride_id` unique). `counts_to_limit` is false for "we couldn't send a car" refunds, so they don't use up the rider's 2 cash refunds a month. Status `pending → processed/failed`. |
| `wallet_transactions` | Append-only wallet ledger. | Each row stores `balance_after_paise`, **which must be ≥ 0**, so the database itself refuses an overdraft. Amount is non-zero. Kinds: `skip_credit, holiday_credit, cancel_credit, unskip_debit, payment_debit, payment_reversal, adjustment`. |

### Support and safety

| Table | Purpose | Key rules |
|---|---|---|
| `support_tickets` | "Report a problem" requests. | Type is one of the app's eight. Description ≥ 10 chars. Status `open/in_progress/resolved`. |
| `messages` | Chat threads (support, and per-ride driver chat). | Sender `rider/agent/driver/system`. Driver messages must reference a ride. **Unique `(user_id, client_msg_id)`**, so a resent message isn't duplicated. |
| `sos_events` | SOS presses with location. | `open → resolved` (by an ops user). |
| `trip_shares` | Public "share my trip" links. | Random 22-char token, unique, expires when the ride's window ends. |

### Plumbing

| Table | Purpose |
|---|---|
| `notifications` | Outbox for SMS and push. Jobs claim rows (`queued → sending → sent/failed/skipped`) with `FOR UPDATE SKIP LOCKED`, so two workers never send the same message. |
| `idempotency_keys` | Stored responses for `Idempotency-Key` requests (plan purchase, extra day), so a retry gets the same answer. |
| `schema_migrations` | Applied migration files and their checksums. |

## Relationships and delete behaviour

- Account deletion **never removes the `users` row**. It anonymises it (name and email cleared, status `deleted`), revokes sessions, and deletes preferences, contacts, saved places, payment methods, chat and share links. Financial and ride history (`subscriptions`, `rides`, `payments`, `refunds`, `wallet_transactions`) reference users with `ON DELETE RESTRICT` and are kept, as the law requires for financial records.
- Rides and payments reference their plan with `RESTRICT`, so a plan with history can't be hard-deleted.
- Snapshots on `subscriptions` mean a rider changing their Home doesn't change past plans or receipts.

## Indexes (beyond primary keys and unique constraints)

| Index | Serves |
|---|---|
| `users_phone_live_uq` (partial) | Sign-in lookup; one live account per phone |
| `otp_phone_recent_idx` | Resend and hourly OTP limits |
| `sessions_user_idx` (partial, not revoked) | Revoke-all on suspension or deletion |
| `catalog_places_name_idx` | Address search |
| `subscriptions_one_open_uq` (partial) | One open plan per rider |
| `subscriptions_renewal_idx` (partial) | Renewal job |
| `rides_user_date_idx` | Rider's calendar |
| `rides_dispatch_idx` (partial, live statuses) | Ops desk by date and status; capacity checks |
| `rides_driver_idx` (partial) | Driver double-booking check |
| `payments_user_idx`, `payments_idem_uq` | Payment history; idempotency |
| `refunds_user_month_idx` (partial) | "2 cash refunds per month" count |
| `wallet_user_idx`, `wallet_ride_idx` | Balance and history; per-ride credits |
| `support_tickets_user_idx`, `support_tickets_queue_idx` | Rider's list; ops queue |
| `messages_thread_idx`, `messages_client_uq` | Chat paging; dedupe |
| `sos_open_idx`, `notifications_queue_idx`, `notifications_user_idx` | Ops SOS queue; outbox |

## Concurrency

- Anything that moves money or changes a ride runs in one transaction. It takes `SELECT … FOR UPDATE` on the rider (`core.lockUser`) and then on the ride, so parallel skips, undos, extra days and purchases from the same rider run one after another.
- The wallet balance is read and written under that lock. `balance_after_paise ≥ 0` is a database check, so even a bug can't overdraw it.
- The client retries a transaction on serialization failures and deadlocks (40001 / 40P01).
- Tested: six simultaneous skips of one ride produce one refund. Six simultaneous skips of different rides produce exactly two cash refunds and four wallet credits.

## Migration strategy

- Plain, numbered SQL files in `migrations/` (`001_init.sql`, `002_…`). Applied in order by `npm run migrate` (`src/db/migrate.js`).
- Each file runs in its own transaction, and its SHA-256 is recorded in `schema_migrations`. If an already-applied file changes, the runner stops with an error instead of drifting.
- A Postgres advisory lock stops two app instances from migrating at once. The server can migrate on start with `node src/server.js --migrate`.
- Forward-only. To change something, add a new file. Enumerations are `CHECK` constraints, so adding a status is `ALTER TABLE … DROP CONSTRAINT …, ADD CONSTRAINT …`.
- `npm run db:reset` (drop schema, migrate, dev seed) is refused when `NODE_ENV=production`.

## Seed strategy

`npm run seed` (`src/db/seed.js`) is idempotent: it upserts, so it's safe to re-run.

| Data | When | Why |
|---|---|---|
| Service zones (Bengaluru live; Hyderabad, Pune, Gurugram, Chennai, Mumbai waitlist) | always | Reference data the app needs to work |
| Address catalogue (23 places, same ids as the app) | always | Reference data for search |
| Holidays (25 Dec 2026, 26 Jan 2027) | always | Reference data; add more with `POST /ops/holidays` |
| Test fleet (12 cabs, 6 e-autos, 18 drivers) and an ops login (`OPS_PHONE`) | only `--dev` | Development and test fixtures; never in production |

There are no seeded riders, plans or payments: those come only from real use of the API.
