# Frontend ↔ backend

The app's design is unchanged. `web/app.html` is the published design file (version of 4 Dec 2026: Slate theme, intro screens, separate Rides tab), without the page wrapper the publisher adds. `npm run build:web` writes `public/index.html`, which is that file plus `web/server-link.js` placed before its last line (`boot();`).

At start-up the page calls `GET /api/v1/health` on its own origin:

* **Served by the API** → server mode. Every action below goes to the API, and the screens render what the API returns.
* **Opened anywhere else** (e.g. the published prototype) → the original local prototype behaviour, unchanged.

No screen, style or wording was redesigned. The server link only swaps where the data comes from. There are four small text substitutions, made where the prototype said something that would now be false:

1. The call sheet's "Prototype: the call itself is simulated here" becomes "We're ringing your phone now".
2. The share sheet shows the real link from the API, not a made-up `bloop.app` one.
3. The OTP banner says it's a development code (only when the server exposes dev codes).
4. The "Morning pickup" sheet says a one-day change isn't available yet. The prototype can move a single morning pickup, but `POST /rides/:id/shift` is evening only.

## Action → API

| App action (data-act / function) | API |
|---|---|
| Boot / reload | token from `localStorage` → `GET /me`, `/subscriptions/current`, `/rides`, `/wallet`, `/payments`, `/rides/history`, `/support/tickets`, `/messages`; plus `GET /places/catalog` and `/config` |
| `sendOtp`, `resendOtp` | `POST /auth/otp` (purpose `change_phone` in the change-number flow) |
| `verifyOtp` (6th digit typed) | `POST /auth/verify` (wrong code → tries left, lockout, expiry come from the server) |
| `saveSetup` | `PATCH /me` with `acceptTerms` |
| `permsDone` | `PUT /me/preferences` (permission answers) |
| Address search | the server's catalogue (`GET /places/catalog`) replaces the built-in list |
| Plan screen (quote) | `PUT /me/places/home`, `PUT /me/places/work`, `POST /quotes`. Per-ride price and plan totals shown are the server's. |
| `book` | `POST /subscriptions` (Idempotency-Key, `replaceCurrent` when changing plan) → Razorpay Checkout or dev checkout → `POST /payments/:id/confirm` |
| `doSkip`, `undoSkip` | `POST /rides/:id/skip`, `/unskip` |
| `doShift`, `doEarly` | `POST /rides/:id/shift` (+ / − minutes) |
| `doExtra` | `POST /rides/extra` → checkout → confirm |
| `savePick` (hybrid) | `PUT /subscriptions/current/weeks/:monday` |
| `autopaySub` | `PATCH /subscriptions/current` |
| `doCancelPlan` | `POST /subscriptions/current/cancel` |
| `doWaitlist` | `POST /waitlist` |
| `saveProfile`, `changePhone` | `PATCH /me`; change number = OTP flow with `change_phone` |
| `saveContact`, `removeContact` | `PUT` / `DELETE /me/emergency-contact` |
| `notif` toggles | `PUT /me/preferences` (reverted on failure) |
| Receipts list / `download` receipt | `GET /payments`, `GET /payments/:id/receipt` |
| `download` my data | `GET /me/export` |
| `sendIssue` | `POST /support/tickets` |
| `openChat`, `sendMsg`, `retryMsg` | `GET` / `POST /messages` (`clientMsgId` makes a retry safe). Replies come from the ops desk; the prototype's canned auto-replies are gone. |
| `call` (driver), `callSupport` | `POST /rides/:id/call`, `POST /support/call` |
| SOS (hold 2 s) | `POST /sos` with the browser location if permitted |
| `share` | `POST /rides/:id/share` |
| `doLogout` | `POST /auth/logout` |
| `doDelete` | `DELETE /me` |
| Live ride stages | polled every 15 s while Home, Rides, History or Account is open; the chat every 15 s while open |

Errors are shown with the app's existing patterns. Network failures show the offline line or offline bar ("No internet. … didn't go through"). Business-rule refusals show the notification banner with the server's message (for example "Morning rides can be skipped until 8 pm the day before.").

## Review panel (outside the phone frame)

These are prototype controls, not part of the rider's app. In server mode:

* **Phone is offline** still works: requests are refused locally, as with no network.
* **Payment fails once** still works with the dev payment provider (the dev checkout declines).
* **No cab free / We can't send a car / No-show** are disabled. On a live server these come from real capacity and the ops desk (`/ops/rides/:id/status`).
* **Send next ride update** refreshes from the server.
* **Jump to checkout** is disabled.
* **Reset app** signs out.

## Verified in a real browser (Chromium, against the running API)

New number → OTP from the server (a wrong code shows tries left) → profile → permissions → route → days → server quote (₹150/ride, ₹5,820/month for Mon–Fri both ways, HSR → Ecospace) → purchase with dev checkout → "Your month is booked" → Home shows the plan. Then: skip (cash refund, "₹150 back to Google Pay UPI") and undo, receipts from the server, support ticket and chat message saved, a page reload keeps the session and reloads data, offline toggle shows the offline line. Separately, an ops-desk assignment and "on the way" appeared on the rider's Home with the real driver, vehicle, plate and start PIN.

Not exercised in the browser: Razorpay Checkout (no keys), the change-number flow, account deletion and export from the UI (both covered by API tests), hybrid week picking from the UI (covered by API tests).
