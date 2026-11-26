'use strict';
/* Quotes, plan purchase, payment confirmation, plan changes, cancellation, hybrid weeks. */
const { db } = require('../db');
const { config } = require('../config');
const { E } = require('../lib/errors');
const T = require('../lib/time');
const P = require('../lib/pricing');
const ids = require('../lib/ids');
const { payments: payGw } = require('../integrations');
const core = require('./core');
const { one } = core;
const { zoneFor } = require('./places');

const rupees = n => Math.round(n * 100);

/* ---------- schedule rules (same as the weekly-rides board) ---------- */
function normalizeSchedule({ pattern, minDays, slots }) {
  const seen = new Set(); const errs = [];
  for (const s of slots) {
    const k = `${s.weekday}${s.direction}`; if (seen.has(k)) errs.push({ field: 'slots', issue: `duplicate ride for weekday ${s.weekday} ${s.direction}` }); seen.add(k);
    const [lo, hi] = s.direction === 'am' ? P.RULES.amRange : P.RULES.pmRange;
    if (s.timeMin < lo || s.timeMin > hi) errs.push({ field: 'slots', issue: `${s.direction === 'am' ? 'reach-work' : 'leave-work'} time must be between ${T.fmtMin(lo)} and ${T.fmtMin(hi)}` });
    if (s.timeMin % 5 !== 0) errs.push({ field: 'slots', issue: 'times must be in 5-minute steps' });
  }
  if (errs.length) throw E.validation(errs);
  const days = [...new Set(slots.map(s => s.weekday))];
  if (pattern === 'daily' && days.length < 3) throw E.rule('TOO_FEW_DAYS', 'Pick at least 3 office days, or choose Hybrid.');
  if (pattern === 'hybrid' && days.length !== minDays) throw E.rule('HYBRID_DAYS', `Your plan is ${minDays} office days a week. ${days.length} picked.`);
  return slots.map(s => ({ weekday: s.weekday, direction: s.direction, timeMin: s.timeMin })).sort((a, b) => a.weekday - b.weekday || a.direction.localeCompare(b.direction));
}
function startOptions(slots, max = 10) {
  const now = T.nowMs(); const today = T.istDate(now);
  const first = T.istParts(now).h >= P.RULES.skipCutoffHour ? 2 : 1;
  const wds = new Set(slots.map(s => s.weekday)); const out = [];
  for (let i = first; out.length < max && i < P.RULES.startWindowDays; i++) { const d = T.addDays(today, i); if (wds.has(T.isoDow(d))) out.push(d); }
  return out;
}

async function loadRoute(c, userId) {
  const places = (await c.query('SELECT * FROM user_places WHERE user_id = $1', [userId])).rows;
  const from = places.find(p => p.kind === 'home'), to = places.find(p => p.kind === 'work');
  if (!from || !to) throw E.rule('PLACES_MISSING', 'Add your home and work first.');
  for (const p of [from, to]) if (!(await zoneFor(c, p.lat, p.lng))) throw E.rule('OUT_OF_AREA', `${p.name} is outside the area we serve.`);
  const km = P.kmBetween(from, to);
  if (km > P.RULES.maxKm) throw E.rule('TOO_FAR', `Home and work are ${km} km apart. We take rides up to ${P.RULES.maxKm} km.`);
  return { from, to, km };
}

async function quote(userId, body) {
  const pool = db();
  const { km } = await loadRoute(pool, userId);
  const slots = normalizeSchedule(body);
  const starts = startOptions(slots);
  const sample = starts[0] ? core.planRides({ distance_km: km }, slots, starts[0], T.addDays(starts[0], 7)) : [];
  const modes = {};
  for (const mode of ['cab', 'auto']) {
    const q = P.quote({ mode, km, slots });
    const plans = (body.pattern === 'hybrid' ? ['week'] : ['week', 'month']).map(len => { const t = P.planTotal({ perRide: q.perRide, perWeek: q.perWeek, pattern: body.pattern, planLength: len }); return { planLength: len, rides: t.rides, totalPaise: rupees(t.total), grossPaise: rupees(t.gross), savePaise: rupees(t.discount), perRidePaise: rupees(t.per) }; });
    const full = await core.capacityConflicts(pool, mode, sample);
    modes[mode] = { perRidePaise: rupees(q.perRide), perWeek: q.perWeek, night: q.night, available: full.length === 0, fullSlots: full, plans };
  }
  const amSlot = slots.find(s => s.direction === 'am');
  return { km, driveMin: amSlot ? P.driveMin(km, amSlot.timeMin - 30) : P.driveMin(km, 1080), pickups: P.quote({ mode: 'cab', km, slots }).rows.map(r => ({ weekday: r.weekday, direction: r.direction, timeMin: r.timeMin, pickupMin: r.pickupMin, night: r.night })), startOptions: starts, modes };
}

