'use strict';
/* A rider's rides: list, skip/undo, move the evening pickup, extra days, sharing, SOS, calls. */
const { db } = require('../db');
const { E } = require('../lib/errors');
const T = require('../lib/time');
const P = require('../lib/pricing');
const ids = require('../lib/ids');
const { payments: payGw, calls } = require('../integrations');
const core = require('./core');
const { one } = core;

const SELECT = `SELECT r.*, r.service_date::text AS date, s.mode, s.code AS plan_code, s.distance_km, s.from_snapshot, s.to_snapshot,
  d.name AS driver_name, d.rating AS driver_rating, v.model AS vehicle_model, v.color AS vehicle_color, v.plate AS vehicle_plate
  FROM rides r JOIN subscriptions s ON s.id = r.subscription_id LEFT JOIN drivers d ON d.id = r.driver_id LEFT JOIN vehicles v ON v.id = r.vehicle_id`;

function skipCutoffMs(r) {
  return r.direction === 'am' ? T.dateStartMs(r.date) - T.DAY + P.RULES.skipCutoffHour * T.HR : Date.parse(r.pickup_at) - P.RULES.eveSkipHours * T.HR;
}
function out(r) {
  const now = T.nowMs(); const pick = Date.parse(r.pickup_at);
  const live = ['scheduled', 'assigned'].includes(r.status);
  const drop = r.direction === 'am' ? r.target_min : (Math.round((pick - T.dateStartMs(r.date)) / 60000) + P.driveMin(r.distance_km, r.target_min));
  return {
    id: r.id, date: r.date, direction: r.direction, origin: r.origin, status: r.status, planCode: r.plan_code, mode: r.mode,
    targetMin: r.target_min, pickupAt: r.pickup_at, dropMin: drop, shiftMin: r.shift_min, pricePaise: r.price_paise, skipRefund: r.skip_refund,
    from: r.direction === 'am' ? r.from_snapshot : r.to_snapshot, to: r.direction === 'am' ? r.to_snapshot : r.from_snapshot,
    // PINs are shown only once a driver is on it, so they can't be shared early.
    startPin: ['assigned', 'on_the_way', 'arrived'].includes(r.status) ? r.start_pin : null,
    endPin: r.status === 'in_progress' ? r.end_pin : null,
    driver: r.driver_name ? { name: r.driver_name, rating: r.driver_rating, vehicle: `${r.vehicle_color} ${r.vehicle_model}`, plate: r.vehicle_plate } : null,
    canSkip: live && now < skipCutoffMs(r), skipCutoffAt: new Date(skipCutoffMs(r)).toISOString(),
    canShift: r.direction === 'pm' && live && now < pick - P.RULES.shiftCutoffHours * T.HR
  };
}

async function list(userId, { from, to, status, limit }) {
  const today = T.istDate(T.nowMs());
  const f = from || T.addDays(today, -7), t = to || T.addDays(today, 35);
  if (t < f) throw E.validation([{ field: 'to', issue: 'must be on or after from' }]);
  if ((T.dateStartMs(t) - T.dateStartMs(f)) / T.DAY > 120) throw E.validation([{ field: 'to', issue: 'range can be at most 120 days' }]);
  const vals = [userId, f, t]; let extra = '';
  if (status) { vals.push(status.split(',')); extra = ` AND r.status = ANY($${vals.length}::text[])`; }
  vals.push(limit || 200);
  const { rows } = await db().query(`${SELECT} WHERE r.user_id = $1 AND r.service_date BETWEEN $2 AND $3${extra} ORDER BY r.service_date, r.direction LIMIT $${vals.length}`, vals);
  return rows.map(out);
}
async function history(userId, { before, limit = 20 }) {
  const vals = [userId, limit + 1]; let cond = '';
  if (before) { vals.push(before); cond = ` AND r.pickup_at < $3`; }
  const { rows } = await db().query(`${SELECT} WHERE r.user_id = $1 AND r.status IN ('completed', 'no_show', 'failed')${cond} ORDER BY r.pickup_at DESC LIMIT $2`, vals);
  const more = rows.length > limit; const items = rows.slice(0, limit).map(out);
  return { items, nextCursor: more ? items[items.length - 1].pickupAt : null };
}
async function get(userId, rideId) {
  const r = one(await db().query(`${SELECT} WHERE r.id = $1 AND r.user_id = $2`, [rideId, userId]));
  if (!r) throw E.notFound('Ride');
  return out(r);
}
async function lockRide(c, userId, rideId) {
  const r = one(await c.query(`SELECT r.*, r.service_date::text AS date, s.distance_km, s.mode, s.status AS sub_status FROM rides r JOIN subscriptions s ON s.id = r.subscription_id WHERE r.id = $1 AND r.user_id = $2 FOR UPDATE OF r`, [rideId, userId]));
  if (!r) throw E.notFound('Ride');
  return r;
}

