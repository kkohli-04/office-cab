# Security

## Sign-in

The PRD specifies phone number + one-time code (AUTH-01/02/05). There are **no passwords**, so password hashing and forgot/reset-password don't apply. If someone loses their number, support handles it. A rider changes their number with a fresh OTP to the new number (`purpose: change_phone`).

| Control | Value | Where |
|---|---|---|
| Code | 6 digits from `crypto.randomInt` | `lib/ids.js` |
| Storage | `HMAC-SHA256(OTP_PEPPER, challengeId:code)` only; compared in constant time | `otp_challenges.code_hash` |
| Expiry | 10 minutes; single use | `services/auth.js` |
| Resend | not within 30 s; at most 5 codes per number per hour | DB-backed (survives restarts) |
| Wrong codes | 3 → the number is locked for 15 min, and every open code for it is voided | `phone_lockouts` |
| IP limits | 10 code requests and 30 verifications per 10 min per IP | in-memory, per instance |
| Dev code | returned and shown only when `EXPOSE_DEV_OTP=true` and SMS is `console`. Both are refused when `NODE_ENV=production`. | `config.assertProductionSafe` |

## Sessions

- A 32-byte random bearer token. Only its SHA-256 is stored (`sessions.token_hash`), so a database leak doesn't leak sessions.
- Sliding 30 days: use extends it, at most one write per hour.
- Revoked on logout, suspension (all sessions) and account deletion (all sessions).
- The browser keeps the token in `localStorage` (`bloop.token`). The app is served with a strict CSP (`default-src 'self'`, no third-party scripts except Razorpay Checkout), which limits what an injected script could do with it.

## Authorization

- Every rider query is scoped by `user_id` from the session. Asking for someone else's ride, payment, ticket, message or receipt returns **404**, not 403, so ids can't be probed. Tested.
- Staff routes (`/ops/*`) need role `ops` or `admin`. Riders get 403. Tested. An ops user can't suspend an admin or themselves.
- Suspended accounts get `403 ACCOUNT_SUSPENDED` on every call. Deleted accounts can't sign in to the old record.

## Input handling

- Every body, query and path parameter goes through a declarative validator (`lib/validate.js`): types, lengths, enums, patterns, ranges. Unknown fields are dropped.
- Bodies are limited to 64 KB (413). Only `application/json` is accepted.
- All SQL is parameterised (`$1…`). The one dynamic table list in account deletion is a fixed array, not user input.
- The database repeats the important rules as `CHECK` and `UNIQUE` constraints (phone format, time ranges, money ≥ 0, one open plan, one ride per leg, wallet never negative), so a bug in the API can't write bad data.

## Money safety

- Prices are computed on the server. The client's numbers are never trusted.
- Payments are confirmed only with a valid Razorpay signature (`HMAC-SHA256(order_id|payment_id, key_secret)`), or by the signed webhook. Both are compared in constant time.
- Purchases and extra days take an `Idempotency-Key`, and payments carry a unique index on it.
- Money changes run in one transaction with row locks on the rider and the ride. Tested with parallel requests.

## Transport and headers

`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, HSTS in production, and a CSP on the app. CORS is closed by default: the app is same-origin, and extra origins are an explicit allowlist (`CORS_ORIGINS`). Run behind TLS. Set `TRUST_PROXY=true` only behind a proxy you control.

## Secrets

All credentials come from environment variables (`.env` in development, never committed). The frontend receives only the Razorpay **key id**, which is public by design, never a secret. `assertProductionSafe()` refuses to start in production without a 32+ character `OTP_PEPPER`, a real SMS provider and Razorpay.

## Personal data

- `GET /me/export` returns everything stored about the rider.
- `DELETE /me` is blocked while a plan has rides left or the wallet holds money. It anonymises the profile, deletes contact, places, preferences, chat and share links, and frees the phone number. Payments, refunds, rides and ledger entries are kept, because financial records must be kept.
- Shared trip links expose only status, pickup time, driver first name and plate. No rider name or phone. Tested.

## Known limits

- Rate limits are in memory. With more than one API instance, move them to Redis (the OTP limits are already DB-backed).
- There's no audit log table for staff actions yet beyond `sos_events.resolved_by` and message `sender_user_id`.
