'use strict';
/* HTTP API, version 1. Controllers are thin: validate → service → respond. */
const { Router, ok, send } = require('./lib/http');
const { validate } = require('./lib/validate');
const { E } = require('./lib/errors');
const mw = require('./middleware');
const { db } = require('./db');
const auth = require('./services/auth');
const users = require('./services/users');
const places = require('./services/places');
const plans = require('./services/plans');
const rides = require('./services/rides');
const acct = require('./services/account');
const ops = require('./services/ops');
const P = require('./lib/pricing');

const r = new Router();
const A = mw.auth;
const staff = mw.role('ops', 'admin');
const idem = req => { const k = req.headers['idempotency-key']; if (k && !/^[A-Za-z0-9_-]{8,64}$/.test(k)) throw E.validation([{ field: 'Idempotency-Key', issue: '8-64 letters, digits, _ or -' }]); return k || null; };
const q = req => Object.fromEntries(new URL(req.url, 'http://x').searchParams);

const SLOT = { type: 'object', of: { weekday: { type: 'int', required: true, min: 1, max: 6 }, direction: { type: 'string', required: true, enum: ['am', 'pm'] }, timeMin: { type: 'int', required: true, min: 0, max: 1439 } } };
const SCHEDULE = { pattern: { type: 'string', required: true, enum: ['daily', 'hybrid'] }, minDays: { type: 'int', min: 2, max: 4 }, slots: { type: 'array', required: true, min: 1, max: 12, items: SLOT } };
const needMinDays = b => { if (b.pattern === 'hybrid' && !b.minDays) throw E.validation([{ field: 'minDays', issue: 'required for hybrid' }]); };

/* ---------- public ---------- */
r.get('/api/v1/health', async (req, res) => { await db().query('SELECT 1'); ok(res, { status: 'ok', time: new Date().toISOString() }); });
r.get('/api/v1/config', async (req, res) => ok(res, { rules: P.RULES, supportHours: acct.supportHours() }));
r.get('/api/v1/zones', async (req, res) => ok(res, await places.zones()));
r.get('/api/v1/places/search', mw.rateLimit('search', 60, 60), async (req, res) => {
  const v = validate(q(req), { q: { type: 'string', required: true, min: 1, max: 60 } }); ok(res, await places.search(v.q));
});
r.get('/api/v1/places/catalog', mw.rateLimit('catalog', 30, 60), async (req, res) => ok(res, await places.catalog()));
r.get('/api/v1/shared-trips/:token', mw.rateLimit('share', 60, 60), async (req, res) => {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(req.params.token)) throw E.notFound('Trip link'); ok(res, await rides.sharedTrip(req.params.token));
});
r.post('/api/v1/payments/webhook', mw.rateLimit('webhook', 300, 60), async (req, res) => ok(res, await plans.webhook(req.rawBody || '', req.headers['x-razorpay-signature'])));

/* ---------- auth ---------- */
r.post('/api/v1/auth/otp', mw.rateLimit('otp-ip', 10, 600), mw.optionalAuth, async (req, res) => {
  const b = validate(req.body, { phone: { type: 'phone', required: true }, purpose: { type: 'string', enum: ['login', 'change_phone'] } });
  ok(res, await auth.requestOtp({ phone: b.phone, purpose: b.purpose || 'login', user: req.user, ip: req.ip }), null, 201);
});
r.post('/api/v1/auth/verify', mw.rateLimit('verify-ip', 30, 600), mw.optionalAuth, async (req, res) => {
  const b = validate(req.body, { challengeId: { type: 'uuid', required: true }, code: { type: 'string', required: true, pattern: /^\d{6}$/, patternMsg: 'must be 6 digits' } });
  ok(res, await auth.verifyOtp({ ...b, user: req.user, ip: req.ip, userAgent: req.headers['user-agent'] }));
});
r.post('/api/v1/auth/logout', A, async (req, res) => { await auth.logout(req.user.session_id); ok(res, { loggedOut: true }); });

