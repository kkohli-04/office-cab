# API reference — v1

Base path `/api/v1`. JSON in, JSON out (UTF-8; bodies up to 64 KB).

## Conventions

**Success:** `{ "data": …, "meta": { "nextCursor": … } }` (`meta` only on paged lists).

**Error:** `{ "error": { "code": "CUTOFF_PASSED", "message": "Morning rides can be skipped until 8 pm the day before.", "details": …, "requestId": "uuid" } }`. Messages are written for the rider and safe to show as-is.

| Status | Meaning | Typical codes |
|---|---|---|
| 400 | Malformed input | `VALIDATION_FAILED` (details: `[{field, issue}]`), `INVALID_JSON`, `UNSUPPORTED_MEDIA_TYPE` |
| 401 | Not signed in, bad or expired token, wrong OTP | `UNAUTHENTICATED`, `OTP_INVALID` (details: `triesLeft`) |
| 403 | Signed in but not allowed | `FORBIDDEN`, `ACCOUNT_SUSPENDED`, `BAD_SIGNATURE` |
| 404 | Not found **or not yours** (other riders' records are indistinguishable from missing ones) | `NOT_FOUND` |
| 405 | Wrong method on an existing path | `METHOD_NOT_ALLOWED` |
| 409 | Conflicts with current state | `ACTIVE_PLAN_EXISTS`, `RIDE_EXISTS`, `DUPLICATE`, `DOUBLE_BOOKED`, `REFUND_SENT`, `ACTIVE_PLAN`, `WALLET_BALANCE`, `PHONE_IN_USE`, `IDEMPOTENCY_IN_PROGRESS` |
| 410 | Expired | `OTP_EXPIRED` |
| 413 | Body over 64 KB | `BODY_TOO_LARGE` |
| 422 | A business rule says no | `CUTOFF_PASSED`, `NO_CAPACITY`, `OUT_OF_AREA`, `NOTICE_TOO_SHORT`, `HYBRID_WEEKLY`, `HYBRID_DAYS`, `TOO_FEW_DAYS`, `BAD_START_DATE`, `TERMS_REQUIRED`, `WRONG_PIN`, `BAD_TRANSITION`, … |
| 423 | Phone locked after 3 wrong codes | `PHONE_LOCKED` (details: `lockedUntil`) |
| 429 | Rate limited (`Retry-After` header) | `RATE_LIMITED` (details: `retryAfterSec`) |
| 502 / 503 | Provider failed / not configured on this server | `UPSTREAM_FAILED`, `INTEGRATION_NOT_CONFIGURED` |

**Auth:** `Authorization: Bearer <token>` from `POST /auth/verify`. "Rider" below means any signed-in active account. "Staff" means role `ops` or `admin`.

**Units:** money in **paise**; dates `YYYY-MM-DD` (IST); `timeMin` = minutes after IST midnight; instants ISO-8601 UTC.

**Idempotency:** `POST /subscriptions` and `POST /rides/extra` accept `Idempotency-Key` (8–64 chars `[A-Za-z0-9_-]`). Repeating a key returns the first response and never charges twice.

**Schedule object** (quotes and purchases):
```json
{ "pattern": "daily" | "hybrid", "minDays": 2-4 (hybrid only),
  "slots": [ { "weekday": 1-6, "direction": "am" | "pm", "timeMin": 570 }, … ] }
```
Rules: daily plans need ≥ 3 office days. Hybrid needs exactly `minDays` days and is weekly only. Morning times are 5:00–12:00 and evening times 14:00–23:45, both in 5-minute steps. One slot per weekday and direction.

---

## Public

| Method & path | Purpose | Input | Output |
|---|---|---|---|
| `GET /health` | Liveness and database check | — | `{status:"ok", time}` |
| `GET /config` | Business rules the app shows (cut-offs, refund limit, wait time…) and support hours | — | `{rules, supportHours}` |
| `GET /zones` | Where Bloop runs or has a waitlist | — | `[{name, city, status, centerLat, centerLng, radiusKm}]` |
| `GET /places/catalog` | Full address catalogue (rate limit 30/min/IP) | — | `[{id, name, address, lat, lng, kind}]` |
| `GET /places/search?q=` | Address search (60/min/IP). Known out-of-area places return `outsideArea`. | `q` 1–60 chars | `{results:[…], outsideArea}` |
| `GET /shared-trips/:token` | What a shared trip link shows: status, pickup time, driver first name, plate. No rider data. | token 16–40 chars | `{status, direction, pickupAt, driver}` · 404 if expired or unknown |
| `POST /payments/webhook` | Razorpay webhook (`payment.captured` / `payment.failed`). Verified with `X-Razorpay-Signature`. | raw body | `{ok}` · 403 `BAD_SIGNATURE` |

## Sign-in (PRD AUTH-01/02/05)

| Method & path | Auth | Input | Output · errors |
|---|---|---|---|
| `POST /auth/otp` | none (rider token for `change_phone`) | `{phone: "9845021210", purpose?: "login" \| "change_phone"}` | 201 `{challengeId, expiresAt, resendAfterSec: 30}` (+ `devCode` only when `EXPOSE_DEV_OTP` and console SMS, never in production) · 429 within 30 s of the last code or over 5 per hour · 423 locked · 409 `PHONE_IN_USE` / 422 `SAME_PHONE` for change_phone. Rate limit 10/10 min per IP. |
| `POST /auth/verify` | none (rider for change_phone) | `{challengeId, code: "6 digits"}` | login: `{token, expiresAt, needsProfile, isNewUser, user}` · change_phone: `{phone}` · 401 `OTP_INVALID` (`triesLeft`) · 423 after the 3rd wrong code (15 min) · 410 `OTP_EXPIRED` (10 min) · a code works once. 30/10 min per IP. |
| `POST /auth/logout` | rider | — | `{loggedOut: true}`; the session is revoked |

Passwords don't exist (the PRD has phone + OTP only), so there's no password reset. Losing access to a number is handled by support.

## Profile

| Method & path | Auth | Input | Output · errors |
|---|---|---|---|
| `GET /me` | rider | — | `{id, phone, name, email, role, needsProfile, preferences, emergencyContact, places, walletPaise, memberSince}` |
| `PATCH /me` | rider | `{name?: 2–40 letters, email?: email \| null, acceptTerms?: true}` | updated profile · 422 `TERMS_REQUIRED` until terms are accepted once |
| `PUT /me/preferences` | rider | any of `notifyReminder, notifyWeekly, notifyOffers, autoRenew` (bool), `pushPermission, locationPermission` (`unknown/granted/denied/skipped`) | preferences |
| `PUT /me/emergency-contact` | rider | `{name: 2–40, phone, relation?: Parent/Partner/Sibling/Friend/Other}` | contact · 422 if it's your own number |
| `DELETE /me/emergency-contact` | rider | — | `{removed: true}` |
| `GET /me/export` | rider (5/hour) | — | everything stored about you: profile, places, plans, rides, payments, wallet, tickets, messages |
| `DELETE /me` | rider | `{confirm: "DELETE"}` | `{deleted: true}` · 409 `ACTIVE_PLAN` (cancel first) · 409 `WALLET_BALANCE` (balance must be 0) |
| `GET /me/places` | rider | — | `[{id, kind, name, address, lat, lng, catalogPlaceId}]` |
| `PUT /me/places/:kind` | rider | kind `home`\|`work`; `{catalogPlaceId}` or `{name, address, lat, lng}` | place · 422 `OUT_OF_AREA`, `SAME_PLACE` |
| `POST /waitlist` | rider | `{area: 2–80, city?}` | 201 entry (repeat joins are ignored) |

## Plans

| Method & path | Auth | Input | Output · errors |
|---|---|---|---|
| `POST /quotes` | rider (60/min) | schedule | `{km, driveMin, pickups:[{weekday, direction, timeMin, pickupMin, night}], startOptions:[dates], modes:{cab, auto:{perRidePaise, perWeek, plans:[{planLength, rides, grossPaise, totalPaise, savePaise, perRidePaise}]}}}` · 422 `PLACES_MISSING`, `OUT_OF_AREA`, schedule rules |
| `POST /subscriptions` | rider (10/10 min) | schedule + `{mode: cab\|auto, planLength: week\|month, startDate, autoRenew?, useWallet? (default true), paymentMethod?: upi\|card, replaceCurrent?}` · header `Idempotency-Key` recommended | 201 `{subscription, payment:{id, receiptNo, amountPaise, walletPaise, status}, checkout:{provider, orderId, keyId, amountPaise, currency} \| null}`. A plan fully covered by the wallet is active immediately. · 409 `ACTIVE_PLAN_EXISTS` (send `replaceCurrent: true` to switch; unused rides of the old plan go to the wallet first) · 422 `NO_CAPACITY` (with the slots that don't fit), `BAD_START_DATE` (with options), `HYBRID_WEEKLY` |
| `POST /payments/:id/confirm` | rider, own payment (20/min) | Razorpay: `{providerPaymentId, signature}` · dev provider: `{outcome: success\|failed}` | `{status: "paid" \| "failed"}`. Paid → plan active and rides generated (holidays become wallet credit). Repeats are harmless. · 403 `BAD_SIGNATURE` · 409 `PAYMENT_FAILED` |
| `GET /subscriptions/current` | rider | — | plan + `slots`, `ridesLeft`, `ridesUsed`, `ridesSkipped`, `pendingPayment`, or `null` |
| `PATCH /subscriptions/current` | rider | `{autoRenew: bool}` | plan |
| `PUT /subscriptions/current/schedule` | rider | `{slots}` | new times apply from the next date a car fits · 422 `NO_CAPACITY` |
| `POST /subscriptions/current/cancel` | rider | — | `{creditedPaise, ridesCancelled}`; unused rides go to the wallet |
| `PUT /subscriptions/current/weeks/:weekStart` | rider, hybrid | `{weekdays: [1-6…]}` (exactly `minDays`) | `{weekStart, weekdays, chargedAt}`; the week is charged Sunday night by the jobs · 422 `PICK_CLOSED`, `PICK_TOO_EARLY`, `HYBRID_DAYS` |

## Rides

Ride object: `{id, date, direction, origin: plan|extra|hybrid_pick, status, planCode, mode, targetMin, pickupAt, dropMin, shiftMin, pricePaise, skipRefund, from, to, startPin, endPin, driver:{name, rating, vehicle, plate}|null, canSkip, skipCutoffAt, canShift}`. PINs are shown only once a driver is assigned.

| Method & path | Auth | Input | Output · errors |
|---|---|---|---|
| `GET /rides` | rider | `from?, to?` (dates), `status?` (comma list), `limit?` ≤ 500 | rides in date order |
| `GET /rides/history` | rider | `before?` (cursor), `limit?` ≤ 50 | completed / no-show / failed rides, newest first, `meta.nextCursor` |
| `GET /rides/:id` | rider, own | — | ride · 404 |
| `POST /rides/:id/skip` | rider, own | — | `{status:"skipped", refund:"cash"\|"wallet", amountPaise, cashRefundsLeftThisMonth}`. First 2 a calendar month go back as cash, the rest to the wallet. Repeating it is harmless (`alreadySkipped`). · 422 `CUTOFF_PASSED` (morning: 8 pm the day before; evening: 3 h before), `NOT_SKIPPABLE` |
| `POST /rides/:id/unskip` | rider, own | — | `{status:"scheduled"}` · 409 `REFUND_SENT` (cash already on its way) · 422 if the wallet credit was already spent, `CUTOFF_PASSED` |
| `POST /rides/:id/shift` | rider, own, evening only | `{minutes: -120…60, 5-min steps}` | `{pickupAt, shiftMin}` · 422 `MORNING_FIXED`, `CUTOFF_PASSED` (later: until 2 h before; earlier: 30 min notice), `NO_CAPACITY` |
| `POST /rides/extra` | rider (`Idempotency-Key`) | `{date, direction, paymentMethod?}` | 201 `{payment, checkout}`; the ride appears once paid (wallet first) · 409 `RIDE_EXISTS`, `RIDE_SKIPPED` · 422 `OUTSIDE_PLAN`, `SUNDAY`, `HOLIDAY`, `NOTICE_TOO_SHORT` (12 h), `NO_CAPACITY` |
| `POST /rides/:id/share` | rider, own, unfinished ride | — | 201 `{token, url, expiresAt}` |
| `POST /rides/:id/call` | rider, own, driver assigned (10/10 min) | — | `{callSid}`: masked call through Exotel · 503 if not configured |
| `POST /sos` | rider (10/10 min) | `{rideId?, lat?, lng?}` | 201 `{id, contactNotified, createdAt}`; the ops queue gets an SOS. Your emergency contact gets an SMS if one is saved. |

## Money

| Method & path | Auth | Input | Output |
|---|---|---|---|
| `GET /wallet` | rider | `before?` (id cursor), `limit?` ≤ 100 | `{balancePaise, cashRefundsLeftThisMonth, transactions:[{id, amountPaise, balanceAfterPaise, kind, description, at}], nextCursor}` |
| `GET /payments` | rider | `status?` (default paid), `before?`, `limit?` ≤ 50 | `[{id, receiptNo, purpose, description, amountPaise, walletPaise, method, status, createdAt, paidAt, planCode}]` |
| `GET /payments/:id` | rider, own | — | payment + `ridesInPlan` |
| `GET /payments/:id/receipt` | rider, own, paid | — | `text/plain` receipt download · 422 `NOT_PAID` |

## Support and chat

| Method & path | Auth | Input | Output |
|---|---|---|---|
| `GET /support` | rider | — | `{callOpen, hours: "5 am to 11 pm IST", chatOpen}` |
| `POST /support/call` | rider (5/10 min) | — | `{callSid}`: support calls you back through Exotel · 422 `LINE_CLOSED` · 503 if `SUPPORT_PHONE` or calling isn't configured |
| `POST /support/tickets` | rider (5/hour) | `{type: one of the 8 app types, description: 10–600, rideId?}` | 201 ticket `{id, ticketNo, type, description, status, rideId, createdAt}`; a system message is added to the support chat |
| `GET /support/tickets` · `GET /support/tickets/:id` | rider, own | — | tickets |
| `GET /messages` | rider | `channel: support\|driver`, `rideId` (driver), `after?` (id), `limit?` ≤ 100 | `[{id, channel, rideId, sender: rider\|agent\|driver\|system, body, clientMsgId, at}]` |
| `POST /messages` | rider (30/min) | `{channel, rideId? (driver), body: 1–300, clientMsgId?}` | 201 message. The same `clientMsgId` returns the existing message. · 422 `NO_DRIVER` |

## Ops desk (staff)

| Method & path | Input | Output · errors |
|---|---|---|
| `GET /ops/rides` | `date?` (default today), `status?` | rides with rider, plan, driver, plate |
| `GET /ops/fleet` | — | `{drivers, vehicles}` |
| `POST /ops/rides/:id/assign` | `{driverId, vehicleId}` | `{status:"assigned"}`; the rider is told by SMS · 422 `WRONG_VEHICLE`, `NOT_ASSIGNABLE` · 409 `DOUBLE_BOOKED` (driver or vehicle within an hour) |
| `POST /ops/rides/:id/status` | `{status, pin?}` | Allowed moves: scheduled→assigned/failed/holiday, assigned→on_the_way/failed/scheduled, on_the_way→arrived/failed, arrived→in_progress (start PIN)/no_show (after the 5-min free wait), in_progress→completed (end PIN). `failed` = "couldn't send a car": a cash refund that doesn't count toward the monthly 2. · 422 `BAD_TRANSITION`, `WRONG_PIN`, `WAIT_NOT_OVER` |
| `POST /ops/rides/:id/driver-message` | `{body}` | 201; appears in the rider's driver chat |
| `GET /ops/tickets` · `POST /ops/tickets/:id/reply` | `status?` · `{body?, status?}` | queue · reply goes to the rider's support chat and an SMS/push |
| `POST /ops/users/:id/messages` | `{body}` | 201 support chat reply |
| `GET /ops/sos` · `POST /ops/sos/:id/resolve` | `status?` | SOS queue · resolve |
| `POST /ops/users/:id/suspend` · `/unsuspend` | `{reason}` | suspends and revokes all sessions · 422 `SELF` · 403 for an ops user acting on an admin |
| `POST /ops/holidays` | `{date, name, city?}` | 201 `{ridesCredited}`: that day's rides become `holiday` and each is credited to its rider's wallet |

## Non-API routes

`GET /`, `GET /app`, `GET /t/:token` serve the rider app (`public/index.html`) with a strict Content-Security-Policy.