/* PRD: 2 cash refunds per calendar month, then wallet credit. A ride paid wholly from wallet goes back to wallet. */
async function skip(userId, rideId) {
  return db().tx(async c => {
    await core.lockUser(c, userId);
    const r = await lockRide(c, userId, rideId);
    if (r.status === 'skipped') return { status: 'skipped', refund: r.skip_refund, alreadySkipped: true };
    if (!['scheduled', 'assigned'].includes(r.status)) throw E.rule('NOT_SKIPPABLE', 'This ride can\'t be skipped now.');
    if (T.nowMs() >= skipCutoffMs(r)) throw E.rule('CUTOFF_PASSED', r.direction === 'am' ? 'Morning rides can be skipped until 8 pm the day before.' : 'Evening rides can be skipped until 3 hours before pickup.');
    const paid = one(await c.query(`SELECT id, provider_payment_id, amount_paise FROM payments WHERE status = 'paid' AND provider <> 'wallet' AND amount_paise > 0 AND
      ((ride_id = $1) OR (subscription_id = $2 AND purpose IN ('plan', 'renewal', 'hybrid_week'))) ORDER BY (ride_id = $1) DESC NULLS LAST, paid_at DESC LIMIT 1`, [r.id, r.subscription_id]));
    const used = one(await c.query(`SELECT count(*)::int AS n FROM refunds WHERE user_id = $1 AND counts_to_limit AND created_at >= $2`, [userId, T.monthStartIso(T.nowMs())])).n;
    const kind = paid && used < P.RULES.cashRefundsPerMonth ? 'cash' : 'wallet';
    if (kind === 'cash') await c.query(`INSERT INTO refunds (user_id, ride_id, payment_id, reason, amount_paise) VALUES ($1,$2,$3,'skip',$4) ON CONFLICT (ride_id) DO UPDATE SET status = 'pending', created_at = now()`, [userId, r.id, paid.id, r.price_paise]);
    else await core.walletPost(c, userId, r.price_paise, 'skip_credit', `Skipped ${T.fmtDay(r.date)} ${r.direction === 'am' ? 'morning' : 'evening'}`, { rideId: r.id, subscriptionId: r.subscription_id });
    await c.query(`UPDATE rides SET status = 'skipped', skip_refund = $2, driver_id = NULL, vehicle_id = NULL, version = version + 1 WHERE id = $1`, [r.id, kind]);
    return { status: 'skipped', refund: kind, amountPaise: r.price_paise, cashRefundsLeftThisMonth: Math.max(0, P.RULES.cashRefundsPerMonth - used - (kind === 'cash' ? 1 : 0)) };
  });
}

async function unskip(userId, rideId) {
  return db().tx(async c => {
    await core.lockUser(c, userId);
    const r = await lockRide(c, userId, rideId);
    if (r.status !== 'skipped') throw E.rule('NOT_SKIPPED', 'This ride isn\'t skipped.');
    if (T.nowMs() >= skipCutoffMs(r)) throw E.rule('CUTOFF_PASSED', 'It\'s too late to bring this ride back.');
    if (r.skip_refund === 'cash') {
      const del = await c.query(`DELETE FROM refunds WHERE ride_id = $1 AND status = 'pending'`, [r.id]);
      if (!del.rowCount) throw E.conflict('REFUND_SENT', 'The refund for this ride has already been sent, so it can\'t be undone. Add it as an extra day instead.');
    } else {
      await core.walletPost(c, userId, -r.price_paise, 'unskip_debit', `Ride restored ${T.fmtDay(r.date)}`, { rideId: r.id, subscriptionId: r.subscription_id }); // ledger is append-only: this debit balances the skip credit
    }
    await c.query(`UPDATE rides SET status = 'scheduled', skip_refund = NULL, version = version + 1 WHERE id = $1`, [r.id]);
    return { status: 'scheduled' };
  });
}