/* ---------- me ---------- */
r.get('/api/v1/me', A, async (req, res) => ok(res, await users.me(req.user.id)));
r.patch('/api/v1/me', A, async (req, res) => {
  const b = validate(req.body, { name: { type: 'string', min: 2, max: 40, pattern: /^[\p{L} .'-]+$/u, patternMsg: 'letters, spaces, . \' - only' }, email: { type: 'email', max: 254, nullable: true }, acceptTerms: { type: 'bool' } });
  if (req.body.email === '' || req.body.email === null) b.email = null;
  ok(res, await users.updateProfile(req.user.id, b));
});
r.put('/api/v1/me/preferences', A, async (req, res) => {
  const perm = { type: 'string', enum: ['unknown', 'granted', 'denied', 'skipped'] };
  ok(res, await users.updatePreferences(req.user.id, validate(req.body, { notifyReminder: { type: 'bool' }, notifyWeekly: { type: 'bool' }, notifyOffers: { type: 'bool' }, pushPermission: perm, locationPermission: perm, autoRenew: { type: 'bool' } })));
});
r.put('/api/v1/me/emergency-contact', A, async (req, res) => {
  ok(res, await users.setEmergencyContact(req.user, validate(req.body, { name: { type: 'string', required: true, min: 2, max: 40 }, phone: { type: 'phone', required: true }, relation: { type: 'string', enum: ['Parent', 'Partner', 'Sibling', 'Friend', 'Other'] } })));
});
r.del('/api/v1/me/emergency-contact', A, async (req, res) => { await users.removeEmergencyContact(req.user.id); ok(res, { removed: true }); });
r.get('/api/v1/me/export', A, mw.rateLimit('export', 5, 3600, req => req.user.id), async (req, res) => ok(res, await users.exportData(req.user.id)));
r.del('/api/v1/me', A, async (req, res) => {
  const b = validate(req.body, { confirm: { type: 'string', required: true } });
  if (b.confirm.toUpperCase() !== 'DELETE') throw E.validation([{ field: 'confirm', issue: 'type DELETE to confirm' }]);
  ok(res, await users.deleteAccount(req.user.id));
});

/* ---------- places ---------- */
r.get('/api/v1/me/places', A, async (req, res) => ok(res, await places.list(req.user.id)));
r.put('/api/v1/me/places/:kind', A, async (req, res) => {
  if (!['home', 'work'].includes(req.params.kind)) throw E.notFound('Place type');
  const b = validate(req.body, { catalogPlaceId: { type: 'string', max: 20 }, name: { type: 'string', max: 80 }, address: { type: 'string', max: 200 }, lat: { type: 'number', min: -90, max: 90 }, lng: { type: 'number', min: -180, max: 180 } });
  ok(res, await places.setPlace(req.user.id, req.params.kind, b));
});
r.post('/api/v1/waitlist', A, async (req, res) => ok(res, await places.joinWaitlist(req.user, validate(req.body, { area: { type: 'string', required: true, min: 2, max: 80 }, city: { type: 'string', max: 40 } })), null, 201));

/* ---------- quotes & plans ---------- */
r.post('/api/v1/quotes', A, mw.rateLimit('quote', 60, 60, req => req.user.id), async (req, res) => { const b = validate(req.body, SCHEDULE); needMinDays(b); ok(res, await plans.quote(req.user.id, b)); });
r.post('/api/v1/subscriptions', A, mw.rateLimit('buy', 10, 600, req => req.user.id), async (req, res) => {
  const b = validate(req.body, { ...SCHEDULE, mode: { type: 'string', required: true, enum: ['cab', 'auto'] }, planLength: { type: 'string', required: true, enum: ['week', 'month'] },
    startDate: { type: 'date', required: true }, autoRenew: { type: 'bool' }, useWallet: { type: 'bool' }, paymentMethod: { type: 'string', enum: ['upi', 'card'] }, replaceCurrent: { type: 'bool' } });
  needMinDays(b); b.paymentMethod = b.paymentMethod || 'upi';
  ok(res, await plans.create(req.user, b, idem(req)), null, 201);
});
r.get('/api/v1/subscriptions/current', A, async (req, res) => ok(res, await plans.current(req.user.id)));
r.patch('/api/v1/subscriptions/current', A, async (req, res) => ok(res, await plans.setAutoRenew(req.user.id, validate(req.body, { autoRenew: { type: 'bool', required: true } }).autoRenew)));
r.put('/api/v1/subscriptions/current/schedule', A, async (req, res) => ok(res, await plans.updateTimes(req.user.id, validate(req.body, { slots: SCHEDULE.slots }).slots)));
r.post('/api/v1/subscriptions/current/cancel', A, async (req, res) => ok(res, await plans.cancel(req.user.id)));
r.put('/api/v1/subscriptions/current/weeks/:weekStart', A, async (req, res) => {
  const p = validate(req.params, { weekStart: { type: 'date', required: true } });
  const b = validate(req.body, { weekdays: { type: 'array', required: true, min: 1, max: 6, items: { type: 'int', min: 1, max: 6 } } });
  ok(res, await plans.pickWeek(req.user.id, p.weekStart, b.weekdays));
});
r.post('/api/v1/payments/:id/confirm', A, mw.rateLimit('confirm', 20, 60, req => req.user.id), async (req, res) => {
  const p = validate(req.params, { id: { type: 'uuid', required: true } });
  const b = validate(req.body, { providerPaymentId: { type: 'string', max: 64 }, signature: { type: 'string', max: 128 }, outcome: { type: 'string', enum: ['success', 'failed'] } });
  ok(res, await plans.confirmPayment(req.user, p.id, b));
});

/* ---------- rides ---------- */
r.get('/api/v1/rides', A, async (req, res) => {
  const v = validate(q(req), { from: { type: 'date' }, to: { type: 'date' }, status: { type: 'string', max: 120, pattern: /^[a-z_,]+$/ }, limit: { type: 'int', min: 1, max: 500 } });
  ok(res, await rides.list(req.user.id, v));
});
r.get('/api/v1/rides/history', A, async (req, res) => {
  const v = validate(q(req), { before: { type: 'string', max: 40 }, limit: { type: 'int', min: 1, max: 50 } });
  const out = await rides.history(req.user.id, v); ok(res, out.items, { nextCursor: out.nextCursor });
});
const rideId = req => validate(req.params, { id: { type: 'uuid', required: true } }).id;
r.get('/api/v1/rides/:id', A, async (req, res) => ok(res, await rides.get(req.user.id, rideId(req))));
r.post('/api/v1/rides/:id/skip', A, async (req, res) => ok(res, await rides.skip(req.user.id, rideId(req))));
r.post('/api/v1/rides/:id/unskip', A, async (req, res) => ok(res, await rides.unskip(req.user.id, rideId(req))));
r.post('/api/v1/rides/:id/shift', A, async (req, res) => {
  const b = validate(req.body, { minutes: { type: 'int', required: true, min: -P.RULES.earlyMax, max: P.RULES.shiftLaterMax } });
  if (b.minutes % 5) throw E.validation([{ field: 'minutes', issue: 'must be in 5-minute steps' }]);
  ok(res, await rides.shift(req.user.id, rideId(req), b.minutes));
});
r.post('/api/v1/rides/extra', A, async (req, res) => {
  const b = validate(req.body, { date: { type: 'date', required: true }, direction: { type: 'string', required: true, enum: ['am', 'pm'] }, paymentMethod: { type: 'string', enum: ['upi', 'card'] } });
  ok(res, await rides.addExtra(req.user, b, idem(req)), null, 201);
});
r.post('/api/v1/rides/:id/share', A, async (req, res) => ok(res, await rides.share(req.user.id, rideId(req)), null, 201));
r.post('/api/v1/rides/:id/call', A, mw.rateLimit('call', 10, 600, req => req.user.id), async (req, res) => ok(res, await rides.callDriver(req.user, rideId(req))));
r.post('/api/v1/sos', A, mw.rateLimit('sos', 10, 600, req => req.user.id), async (req, res) => {
  const b = validate(req.body, { rideId: { type: 'uuid' }, lat: { type: 'number', min: -90, max: 90 }, lng: { type: 'number', min: -180, max: 180 } });
  ok(res, await rides.sos(req.user, b), null, 201);
});

/* ---------- money ---------- */
r.get('/api/v1/wallet', A, async (req, res) => {
  const v = validate(q(req), { before: { type: 'int', min: 1 }, limit: { type: 'int', min: 1, max: 100 } });
  const w = await acct.wallet(req.user.id, v); ok(res, w, { nextCursor: w.nextCursor });
});
r.get('/api/v1/payments', A, async (req, res) => {
  const v = validate(q(req), { before: { type: 'string', max: 40 }, limit: { type: 'int', min: 1, max: 50 }, status: { type: 'string', enum: ['paid', 'failed', 'created'] } });
  const out = await acct.payments(req.user.id, v); ok(res, out.items, { nextCursor: out.nextCursor });
});
r.get('/api/v1/payments/:id', A, async (req, res) => ok(res, await acct.payment(req.user.id, validate(req.params, { id: { type: 'uuid', required: true } }).id)));
r.get('/api/v1/payments/:id/receipt', A, async (req, res) => {
  const id = validate(req.params, { id: { type: 'uuid', required: true } }).id; const text = await acct.receiptText(req.user, id);
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename="bloop-receipt.txt"`, 'Cache-Control': 'no-store' }); res.end(text);
});

/* ---------- support & chat ---------- */
r.get('/api/v1/support', A, async (req, res) => ok(res, acct.supportHours()));
r.post('/api/v1/support/call', A, mw.rateLimit('supcall', 5, 600, req => req.user.id), async (req, res) => ok(res, await acct.callSupport(req.user)));
r.post('/api/v1/support/tickets', A, async (req, res) => ok(res, await acct.createTicket(req.user.id, validate(req.body, { rideId: { type: 'uuid' }, type: { type: 'string', required: true, enum: acct.TYPES }, description: { type: 'string', required: true, min: 10, max: 600 } })), null, 201));
r.get('/api/v1/support/tickets', A, async (req, res) => ok(res, await acct.tickets(req.user.id)));
r.get('/api/v1/support/tickets/:id', A, async (req, res) => ok(res, await acct.ticket(req.user.id, validate(req.params, { id: { type: 'uuid', required: true } }).id)));
r.get('/api/v1/messages', A, async (req, res) => ok(res, await acct.messages(req.user.id, validate(q(req), { channel: { type: 'string', required: true, enum: ['support', 'driver'] }, rideId: { type: 'uuid' }, after: { type: 'int', min: 0 }, limit: { type: 'int', min: 1, max: 100 } }))));
r.post('/api/v1/messages', A, mw.rateLimit('msg', 30, 60, req => req.user.id), async (req, res) => {
  const b = validate(req.body, { channel: { type: 'string', required: true, enum: ['support', 'driver'] }, rideId: { type: 'uuid' }, body: { type: 'string', required: true, min: 1, max: 300 }, clientMsgId: { type: 'string', max: 40, pattern: /^[A-Za-z0-9_-]+$/ } });
  if (b.channel === 'driver' && !b.rideId) throw E.validation([{ field: 'rideId', issue: 'required for driver chat' }]);
  ok(res, await acct.sendMessage(req.user.id, b), null, 201);
});

/* ---------- ops desk ---------- */
r.get('/api/v1/ops/rides', A, staff, async (req, res) => ok(res, await ops.listRides(validate(q(req), { date: { type: 'date' }, status: { type: 'string', max: 120, pattern: /^[a-z_,]+$/ } }))));
r.get('/api/v1/ops/fleet', A, staff, async (req, res) => ok(res, await ops.fleet()));
r.post('/api/v1/ops/rides/:id/assign', A, staff, async (req, res) => ok(res, await ops.assign(rideId(req), validate(req.body, { driverId: { type: 'uuid', required: true }, vehicleId: { type: 'uuid', required: true } }))));
r.post('/api/v1/ops/rides/:id/status', A, staff, async (req, res) => {
  const b = validate(req.body, { status: { type: 'string', required: true, enum: ['scheduled', 'on_the_way', 'arrived', 'in_progress', 'completed', 'no_show', 'failed'] }, pin: { type: 'string', pattern: /^\d{4}$/ } });
  ok(res, await ops.setStatus(rideId(req), b.status, b));
});
r.post('/api/v1/ops/rides/:id/driver-message', A, staff, async (req, res) => ok(res, await ops.driverMessage(rideId(req), validate(req.body, { body: { type: 'string', required: true, min: 1, max: 300 } }).body), null, 201));
r.get('/api/v1/ops/tickets', A, staff, async (req, res) => ok(res, await ops.listTickets(validate(q(req), { status: { type: 'string', enum: ['open', 'in_progress', 'resolved'] } }))));
r.post('/api/v1/ops/tickets/:id/reply', A, staff, async (req, res) => ok(res, await ops.replyTicket(req.user, validate(req.params, { id: { type: 'uuid', required: true } }).id, validate(req.body, { body: { type: 'string', min: 1, max: 300 }, status: { type: 'string', enum: ['open', 'in_progress', 'resolved'] } }))));
r.post('/api/v1/ops/users/:id/messages', A, staff, async (req, res) => ok(res, await ops.supportReply(req.user, validate(req.params, { id: { type: 'uuid', required: true } }).id, validate(req.body, { body: { type: 'string', required: true, min: 1, max: 300 } }).body), null, 201));
r.get('/api/v1/ops/sos', A, staff, async (req, res) => ok(res, await ops.listSos(validate(q(req), { status: { type: 'string', enum: ['open', 'resolved'] } }))));
r.post('/api/v1/ops/sos/:id/resolve', A, staff, async (req, res) => ok(res, await ops.resolveSos(req.user, validate(req.params, { id: { type: 'uuid', required: true } }).id)));
r.post('/api/v1/ops/users/:id/suspend', A, staff, async (req, res) => ok(res, await ops.setSuspended(req.user, validate(req.params, { id: { type: 'uuid', required: true } }).id, true, validate(req.body, { reason: { type: 'string', required: true, min: 3, max: 200 } }).reason)));
r.post('/api/v1/ops/users/:id/unsuspend', A, staff, async (req, res) => ok(res, await ops.setSuspended(req.user, validate(req.params, { id: { type: 'uuid', required: true } }).id, false)));
r.post('/api/v1/ops/holidays', A, mw.role('admin', 'ops'), async (req, res) => ok(res, await ops.addHoliday(validate(req.body, { date: { type: 'date', required: true }, name: { type: 'string', required: true, min: 2, max: 60 }, city: { type: 'string', max: 40 } })), null, 201));

module.exports = r;
