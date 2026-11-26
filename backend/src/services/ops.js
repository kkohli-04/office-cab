'use strict';
/* Operations desk (role ops/admin): dispatch, ride status, support replies, SOS, suspensions, holidays.
   This is how rider-facing states (driver assigned, on the way, no-show, couldn't send a car) are produced. */
const { db } = require('../db');
const { E } = require('../lib/errors');
const T = require('../lib/time');
const P = require('../lib/pricing');
const core = require('./core');
const { one } = core;
const rides = require('./rides');

const NEXT = {
  scheduled: ['assigned', 'failed', 'holiday'],
  assigned: ['on_the_way', 'failed', 'scheduled'],
  on_the_way: ['arrived', 'failed'],
  arrived: ['in_progress', 'no_show'],
  in_progress: ['completed']
};

async function listRides({ date, status }) {
  const vals = [date || T.istDate(T.nowMs())]; let cond = '';
  if (status) { vals.push(status.split(',')); cond = ' AND r.status = ANY($2::text[])'; }
  const { rows } = await db().query(`SELECT r.id, r.service_date::text AS date, r.direction, r.status, r.pickup_at, s.mode, s.code AS plan, u.name AS rider, u.phone AS rider_phone,
      s.from_snapshot->>'name' AS home, s.to_snapshot->>'name' AS work, d.name AS driver, v.plate
    FROM rides r JOIN subscriptions s ON s.id = r.subscription_id JOIN users u ON u.id = r.user_id LEFT JOIN drivers d ON d.id = r.driver_id LEFT JOIN vehicles v ON v.id = r.vehicle_id
    WHERE r.service_date = $1${cond} ORDER BY r.pickup_at`, vals);
  return rows;
}

async function assign(rideId, { driverId, vehicleId }) {
  return db().tx(async c => {
    const r = one(await c.query(`SELECT r.*, r.service_date::text AS date, s.mode FROM rides r JOIN subscriptions s ON s.id = r.subscription_id WHERE r.id = $1 FOR UPDATE OF r`, [rideId]));
    if (!r) throw E.notFound('Ride');
    if (!['scheduled', 'assigned'].includes(r.status)) throw E.rule('NOT_ASSIGNABLE', `Ride is ${r.status}.`);
    const v = one(await c.query(`SELECT * FROM vehicles WHERE id = $1 AND status IN ('active', 'spare')`, [vehicleId])); if (!v) throw E.notFound('Vehicle');
    if (v.type !== r.mode) throw E.rule('WRONG_VEHICLE', `This ride needs a ${r.mode}.`);
    const d = one(await c.query(`SELECT * FROM drivers WHERE id = $1 AND status = 'active'`, [driverId])); if (!d) throw E.notFound('Driver');
    const clash = one(await c.query(`SELECT id FROM rides WHERE id <> $1 AND (driver_id = $2 OR vehicle_id = $3) AND status = ANY($4::text[]) AND abs(extract(epoch FROM (pickup_at - $5::timestamptz))) < 3600 LIMIT 1`, [rideId, driverId, vehicleId, core.ACTIVE_RIDE, r.pickup_at]));
    if (clash) throw E.conflict('DOUBLE_BOOKED', 'That driver or vehicle has another ride within an hour.');
    await c.query(`UPDATE rides SET driver_id = $2, vehicle_id = $3, status = 'assigned', assigned_at = now(), version = version + 1 WHERE id = $1`, [rideId, driverId, vehicleId]);
    await core.notify(c, { userId: r.user_id, type: 'assigned', critical: true, title: 'Driver for your ride', body: `${d.name} · ${v.color} ${v.model} · ${v.plate}. Pickup ${T.fmtMin(Math.round((Date.parse(r.pickup_at) - T.dateStartMs(r.date)) / 60000))} ${T.fmtDay(r.date)}. Start PIN ${r.start_pin}.` });
    return { status: 'assigned' };
  });
}

