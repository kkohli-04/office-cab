'use strict';
/* Shared building blocks used by several modules: wallet ledger, notification outbox,
   ride generation, fleet capacity, and payment fulfilment. Every function takes a client `c`
   so callers decide the transaction boundary. */
const { E } = require('../lib/errors');
const T = require('../lib/time');
const P = require('../lib/pricing');
const ids = require('../lib/ids');

const ACTIVE_RIDE = ['scheduled', 'assigned', 'on_the_way', 'arrived', 'in_progress'];
const one = r => r.rows[0] || null;

/* ---------------- wallet ---------------- */
async function lockUser(c, userId) { const u = one(await c.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId])); if (!u) throw E.notFound('User'); }
async function walletBalance(c, userId) {
  const r = one(await c.query('SELECT balance_after_paise FROM wallet_transactions WHERE user_id = $1 ORDER BY id DESC LIMIT 1', [userId]));
  return r ? r.balance_after_paise : 0;
}
/* caller must hold the user row lock (lockUser) so balances never race */
async function walletPost(c, userId, amountPaise, kind, description, refs = {}) {
  const bal = await walletBalance(c, userId); const after = bal + amountPaise;
  if (after < 0) throw E.conflict('WALLET_INSUFFICIENT', 'Your wallet doesn\'t have enough for this.', { balancePaise: bal });
  await c.query(`INSERT INTO wallet_transactions (user_id, amount_paise, balance_after_paise, kind, description, ride_id, payment_id, subscription_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [userId, amountPaise, after, kind, description, refs.rideId || null, refs.paymentId || null, refs.subscriptionId || null]);
  return after;
}

/* ---------------- notifications (outbox; dispatched by jobs.js) ---------------- */
const PREF_FOR = { reminder: 'notify_reminder', weekly: 'notify_weekly', offers: 'notify_offers' };
async function notify(c, { userId = null, phone = null, type, title, body, critical = false }) {
  if (!critical && userId && PREF_FOR[type]) {
    const p = one(await c.query(`SELECT ${PREF_FOR[type]} AS on FROM user_preferences WHERE user_id = $1`, [userId]));
    if (p && !p.on) return;
  }
  // Push needs device registration (not built yet); critical alerts go by SMS, the rest wait for push.
  await c.query(`INSERT INTO notifications (user_id, phone, type, channel, critical, title, body, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [userId, phone, type, critical ? 'sms' : 'push', critical, title.slice(0, 80), body.slice(0, 320), 'queued']);
}

/* ---------------- schedule → rides ---------------- */
function slotMap(slots) { const m = {}; for (const s of slots) m[`${s.weekday}${s.direction}`] = s.time_min !== undefined ? s.time_min : s.timeMin; return m; }
/* Rides for [fromDate, toDate) following the weekly template. Returns planned rows (no insert). */
function planRides(sub, slots, fromDate, toDate, weekdaysFilter = null) {
  const out = []; const m = slotMap(slots);
  for (let d = fromDate; d < toDate; d = T.addDays(d, 1)) {
    const wd = T.isoDow(d); if (wd > 6 || (weekdaysFilter && !weekdaysFilter.includes(wd))) continue;
    for (const dir of ['am', 'pm']) {
      const t = m[`${wd}${dir}`]; if (t === undefined) continue;
      out.push({ date: d, direction: dir, target: t, pickupAt: T.atMinutes(d, P.pickupFor(sub.distance_km, dir, t)) });
    }
  }
  return out;
}
/* Hybrid: the rider may pick any Mon–Sat days for a week. A day outside the original template rides at the
   usual time for that direction (the most common one), the same way the app shows it. */
function weekSlots(slots, weekdays) {
  const dirs = [...new Set(slots.map(x => x.direction))];
  const usual = dir => { const n = {}; slots.filter(x => x.direction === dir).forEach(x => { n[x.time_min] = (n[x.time_min] || 0) + 1; }); return +Object.keys(n).sort((a, b) => n[b] - n[a] || a - b)[0]; };
  const out = [];
  for (const wd of weekdays) for (const dir of dirs) { const own = slots.find(x => x.weekday === wd && x.direction === dir); out.push({ weekday: wd, direction: dir, time_min: own ? own.time_min : usual(dir) }); }
  return out;
}
const CURRENT_SLOTS = `SELECT DISTINCT ON (weekday, direction) weekday, direction, time_min FROM subscription_slots WHERE subscription_id = $1 ORDER BY weekday, direction, effective_from DESC`;
async function insertRides(c, sub, planned, origin = 'plan') {
  if (!planned.length) return { created: 0, holidays: 0 };
  const hol = new Set((await c.query('SELECT holiday_date::text AS d FROM holidays WHERE holiday_date = ANY($1::date[])', [planned.map(p => p.date)])).rows.map(r => r.d));
  let created = 0, holidays = 0; const credit = [];
  for (const p of planned) {
    const isHol = hol.has(p.date);
    const r = one(await c.query(`INSERT INTO rides (subscription_id, user_id, service_date, direction, origin, target_min, pickup_at, status, start_pin, end_pin, price_paise)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (subscription_id, service_date, direction) DO NOTHING RETURNING id`,
      [sub.id, sub.user_id, p.date, p.direction, origin, p.target, p.pickupAt, isHol ? 'holiday' : 'scheduled', ids.pin(), ids.pin(), sub.per_ride_paise]));
    if (!r) continue; created++;
    if (isHol) { holidays++; credit.push({ rideId: r.id, date: p.date, direction: p.direction }); }
  }
  if (credit.length) {
    await lockUser(c, sub.user_id);
    for (const h of credit) await walletPost(c, sub.user_id, sub.per_ride_paise, 'holiday_credit', `Holiday ${T.fmtDay(h.date)} · ${h.direction === 'am' ? 'morning' : 'evening'}`, { rideId: h.rideId, subscriptionId: sub.id });
  }
  return { created, holidays };
}

/* ---------------- fleet capacity ---------------- */
/* A vehicle serves one ride per ±60 min window. Returns the wanted rides that would exceed the fleet. */
async function capacityConflicts(c, mode, wanted, { excludeSubscriptionId = null } = {}) {
  if (!wanted.length) return [];
  const fleet = one(await c.query(`SELECT count(*)::int AS n FROM vehicles WHERE type = $1 AND status = 'active'`, [mode])).n;
  if (fleet === 0) return wanted.map(w => ({ date: w.date, direction: w.direction }));
  const { rows } = await c.query(`
    SELECT w.d::text AS date, w.dir AS direction,
      (SELECT count(*)::int FROM rides r JOIN subscriptions s ON s.id = r.subscription_id
        WHERE s.mode = $3 AND r.service_date = w.d AND r.status = ANY($4::text[])
          AND abs(extract(epoch FROM (r.pickup_at - w.p))) < 3600
          AND ($5::uuid IS NULL OR r.subscription_id <> $5::uuid)) AS busy
      FROM unnest($1::date[], $2::timestamptz[], $6::text[]) AS w(d, p, dir)`,
    [wanted.map(w => w.date), wanted.map(w => w.pickupAt), mode, ACTIVE_RIDE, excludeSubscriptionId, wanted.map(w => w.direction)]);
  return rows.filter(r => r.busy >= fleet).map(r => ({ date: r.date, direction: r.direction }));
}

/* ---------------- payments ---------------- */
async function newReceiptNo(c) { for (;;) { const no = ids.code('RCP', 6); const hit = one(await c.query('SELECT 1 FROM payments WHERE receipt_no = $1', [no])); if (!hit) return no; } }

/* Turn a paid payment into what it bought. Runs inside the caller's transaction, after the payment row is locked. */
async function fulfil(c, pay) {
  await lockUser(c, pay.user_id);
  if (pay.wallet_paise > 0) await walletPost(c, pay.user_id, -pay.wallet_paise, 'payment_debit', pay.description, { paymentId: pay.id, subscriptionId: pay.subscription_id });
  if (pay.purpose === 'plan' || pay.purpose === 'renewal') {
    const sub = one(await c.query('SELECT * FROM subscriptions WHERE id = $1 FOR UPDATE', [pay.subscription_id]));
    if (sub.status !== 'pending_payment') throw E.conflict('PLAN_NOT_PENDING', 'This plan is no longer waiting for payment.');
    const slots = (await c.query('SELECT weekday, direction, time_min FROM subscription_slots WHERE subscription_id = $1', [sub.id])).rows;
    const toDate = sub.pattern === 'hybrid' ? T.addDays(sub.start_date, 7) : sub.end_date;
    await insertRides(c, sub, planRides(sub, slots, sub.start_date, toDate), 'plan');
    await c.query(`UPDATE subscriptions SET status = 'active', activated_at = now() WHERE id = $1`, [sub.id]);
    await notify(c, { userId: pay.user_id, type: 'payment', critical: true, title: 'Your plan is booked', body: `${sub.rides_total} rides from ${T.fmtDay(sub.start_date)}. Driver details by 9:30 pm the night before each ride.` });
  } else if (pay.purpose === 'extra_ride') {
    const m = pay.meta; const sub = one(await c.query('SELECT * FROM subscriptions WHERE id = $1', [pay.subscription_id]));
    const r = await insertRides(c, sub, [{ date: m.date, direction: m.direction, target: m.target, pickupAt: m.pickupAt }], 'extra');
    if (!r.created) throw E.conflict('RIDE_EXISTS', 'You already have that ride.');
    const ride = one(await c.query('SELECT id FROM rides WHERE subscription_id = $1 AND service_date = $2 AND direction = $3', [sub.id, m.date, m.direction]));
    await c.query('UPDATE payments SET ride_id = $1 WHERE id = $2', [ride.id, pay.id]);
  } else if (pay.purpose === 'hybrid_week') {
    const m = pay.meta; const sub = one(await c.query('SELECT * FROM subscriptions WHERE id = $1', [pay.subscription_id]));
    const slots = weekSlots((await c.query(CURRENT_SLOTS, [sub.id])).rows, m.weekdays);
    await insertRides(c, sub, planRides(sub, slots, m.weekStart, T.addDays(m.weekStart, 7), m.weekdays), 'hybrid_pick');
    await c.query('UPDATE hybrid_week_picks SET charged_payment_id = $1 WHERE subscription_id = $2 AND week_start = $3', [pay.id, sub.id, m.weekStart]);
    await c.query('UPDATE subscriptions SET end_date = GREATEST(end_date, $2::date) WHERE id = $1', [sub.id, T.addDays(m.weekStart, 7)]);
  }
}

module.exports = { weekSlots, CURRENT_SLOTS, ACTIVE_RIDE, one, lockUser, walletBalance, walletPost, notify, planRides, insertRides, capacityConflicts, newReceiptNo, fulfil, slotMap };