/* Evening only: later up to 60 min (until 2 h before), or earlier up to 120 min (30 min notice). Same price. */
async function shift(userId, rideId, minutes) {
  return db().tx(async c => {
    const r = await lockRide(c, userId, rideId);
    if (r.direction !== 'pm') throw E.rule('MORNING_FIXED', 'Only evening pickups can move. Change your morning time from your plan.');
    if (!['scheduled', 'assigned'].includes(r.status)) throw E.rule('NOT_SHIFTABLE', 'This ride can\'t be moved now.');
    const base = T.dateStartMs(r.date) + r.target_min * T.MIN; const newPick = base + minutes * T.MIN; const now = T.nowMs();
    if (minutes > 0 && now >= Date.parse(r.pickup_at) - P.RULES.shiftCutoffHours * T.HR) throw E.rule('CUTOFF_PASSED', 'Pickups can move later until 2 hours before.');
    if (minutes < 0 && now >= newPick - P.RULES.earlyNoticeMin * T.MIN) throw E.rule('CUTOFF_PASSED', 'Leaving earlier needs 30 minutes\' notice.');
    const full = await core.capacityConflicts(c, r.mode, [{ date: r.date, direction: 'pm', pickupAt: new Date(newPick).toISOString() }], { excludeSubscriptionId: r.subscription_id });
    if (full.length) throw E.rule('NO_CAPACITY', 'No car is free at that time. Your pickup stays as it was.');
    await c.query(`UPDATE rides SET shift_min = $2, pickup_at = $3, version = version + 1 WHERE id = $1`, [r.id, minutes, new Date(newPick).toISOString()]);
    if (r.status === 'assigned') await core.notify(c, { userId, type: 'ride_change', critical: true, title: 'Evening pickup moved', body: `${T.fmtDay(r.date)}: pickup ${T.fmtMin(r.target_min + minutes)}.` });
    return { pickupAt: new Date(newPick).toISOString(), shiftMin: minutes };
  });
}

/* Extra day at plan price, if a car is free and 12 h notice is given. Wallet is used first. */
async function addExtra(user, { date, direction, paymentMethod }, idemKey) {
  const pool = db();
  if (idemKey) { const hit = one(await pool.query('SELECT response FROM idempotency_keys WHERE user_id = $1 AND key = $2', [user.id, idemKey])); if (hit) return hit.response; }
  const res = await pool.tx(async c => {
    await core.lockUser(c, user.id);
    const s = one(await c.query(`SELECT * FROM subscriptions WHERE user_id = $1 AND status = 'active' FOR UPDATE`, [user.id]));
    if (!s) throw E.notFound('Active plan');
    if (date < s.start_date || date >= s.end_date) throw E.rule('OUTSIDE_PLAN', 'Pick a day inside your current plan.');
    if (T.isoDow(date) > 6) throw E.rule('SUNDAY', 'We don\'t run on Sundays.');
    if (one(await c.query('SELECT 1 FROM holidays WHERE holiday_date = $1', [date]))) throw E.rule('HOLIDAY', 'That day is a holiday.');
    const ex = one(await c.query('SELECT status FROM rides WHERE subscription_id = $1 AND service_date = $2 AND direction = $3', [s.id, date, direction]));
    if (ex && ex.status === 'skipped') throw E.conflict('RIDE_SKIPPED', 'You skipped this ride. Bring it back instead.');
    if (ex) throw E.conflict('RIDE_EXISTS', 'You already have this ride.');
    const slots = (await c.query(`SELECT DISTINCT ON (weekday, direction) weekday, direction, time_min FROM subscription_slots WHERE subscription_id = $1 ORDER BY weekday, direction, effective_from DESC`, [s.id])).rows;
    const same = slots.filter(x => x.direction === direction);
    if (!same.length) throw E.rule('NO_USUAL_TIME', `Your plan has no ${direction === 'am' ? 'morning' : 'evening'} rides to copy the time from.`);
    const cnt = {}; same.forEach(x => { cnt[x.time_min] = (cnt[x.time_min] || 0) + 1; });
    const target = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
    const pickupAt = T.atMinutes(date, P.pickupFor(s.distance_km, direction, target));
    if (Date.parse(pickupAt) - T.nowMs() < P.RULES.extraNoticeHours * T.HR) throw E.rule('NOTICE_TOO_SHORT', 'Extra days need 12 hours\' notice.');
    const full = await core.capacityConflicts(c, s.mode, [{ date, direction, pickupAt }]);
    if (full.length) throw E.rule('NO_CAPACITY', 'No car is free that day. Nothing was charged.');
    const bal = await core.walletBalance(c, user.id); const fromWallet = Math.min(bal, s.per_ride_paise); const charge = s.per_ride_paise - fromWallet;
    const pay = one(await c.query(`INSERT INTO payments (receipt_no, user_id, subscription_id, purpose, description, amount_paise, wallet_paise, method_type, provider, idempotency_key, meta)
      VALUES ($1,$2,$3,'extra_ride',$4,$5,$6,$7,$8,$9,$10) RETURNING *`, [await core.newReceiptNo(c), user.id, s.id, `Extra day · ${T.fmtDay(date)}`, charge, fromWallet, charge ? (paymentMethod || 'upi') : 'wallet', charge ? payGw.provider() : 'wallet', idemKey || null, { date, direction, target, pickupAt }]));
    if (!charge) { await c.query(`UPDATE payments SET status = 'paid', paid_at = now() WHERE id = $1`, [pay.id]); await core.fulfil(c, pay); }
    return { pay, charge };
  });
  let checkout = null;
  if (res.charge) {
    const order = await payGw.createOrder({ amountPaise: res.charge, receipt: res.pay.receipt_no, notes: { kind: 'extra_ride' } });
    await pool.query('UPDATE payments SET provider_order_id = $2 WHERE id = $1', [res.pay.id, order.orderId]);
    checkout = { provider: order.provider, orderId: order.orderId, keyId: order.keyId, amountPaise: res.charge, currency: 'INR' };
  }
  const out = { payment: { id: res.pay.id, receiptNo: res.pay.receipt_no, amountPaise: res.charge, walletPaise: res.pay.wallet_paise, status: res.charge ? 'created' : 'paid' }, checkout };
  if (idemKey) await pool.query('INSERT INTO idempotency_keys (user_id, key, route, status_code, response) VALUES ($1,$2,$3,201,$4) ON CONFLICT DO NOTHING', [user.id, idemKey, 'POST /rides/extra', out]);
  return out;
}