async function setStatus(rideId, status, { pin } = {}) {
  return db().tx(async c => {
    const r = one(await c.query(`SELECT r.*, r.service_date::text AS date FROM rides r WHERE r.id = $1 FOR UPDATE`, [rideId]));
    if (!r) throw E.notFound('Ride');
    if (!(NEXT[r.status] || []).includes(status)) throw E.rule('BAD_TRANSITION', `A ${r.status} ride can't become ${status}.`);
    if (status === 'in_progress' && pin !== r.start_pin) throw E.rule('WRONG_PIN', 'Start PIN doesn\'t match.');
    if (status === 'completed' && pin !== r.end_pin) throw E.rule('WRONG_PIN', 'End PIN doesn\'t match.');
    if (status === 'no_show' && T.nowMs() < Date.parse(r.arrived_at || r.pickup_at) + P.RULES.freeWaitMin * T.MIN) throw E.rule('WAIT_NOT_OVER', `The driver waits ${P.RULES.freeWaitMin} minutes first.`);
    const stamp = { arrived: 'arrived_at', in_progress: 'started_at', completed: 'completed_at' }[status];
    await c.query(`UPDATE rides SET status = $2${stamp ? `, ${stamp} = now()` : ''}${status === 'scheduled' ? ', driver_id = NULL, vehicle_id = NULL' : ''}, version = version + 1 WHERE id = $1`, [rideId, status]);
    const label = r.direction === 'am' ? 'morning' : 'evening';
    if (status === 'failed') {
      // PRD: couldn't send a car → that ride back in cash (doesn't count toward the 2 monthly cash refunds)
      const paid = one(await c.query(`SELECT id FROM payments WHERE status = 'paid' AND provider <> 'wallet' AND amount_paise > 0 AND ((ride_id = $1) OR (subscription_id = $2 AND purpose IN ('plan', 'renewal', 'hybrid_week'))) ORDER BY paid_at DESC LIMIT 1`, [r.id, r.subscription_id]));
      if (paid) await c.query(`INSERT INTO refunds (user_id, ride_id, payment_id, reason, amount_paise, counts_to_limit) VALUES ($1,$2,$3,'no_car',$4,false) ON CONFLICT (ride_id) DO NOTHING`, [r.user_id, r.id, paid.id, r.price_paise]);
      else { await core.lockUser(c, r.user_id); await core.walletPost(c, r.user_id, r.price_paise, 'adjustment', `We couldn't send a car ${T.fmtDay(r.date)}`, { rideId: r.id }); }
      await core.notify(c, { userId: r.user_id, type: 'ride_failed', critical: true, title: 'We couldn\'t send a car', body: `Your ${label} ride on ${T.fmtDay(r.date)}: ₹${r.price_paise / 100} is coming back to you. We're sorry.` });
    }
    const msg = { on_the_way: ['Driver on the way', `Start PIN ${r.start_pin}.`], arrived: ['Your ride is here', `The driver waits ${P.RULES.freeWaitMin} min free. Start PIN ${r.start_pin}.`], no_show: ['Marked as no-show', `The driver waited ${P.RULES.freeWaitMin} min. This ride is used.`] }[status];
    if (msg) await core.notify(c, { userId: r.user_id, type: status, critical: true, title: msg[0], body: msg[1] });
    return { status };
  });
}

async function driverMessage(rideId, body) {
  const r = one(await db().query('SELECT user_id, status FROM rides WHERE id = $1', [rideId])); if (!r) throw E.notFound('Ride');
  const m = one(await db().query(`INSERT INTO messages (user_id, channel, ride_id, sender, body) VALUES ($1, 'driver', $2, 'driver', $3) RETURNING id`, [r.user_id, rideId, body]));
  return { id: m.id };
}

