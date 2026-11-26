# Checklist

Status as of 25 Nov 2026. "Tested" means an automated test in `tests/` passes, or the browser run in `docs/frontend.md` was actually carried out. Nothing else is claimed as tested.

## Phases

| # | Phase | Status |
|---|---|---|
| 1 | Audit of the app (screens, actions, rules) | Done |
| 2 | Database design + ERD | Done: `docs/database.md` |
| 3 | Migrations + seed | Done; applied and re-applied (idempotent) on PostgreSQL 16 |
| 4 | Architecture | Done: routes → services → db; integrations isolated; jobs |
| 5 | Auth & security | Done: `docs/security.md` |
| 6 | APIs | Done: 62 endpoints, `docs/api.md` |
| 7 | Business logic & integrations | Done. The dev stand-ins work. Real providers are coded but untested live (no credentials here). |
| 8 | Frontend integration | Done without design changes: `docs/frontend.md` |
| 9 | Testing | 48 automated tests passing (3 consecutive runs) + a browser end-to-end run |
| 10 | Documentation | Done: README, `.env.example`, `docs/*` |

## Tested (automated)

- **Auth:** phone format, OTP login, hashed codes and tokens, 30 s resend throttle, lockout after 3 wrong codes (holds even for the right code and new codes), expiry, single use, logout revokes, bad/missing token → 401, profile validation, terms required
- **HTTP:** 404 / 405 / bad JSON 400 / oversized body 413
- **Plans:** quote needs places, out-of-area refused, schedule rules (too few days, hybrid days, hybrid must be weekly, start-date window), purchase → pending → paid → active with rides (holidays accounted for), double confirm harmless, declined payment, one open plan per rider, idempotent purchase, cancel credits unused rides to the wallet, auto-renew toggle
- **Authorization:** rider B can't read or act on rider A's payment, receipt, ride or skip; riders can't use ops routes
- **Rides:** 2 cash refunds a month then wallet; undo of each kind; parallel skips of one ride → one refund; parallel skips of six rides → exactly 2 cash + 4 wallet; morning skip cut-off at 8 pm the day before (both sides of the line); wallet can't go negative (API and database); evening shift rules; extra day priced at the plan rate, idempotent, Sunday refused, duplicate refused; share link public and without rider data; tickets, chat dedupe, SOS
- **Ops:** wrong vehicle type, double-booked driver, full lifecycle with start and end PINs, bad transitions, no-show only after the free wait, "couldn't send a car" refund not counted toward the limit, holiday credits, ticket reply reaches the rider, suspension blocks access, can't suspend self
- **Account:** preferences, emergency contact (not own number), export, deletion blocked by plan or wallet, deletion anonymises, keeps financial records and frees the number
- **Jobs:** unpaid plans expire, notifications sent exactly once with two workers, refunds held for the undo window then sent, `runAll` repeatable, renewal creates and pays the next plan once, hybrid week pick charged once with rides on exactly the picked days, evening reminder only before the cut-off
- **Pricing:** month cheaper per ride than week, totals rounded to ₹10, no quarter plan

## Bugs found and fixed during testing

1. Oversized request bodies cut the connection instead of returning 413.
2. Replaying an extra-day request with the same `Idempotency-Key` returned a 409 instead of the original response.
3. Hybrid riders picking a weekday outside their first week's days got no ride (and weren't charged) for it.
4. The evening reminder went out after the 8 pm cut-off it told riders to beat.

## Not done / not verifiable here

| Item | Why | What's needed |
|---|---|---|
| Live SMS (MSG91), payments and refunds (Razorpay), calls (Exotel) | No credentials or outbound network here | Keys in `.env`, DLT templates for SMS, the Razorpay webhook; then a test run |
| Auto-renew and hybrid weekly charges with real money | Needs Razorpay recurring / UPI AutoPay mandates | Product decision on the mandate step at first purchase |
| Push notifications | No device registration (web prototype) | Native app or PWA + FCM; SMS covers critical alerts meanwhile |
| Live driver location / ETA | No driver app | The "4 min" and the moving car on Home are fixed parts of the design |
| Ops desk UI | Not in the brief (the brief covers the rider app) | The ops APIs exist and are tested; a screen for them is a separate piece of work |
| Rate limits across several instances | In memory today | Redis, when running more than one API instance |
| Idempotency-key cleanup | Rows are kept indefinitely | A daily delete of keys older than 7 days |

## Open decisions for you

1. **Wallet money at account deletion.** Deletion is blocked until the balance is 0, and there's no "refund my wallet to bank" endpoint. Should support refund it by hand, or should the app offer it?
2. **GST on receipts.** Receipts say "Tax details will appear once GST registration is confirmed." This needs the GSTIN, the rate, and whether prices include tax.
3. **Legal text.** Terms, privacy and refund policy screens still show the prototype's text and need the final versions.
4. **Holiday on the calendar.** The design has no "holiday" day state, so holiday rides show as not-an-office-day (the wallet credit is visible in the wallet). A label for it would be a design change, so I left it.
5. **Recurring payments.** Auto-renew is on by default in the design. Without a mandate, renewals fail and the rider is told to pay in the app. Should the default stay on?