async function share(userId, rideId) {
  const r = one(await db().query(`SELECT id, pickup_at, status FROM rides WHERE id = $1 AND user_id = $2`, [rideId, userId]));
  if (!r) throw E.notFound('Ride');
  if (!core.ACTIVE_RIDE.includes(r.status)) throw E.rule('NOT_ACTIVE', 'You can share a ride that hasn\'t finished.');
  const tok = ids.token(16);
  const s = one(await db().query(`INSERT INTO trip_shares (ride_id, user_id, token, expires_at) VALUES ($1,$2,$3, GREATEST($4::timestamptz, now()) + interval '4 hours') RETURNING token, expires_at`, [r.id, userId, tok, r.pickup_at]));
  return { token: s.token, url: `${require('../config').config.publicBaseUrl}/t/${s.token}`, expiresAt: s.expires_at };
}
async function sharedTrip(token) {
  const r = one(await db().query(`SELECT r.status, r.direction, r.pickup_at, d.name AS driver, v.plate, v.model, v.color FROM trip_shares t
    JOIN rides r ON r.id = t.ride_id LEFT JOIN drivers d ON d.id = r.driver_id LEFT JOIN vehicles v ON v.id = r.vehicle_id
    WHERE t.token = $1 AND t.revoked_at IS NULL AND t.expires_at > now()`, [token]));
  if (!r) throw E.notFound('Trip link');
  return { status: r.status, direction: r.direction, pickupAt: r.pickup_at, driver: r.driver ? { firstName: r.driver.split(' ')[0], plate: r.plate, vehicle: `${r.color} ${r.model}` } : null };
}

async function sos(user, { rideId, lat, lng }) {
  return db().tx(async c => {
    if (rideId) { const r = one(await c.query('SELECT 1 FROM rides WHERE id = $1 AND user_id = $2', [rideId, user.id])); if (!r) throw E.notFound('Ride'); }
    const contact = one(await c.query('SELECT name, phone FROM emergency_contacts WHERE user_id = $1', [user.id]));
    const ev = one(await c.query(`INSERT INTO sos_events (user_id, ride_id, lat, lng, contact_notified) VALUES ($1,$2,$3,$4,$5) RETURNING id, created_at`, [user.id, rideId || null, lat ?? null, lng ?? null, !!contact]));
    const where = lat != null ? ` Location: https://maps.google.com/?q=${lat},${lng}` : '';
    if (contact) await core.notify(c, { phone: contact.phone, type: 'sos', critical: true, title: 'SOS from Bloop', body: `${user.name || 'A Bloop rider'} pressed SOS during a ride. We're calling them now.${where}` });
    const ops = (await c.query(`SELECT phone FROM users WHERE role IN ('ops', 'admin') AND status = 'active'`)).rows;
    for (const o of ops) await core.notify(c, { phone: o.phone, type: 'sos', critical: true, title: 'SOS', body: `Rider ${user.phone} pressed SOS.${where} Event ${ev.id}` });
    return { id: ev.id, contactNotified: !!contact, createdAt: ev.created_at };
  });
}

async function callDriver(user, rideId) {
  const r = one(await db().query(`SELECT r.status, d.phone FROM rides r LEFT JOIN drivers d ON d.id = r.driver_id WHERE r.id = $1 AND r.user_id = $2`, [rideId, user.id]));
  if (!r) throw E.notFound('Ride');
  if (!r.phone || !['assigned', 'on_the_way', 'arrived', 'in_progress'].includes(r.status)) throw E.rule('NO_DRIVER', 'A driver isn\'t assigned to this ride yet.');
  return calls.connect({ fromPhone: user.phone, toPhone: r.phone });
}

module.exports = { list, history, get, skip, unskip, shift, addExtra, share, sharedTrip, sos, callDriver, out, skipCutoffMs };