async function listTickets({ status }) {
  const { rows } = await db().query(`SELECT t.*, u.phone, u.name FROM support_tickets t JOIN users u ON u.id = t.user_id WHERE ($1::text IS NULL OR t.status = $1) ORDER BY t.created_at LIMIT 200`, [status || null]);
  return rows.map(t => ({ id: t.id, ticketNo: t.ticket_no, type: t.type, description: t.description, status: t.status, rider: { name: t.name, phone: t.phone }, createdAt: t.created_at }));
}
async function replyTicket(agent, ticketId, { body, status }) {
  return db().tx(async c => {
    const t = one(await c.query('SELECT * FROM support_tickets WHERE id = $1 FOR UPDATE', [ticketId])); if (!t) throw E.notFound('Request');
    if (body) await c.query(`INSERT INTO messages (user_id, channel, sender, sender_user_id, body) VALUES ($1, 'support', 'agent', $2, $3)`, [t.user_id, agent.id, body]);
    if (status) await c.query(`UPDATE support_tickets SET status = $2, resolved_at = CASE WHEN $2 = 'resolved' THEN now() END WHERE id = $1`, [ticketId, status]);
    if (body) await core.notify(c, { userId: t.user_id, type: 'support', critical: false, title: `Reply on ${t.ticket_no}`, body: body.slice(0, 200) });
    return { ok: true };
  });
}
async function supportReply(agent, userId, body) {
  const u = one(await db().query('SELECT 1 FROM users WHERE id = $1', [userId])); if (!u) throw E.notFound('User');
  await db().query(`INSERT INTO messages (user_id, channel, sender, sender_user_id, body) VALUES ($1, 'support', 'agent', $2, $3)`, [userId, agent.id, body]);
  return { ok: true };
}

async function listSos({ status }) { return (await db().query(`SELECT e.*, u.phone, u.name FROM sos_events e JOIN users u ON u.id = e.user_id WHERE ($1::text IS NULL OR e.status = $1) ORDER BY e.created_at DESC LIMIT 100`, [status || null])).rows; }
async function resolveSos(agent, id) { const r = await db().query(`UPDATE sos_events SET status = 'resolved', resolved_at = now(), resolved_by = $2 WHERE id = $1 AND status = 'open'`, [id, agent.id]); if (!r.rowCount) throw E.notFound('Open SOS'); return { ok: true }; }

async function setSuspended(agent, userId, suspended, reason) {
  if (agent.id === userId) throw E.rule('SELF', 'You can\'t suspend yourself.');
  return db().tx(async c => {
    const u = one(await c.query(`SELECT status, role FROM users WHERE id = $1 FOR UPDATE`, [userId])); if (!u || u.status === 'deleted') throw E.notFound('User');
    if (u.role === 'admin' && agent.role !== 'admin') throw E.forbidden();
    await c.query(`UPDATE users SET status = $2, suspended_reason = $3 WHERE id = $1`, [userId, suspended ? 'suspended' : 'active', suspended ? reason : null]);
    if (suspended) await c.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
    return { status: suspended ? 'suspended' : 'active' };
  });
}

/* Declaring a holiday skips that day's unrun rides and credits each to the wallet (PRD: auto-skip, credited). */
async function addHoliday({ date, name, city = 'Bengaluru' }) {
  return db().tx(async c => {
    await c.query('INSERT INTO holidays (holiday_date, city, name) VALUES ($1,$2,$3) ON CONFLICT (holiday_date, city) DO UPDATE SET name = EXCLUDED.name', [date, city, name]);
    const hit = (await c.query(`UPDATE rides SET status = 'holiday', driver_id = NULL, vehicle_id = NULL, version = version + 1 WHERE service_date = $1 AND status IN ('scheduled', 'assigned') RETURNING id, user_id, price_paise, subscription_id, direction`, [date])).rows;
    for (const r of hit) {
      await core.lockUser(c, r.user_id);
      await core.walletPost(c, r.user_id, r.price_paise, 'holiday_credit', `Holiday ${T.fmtDay(date)} · ${r.direction === 'am' ? 'morning' : 'evening'}`, { rideId: r.id, subscriptionId: r.subscription_id });
      await core.notify(c, { userId: r.user_id, type: 'holiday', critical: true, title: `${name}: no ride`, body: `${T.fmtDay(date)} is a holiday. ₹${r.price_paise / 100} is in your wallet.` });
    }
    return { ridesCredited: hit.length };
  });
}
async function fleet() {
  return { drivers: (await db().query('SELECT id, name, phone, rating, status FROM drivers ORDER BY name')).rows, vehicles: (await db().query('SELECT id, type, model, color, plate, status FROM vehicles ORDER BY type, plate')).rows };
}

module.exports = { listRides, assign, setStatus, driverMessage, listTickets, replyTicket, supportReply, listSos, resolveSos, setSuspended, addHoliday, fleet };