const subOut = s => s && ({ id: s.id, code: s.code, status: s.status, mode: s.mode, pattern: s.pattern, minDays: s.min_days, planLength: s.plan_length, from: s.from_snapshot, to: s.to_snapshot,
  km: s.distance_km, perRidePaise: s.per_ride_paise, ridesTotal: s.rides_total, totalPaise: s.total_paise, grossPaise: s.gross_paise, startDate: s.start_date, endDate: s.end_date, autoRenew: s.auto_renew, activatedAt: s.activated_at, cancelledAt: s.cancelled_at });

/* Cancel inside a transaction: unrun rides → cancelled, their value → wallet. */
async function cancelInTx(c, sub, reason) {
  const rides = (await c.query(`UPDATE rides SET status = 'cancelled', version = version + 1 WHERE subscription_id = $1 AND status IN ('scheduled', 'assigned') RETURNING id, price_paise`, [sub.id])).rows;
  const value = rides.reduce((s, r) => s + r.price_paise, 0);
  await core.lockUser(c, sub.user_id);
  if (value > 0) await core.walletPost(c, sub.user_id, value, 'cancel_credit', `${reason}: ${rides.length} unused rides`, { subscriptionId: sub.id });
  await c.query(`UPDATE subscriptions SET status = 'cancelled', cancelled_at = now() WHERE id = $1`, [sub.id]);
  return { creditedPaise: value, ridesCancelled: rides.length };
}

