# Integrations

Every adapter is in `src/integrations/index.js` and reads credentials from the environment. **A provider that isn't configured returns `503 INTEGRATION_NOT_CONFIGURED`. Nothing pretends to succeed.** The development stand-ins (`console` SMS, `dev` payments) are refused when `NODE_ENV=production`.

None of the real providers have been exercised against their live APIs from this environment: there are no credentials and no outbound network. The request formats follow each provider's public API. Treat the first run with real keys as the integration test.

| Service | Provider | Status | To turn it on |
|---|---|---|---|
| OTP and critical SMS | MSG91 | Implemented, untested live | `SMS_PROVIDER=msg91`, `MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, and for OTPs a DLT-approved template in `MSG91_OTP_TEMPLATE_ID`. Indian SMS needs DLT registration of the sender id and templates. |
| Payments | Razorpay Orders + Checkout | Implemented, untested live | `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`. Add a webhook in the Razorpay dashboard to `https://<host>/api/v1/payments/webhook` (events `payment.captured`, `payment.failed`) and put its secret in `RAZORPAY_WEBHOOK_SECRET`. The app loads `checkout.razorpay.com/v1/checkout.js` only when the provider is Razorpay. |
| Refunds | Razorpay Refunds | Implemented, untested live | Same keys. The refund job sends pending cash refunds 10 minutes after a skip (so "Undo" still works) and records the provider's refund id. |
| Auto-renew, hybrid weekly charges | Razorpay recurring (UPI AutoPay / e-mandate) | **Not available.** The renewal job creates the next plan and tries to charge. Without a mandate the payment is recorded as failed (`NO_MANDATE`) and the rider is told. In `dev` mode it succeeds. | Enable Razorpay Subscriptions/Recurring on the account and collect a mandate at first purchase. This needs a product decision about the authorisation screen. |
| Push notifications | Firebase Cloud Messaging | **Not wired.** Push rows are marked `skipped`. Every critical alert (driver assigned, on the way, arrived, couldn't send a car, holiday, plan events) also goes by SMS. | Needs device-token registration from a native or PWA client, plus `FCM_SERVER_KEY`. |
| Masked calls (driver, support) | Exotel Connect | Implemented, untested live | `EXOTEL_SID`, `EXOTEL_TOKEN`, `EXOTEL_CALLER_ID`, and `SUPPORT_PHONE` for the support line. Until then the call buttons show "isn't set up on this server yet". |
| Maps / geocoding | — | **Not used.** Address search uses the seeded Bengaluru catalogue, and custom points are accepted by lat/lng inside the zone. Distance is straight-line × 1.35 (the same rule the app uses). | A geocoding and routing provider would replace both. Not in the PRD for V1. |
| Live driver location / ETA | — | **Not available.** There's no driver app. Ride stages come from the ops desk (`/ops/rides/:id/status`). The "4 min" ETA and the moving car on the rider's home screen are fixed parts of the design, not live data. | Needs a driver app that reports location. |

## Background jobs (`src/jobs.js`)

They run every minute in the API process (`JOBS_ENABLED=true`), or once with `npm run jobs` from an external scheduler. Each job is safe to repeat and safe across instances (row locks with `SKIP LOCKED`).

| Job | What it does |
|---|---|
| `dispatchNotifications` | Sends queued SMS (claims rows first, retries up to 5 times). Marks push as skipped. |
| `processRefunds` | Sends pending cash refunds to the payment provider after the 10-minute undo window. |
| `expirePending` | Unpaid purchases expire after 30 minutes, which frees the rider to buy again. |
| `renewals` | Reminder 3 days before the end. On the end date: ends the plan, and if auto-renew is on, creates and charges the next one (wallet first). |
| `chargeHybridWeeks` | Sunday from 9 pm: charges each hybrid rider's next week (picked days, or the usual ones repeated). |
| `eveningReminders` | 7–8 pm (an hour before the 8 pm morning-skip cut-off): reminder about tomorrow's rides, respecting the rider's notification switch. |
