# Bloop Commute — backend

The API, database and background jobs behind the Bloop Commute rider app (Bengaluru office commute on a weekly or monthly plan, private EV cab or e-auto).

* **Runtime:** Node.js 22, no npm dependencies (the HTTP router, validation and the PostgreSQL wire-protocol client are in `src/`).
* **Database:** PostgreSQL 13+ (developed and tested on 16).
* **Frontend:** the existing single-file app (`web/app.html`, unchanged) is served at `/` with a thin server link (`web/server-link.js`) that sends every action to the API.

## Quick start (development)

```bash
# 1. Postgres. Any 13+ server works; this script starts a local one on port 54329
#    and creates role "bloop" plus databases "bloop" and "bloop_test".
./scripts/local-db.sh

# 2. Config
cp .env.example .env            # dev defaults: console SMS, dev payments, dev OTP shown in the app

# 3. Schema + seed data (zones, address catalogue, holidays; --dev adds a test fleet and an ops login)
npm run migrate
npm run seed:dev

# 4. Run (builds public/index.html from web/, then starts API + jobs on :8080)
npm start
open http://localhost:8080
```

Sign in with any Indian mobile number. With `SMS_PROVIDER=console` and `EXPOSE_DEV_OTP=true` the code is printed in the server log and shown in the app's notification banner. The ops desk login is the number in `OPS_PHONE` (seeded with `seed:dev`).

## Tests

```bash
npm test        # 45 tests, real HTTP server on a random port + the bloop_test database (reset per file)
```

They cover auth (lockout, expiry, resend throttle, single-use codes, hashed storage), authorization between riders and for ops-only routes, validation, pricing, plan purchase and payment confirmation, idempotency, skip/undo with the two-cash-refunds rule, cut-offs, parallel requests (one refund for six simultaneous skips; never more than two cash refunds), wallet never going negative, the ops ride lifecycle with PINs, holidays, suspension, account deletion, and the background jobs. See `docs/checklist.md` for exactly what is and isn't verified.

## Layout

```
migrations/        SQL migrations (001_init.sql = full schema)
src/
  server.js        HTTP server: serves the app at / and the API under /api/v1
  routes.js        every endpoint: validation → service → response
  config.js        env config + production safety checks
  db/              PG client (pg.js), pool, migrate, seed
  lib/             errors, validation, IST time, pricing rules, ids/hashing, router
  middleware/      security headers, CORS, rate limits, auth, error handler, access log
  services/        auth, users, places, plans, rides, account (wallet/payments/support), ops, core
  integrations/    SMS (MSG91), payments (Razorpay), push (FCM), masked calls (Exotel)
  jobs.js          notifications, refunds, expiry, renewals, hybrid weeks, reminders
web/               the app as designed (app.html) + server-link.js
public/index.html  built file the server serves (npm run build:web)
tests/             node:test suites
docs/              database, API, security, integrations, frontend, checklist
```

## Documentation

* `docs/database.md` — ERD, every table, relationships, constraints, indexes, migration and seed strategy
* `docs/api.md` — every endpoint: method, path, auth, input, output, errors
* `docs/security.md` — sign-in, sessions, authorization, rate limits, data handling
* `docs/integrations.md` — SMS, payments, push, calls: what's needed to turn each on
* `docs/frontend.md` — how the app talks to the API, action by action
* `docs/checklist.md` — what's done, what's tested, open decisions