/* ---------- purchase ---------- */
async function create(user, body, idemKey) {
  const pool = db();
  if (idemKey) { const hit = one(await pool.query('SELECT response FROM idempotency_keys WHERE user_id = $1 AND key = $2', [user.id, idemKey])); if (hit) return hit.response; }
  const route = await loadRoute(pool, user.id);
  const slots = normalizeSchedule(body);
  if (body.pattern === 'hybrid' && body.planLength !== 'week') throw E.rule('HYBRID_WEEKLY', 'Hybrid plans go week to week.');
  const starts = startOptions(slots, 30);
  if (!starts.includes(body.startDate)) throw E.rule('BAD_START_DATE', 'Pick a start date from the next 3 weeks that is one of your office days.', { options: starts.slice(0, 10) });
  const q = P.quote({ mode: body.mode, km: route.km, slots });
  const t = P.planTotal({ perRide: q.perRide, perWeek: q.perWeek, pattern: body.pattern, planLength: body.planLength });
  const weeks = body.pattern === 'hybrid' ? 1 : P.RULES.planWeeks[body.planLength];
  const endDate = T.addDays(body.startDate, 7 * weeks);
  const draft = { distance_km: route.km };
  const planned = core.planRides(draft, slots, body.startDate, endDate);
  const total = rupees(t.total);

  // Provider order is created before the DB transaction (network call). An unused order simply expires at the provider.
  const result = await pool.tx(async c => {
    await core.lockUser(c, user.id);
    const open = (await c.query(`SELECT * FROM subscriptions WHERE user_id = $1 AND status IN ('active', 'pending_payment') FOR UPDATE`, [user.id])).rows;
    let credited = 0;
    for (const s of open) {
      if (s.status === 'pending_payment') { await c.query(`UPDATE subscriptions SET status = 'expired' WHERE id = $1`, [s.id]); await c.query(`UPDATE payments SET status = 'failed', failure_reason = 'replaced' WHERE subscription_id = $1 AND status = 'created'`, [s.id]); continue; }
      if (!body.replaceCurrent) throw E.conflict('ACTIVE_PLAN_EXISTS', 'You already have a plan. Change it from your plan settings.', { subscriptionId: s.id });
      credited += (await cancelInTx(c, s, 'Plan changed')).creditedPaise;
    }
    const conflicts = await core.capacityConflicts(c, body.mode, planned);
    if (conflicts.length) throw E.rule('NO_CAPACITY', `No ${body.mode} is free for some of your rides. Try the other vehicle or another time.`, { slots: conflicts.slice(0, 10) });
    let code; for (;;) { code = ids.code('BLC', 5); if (!one(await c.query('SELECT 1 FROM subscriptions WHERE code = $1', [code]))) break; }
    const sub = one(await c.query(`INSERT INTO subscriptions (code, user_id, mode, pattern, min_days, plan_length, from_place_id, to_place_id, from_snapshot, to_snapshot, distance_km, per_ride_paise, rides_total, gross_paise, discount_paise, total_paise, start_date, end_date, auto_renew)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
      [code, user.id, body.mode, body.pattern, body.pattern === 'hybrid' ? body.minDays : null, body.planLength, route.from.id, route.to.id,
        { name: route.from.name, address: route.from.address, lat: route.from.lat, lng: route.from.lng }, { name: route.to.name, address: route.to.address, lat: route.to.lat, lng: route.to.lng },
        route.km, rupees(q.perRide), t.rides, rupees(t.gross), rupees(t.gross) - total, total, body.startDate, endDate, body.autoRenew !== false]));
    for (const s of slots) await c.query('INSERT INTO subscription_slots (subscription_id, weekday, direction, time_min, effective_from) VALUES ($1,$2,$3,$4,$5)', [sub.id, s.weekday, s.direction, s.timeMin, body.startDate]);
    const bal = await core.walletBalance(c, user.id);
    const walletPart = body.useWallet === false ? 0 : Math.min(bal, total);
    const charge = total - walletPart;
    const pay = one(await c.query(`INSERT INTO payments (receipt_no, user_id, subscription_id, purpose, description, amount_paise, wallet_paise, method_type, provider, idempotency_key, meta)
      VALUES ($1,$2,$3,'plan',$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [await core.newReceiptNo(c), user.id, sub.id, `${body.pattern === 'hybrid' ? 'Weekly' : body.planLength === 'month' ? '1 month' : '1 week'} plan · ${body.mode === 'auto' ? 'Private auto' : 'Private cab'}`, charge, walletPart, charge ? body.paymentMethod : 'wallet', charge ? payGw.provider() : 'wallet', idemKey || null, { startDate: body.startDate }]));
    if (!charge) {
      await c.query(`UPDATE payments SET status = 'paid', paid_at = now() WHERE id = $1`, [pay.id]);
      await core.fulfil(c, { ...pay, status: 'paid' });
    }
    return { sub, pay, charge, credited };
  });

  let checkout = null;
  if (result.charge) {
    try {
      const order = await payGw.createOrder({ amountPaise: result.charge, receipt: result.pay.receipt_no, notes: { subscription: result.sub.code } });
      await pool.query('UPDATE payments SET provider_order_id = $2 WHERE id = $1', [result.pay.id, order.orderId]);
      checkout = { provider: order.provider, orderId: order.orderId, keyId: order.keyId, amountPaise: result.charge, currency: 'INR' };
    } catch (e) {
      await pool.query(`UPDATE payments SET status = 'failed', failure_reason = $2 WHERE id = $1`, [result.pay.id, e.code || 'order_failed']);
      await pool.query(`UPDATE subscriptions SET status = 'expired' WHERE id = $1 AND status = 'pending_payment'`, [result.sub.id]);
      throw e;
    }
  }
  const fresh = one(await pool.query('SELECT * FROM subscriptions WHERE id = $1', [result.sub.id]));
  const out = { subscription: subOut(fresh), payment: { id: result.pay.id, receiptNo: result.pay.receipt_no, amountPaise: result.charge, walletPaise: result.pay.wallet_paise, status: result.charge ? 'created' : 'paid' }, checkout, walletCreditedFromOldPlanPaise: result.credited };
  if (idemKey) await pool.query('INSERT INTO idempotency_keys (user_id, key, route, status_code, response) VALUES ($1,$2,$3,201,$4) ON CONFLICT DO NOTHING', [user.id, idemKey, 'POST /subscriptions', out]);
  return out;
}

/* ---------- payment confirmation (checkout callback) and webhook ---------- */
async function confirmPayment(user, paymentId, body) {
  return db().tx(async c => {
    const pay = one(await c.query('SELECT * FROM payments WHERE id = $1 AND user_id = $2 FOR UPDATE', [paymentId, user.id]));
    if (!pay) throw E.notFound('Payment');
    if (pay.status === 'paid') return { status: 'paid', alreadyConfirmed: true };
    if (pay.status === 'failed') throw E.conflict('PAYMENT_FAILED', 'This payment didn\'t go through. Start again.');
    if (pay.provider === 'dev') {
      if (config.env === 'production') throw E.notConfigured('Payments');
      if (body.outcome === 'failed') { await c.query(`UPDATE payments SET status = 'failed', failure_reason = 'declined_in_dev_checkout' WHERE id = $1`, [pay.id]); return { status: 'failed' }; }
      if (body.outcome !== 'success') throw E.validation([{ field: 'outcome', issue: 'dev checkout needs outcome success or failed' }]);
      body.providerPaymentId = 'dev_pay_' + ids.token(8);
    } else if (pay.provider === 'razorpay') {
      if (!body.providerPaymentId || !body.signature) throw E.validation([{ field: 'signature', issue: 'required' }]);
      if (!payGw.verifyCheckout({ orderId: pay.provider_order_id, paymentId: body.providerPaymentId, signature: body.signature })) throw E.forbidden('Payment signature didn\'t match.', 'BAD_SIGNATURE');
    }
    await c.query(`UPDATE payments SET status = 'paid', paid_at = now(), provider_payment_id = $2 WHERE id = $1`, [pay.id, body.providerPaymentId]);
    await core.fulfil(c, pay);
    return { status: 'paid' };
  });
}

async function webhook(rawBody, signature) {
  if (!payGw.verifyWebhook(rawBody, signature)) throw E.forbidden('Bad webhook signature.', 'BAD_SIGNATURE');
  const evt = JSON.parse(rawBody);
  const ent = evt.payload && evt.payload.payment && evt.payload.payment.entity; if (!ent) return { ignored: true };
  return db().tx(async c => {
    const pay = one(await c.query('SELECT * FROM payments WHERE provider_order_id = $1 FOR UPDATE', [ent.order_id]));
    if (!pay || pay.status === 'paid') return { ok: true };
    if (evt.event === 'payment.captured') { await c.query(`UPDATE payments SET status = 'paid', paid_at = now(), provider_payment_id = $2 WHERE id = $1`, [pay.id, ent.id]); await core.fulfil(c, pay); }
    else if (evt.event === 'payment.failed') await c.query(`UPDATE payments SET status = 'failed', failure_reason = $2 WHERE id = $1`, [pay.id, (ent.error_description || 'failed').slice(0, 200)]);
    return { ok: true };
  });
}

/* ---------- current plan ---------- */
async function current(userId) {
  const pool = db();
  const s = one(await pool.query(`SELECT * FROM subscriptions WHERE user_id = $1 AND status IN ('active', 'pending_payment') ORDER BY created_at DESC LIMIT 1`, [userId]));
  if (!s) return null;
  const slots = (await pool.query(`SELECT DISTINCT ON (weekday, direction) weekday, direction, time_min AS "timeMin", effective_from AS "effectiveFrom" FROM subscription_slots WHERE subscription_id = $1 AND effective_from <= GREATEST($2::date, (SELECT start_date FROM subscriptions WHERE id = $1)) ORDER BY weekday, direction, effective_from DESC`, [s.id, T.istDate(T.nowMs())])).rows;
  const counts = one(await pool.query(`SELECT count(*) FILTER (WHERE status = ANY($2::text[]) AND origin <> 'extra')::int AS left,
      count(*) FILTER (WHERE status IN ('completed', 'no_show'))::int AS used, count(*) FILTER (WHERE status = 'skipped')::int AS skipped FROM rides WHERE subscription_id = $1`, [s.id, core.ACTIVE_RIDE]));
  const pending = s.status === 'pending_payment' ? one(await pool.query(`SELECT id, receipt_no, amount_paise, provider_order_id, provider FROM payments WHERE subscription_id = $1 AND status = 'created' ORDER BY created_at DESC LIMIT 1`, [s.id])) : null;
  return { ...subOut(s), slots, ridesLeft: counts.left, ridesUsed: counts.used, ridesSkipped: counts.skipped, pendingPayment: pending && { id: pending.id, amountPaise: pending.amount_paise, orderId: pending.provider_order_id, provider: pending.provider } };
}

async function setAutoRenew(userId, autoRenew) {
  const r = one(await db().query(`UPDATE subscriptions SET auto_renew = $2 WHERE user_id = $1 AND status = 'active' RETURNING *`, [userId, autoRenew]));
  if (!r) throw E.notFound('Active plan');
  await db().query('UPDATE user_preferences SET auto_renew = $2 WHERE user_id = $1', [userId, autoRenew]);
  return subOut(r);
}

async function cancel(userId) {
  return db().tx(async c => {
    const s = one(await c.query(`SELECT * FROM subscriptions WHERE user_id = $1 AND status = 'active' FOR UPDATE`, [userId]));
    if (!s) throw E.notFound('Active plan');
    const r = await cancelInTx(c, s, 'Plan cancelled');
    await core.notify(c, { userId, type: 'plan', critical: true, title: 'Plan cancelled', body: `₹${r.creditedPaise / 100} for ${r.ridesCancelled} unused rides is in your wallet.` });
    return r;
  });
}

/* Time changes apply from the first day whose morning cut-off hasn't passed (PRD: "from the next day").
   Days can't change mid-plan (that changes the price); pick new days by changing the plan. */
async function updateTimes(userId, slotsIn) {
  return db().tx(async c => {
    const s = one(await c.query(`SELECT * FROM subscriptions WHERE user_id = $1 AND status = 'active' FOR UPDATE`, [userId]));
    if (!s) throw E.notFound('Active plan');
    const cur = (await c.query(`SELECT DISTINCT ON (weekday, direction) weekday, direction FROM subscription_slots WHERE subscription_id = $1 ORDER BY weekday, direction, effective_from DESC`, [s.id])).rows;
    const slots = normalizeSchedule({ pattern: s.pattern, minDays: s.min_days, slots: slotsIn });
    const key = a => a.map(x => `${x.weekday}${x.direction}`).sort().join(',');
    if (key(cur) !== key(slots)) throw E.rule('DAYS_CHANGED', 'You can change times here. To change days, change your plan.');
    const now = T.nowMs(); const eff = T.addDays(T.istDate(now), T.istParts(now).h >= P.RULES.skipCutoffHour ? 2 : 1);
    for (const sl of slots) await c.query(`INSERT INTO subscription_slots (subscription_id, weekday, direction, time_min, effective_from) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (subscription_id, weekday, direction, effective_from) DO UPDATE SET time_min = EXCLUDED.time_min`, [s.id, sl.weekday, sl.direction, sl.timeMin, eff]);
    const future = (await c.query(`SELECT id, service_date::text AS d, direction, shift_min FROM rides WHERE subscription_id = $1 AND service_date >= $2 AND status = 'scheduled' FOR UPDATE`, [s.id, eff])).rows;
    const m = core.slotMap(slots); let moved = 0;
    for (const r of future) {
      const t = m[`${T.isoDow(r.d)}${r.direction}`]; if (t === undefined) continue;
      const pick = P.pickupFor(s.distance_km, r.direction, t) + (r.direction === 'pm' ? r.shift_min : 0);
      await c.query('UPDATE rides SET target_min = $2, pickup_at = $3, version = version + 1 WHERE id = $1', [r.id, t, T.atMinutes(r.d, pick)]); moved++;
    }
    return { effectiveFrom: eff, ridesUpdated: moved };
  });
}

/* Hybrid: pick next week's office days by Sunday 11:59 pm; charged Sunday night (jobs.js). */
async function pickWeek(userId, weekStart, weekdays) {
  return db().tx(async c => {
    const s = one(await c.query(`SELECT * FROM subscriptions WHERE user_id = $1 AND status = 'active' AND pattern = 'hybrid' FOR UPDATE`, [userId]));
    if (!s) throw E.notFound('Active hybrid plan');
    if (T.isoDow(weekStart) !== 1) throw E.validation([{ field: 'weekStart', issue: 'must be a Monday' }]);
    const deadline = T.dateStartMs(weekStart); // Monday 00:00 IST
    if (T.nowMs() >= deadline) throw E.rule('PICK_CLOSED', 'Picks for this week closed on Sunday night.');
    if (deadline - T.nowMs() > 8 * T.DAY) throw E.rule('PICK_TOO_EARLY', 'You can pick only next week\'s days.');
    const days = [...new Set(weekdays)].sort();
    if (days.length !== s.min_days) throw E.rule('HYBRID_DAYS', `Pick exactly ${s.min_days} days.`);
    const existing = one(await c.query('SELECT charged_payment_id FROM hybrid_week_picks WHERE subscription_id = $1 AND week_start = $2', [s.id, weekStart]));
    if (existing && existing.charged_payment_id) throw E.conflict('ALREADY_CHARGED', 'This week is already booked.');
    await c.query(`INSERT INTO hybrid_week_picks (subscription_id, week_start, weekdays) VALUES ($1,$2,$3) ON CONFLICT (subscription_id, week_start) DO UPDATE SET weekdays = EXCLUDED.weekdays`, [s.id, weekStart, days]);
    return { weekStart, weekdays: days, chargedAt: 'Sunday night' };
  });
}

module.exports = { quote, create, confirmPayment, webhook, current, setAutoRenew, cancel, updateTimes, pickWeek, subOut, normalizeSchedule, startOptions, cancelInTx };
