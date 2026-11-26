'use strict';
/* Wallet, payments & receipts, support tickets, chat threads. */
const { db } = require('../db');
const { E } = require('../lib/errors');
const T = require('../lib/time');
const P = require('../lib/pricing');
const ids = require('../lib/ids');
const core = require('./core');
const { one } = core;

/* ---------- wallet ---------- */
async function wallet(userId, { before, limit = 30 }) {
  const vals = [userId, limit + 1]; let cond = '';
  if (before) { vals.push(before); cond = ' AND id < $3'; }
  const { rows } = await db().query(`SELECT id, amount_paise, balance_after_paise, kind, description, created_at FROM wallet_transactions WHERE user_id = $1${cond} ORDER BY id DESC LIMIT $2`, vals);
  const used = one(await db().query(`SELECT count(*)::int AS n FROM refunds WHERE user_id = $1 AND counts_to_limit AND created_at >= $2`, [userId, T.monthStartIso(T.nowMs())])).n;
  const more = rows.length > limit; const items = rows.slice(0, limit);
  return { balancePaise: await core.walletBalance(db(), userId), cashRefundsLeftThisMonth: Math.max(0, P.RULES.cashRefundsPerMonth - used),
    transactions: items.map(r => ({ id: r.id, amountPaise: r.amount_paise, balanceAfterPaise: r.balance_after_paise, kind: r.kind, description: r.description, at: r.created_at })),
    nextCursor: more ? items[items.length - 1].id : null };
}

/* ---------- payments ---------- */
const payOut = p => ({ id: p.id, receiptNo: p.receipt_no, purpose: p.purpose, description: p.description, amountPaise: p.amount_paise, walletPaise: p.wallet_paise, method: p.method_type, status: p.status, createdAt: p.created_at, paidAt: p.paid_at, planCode: p.plan_code || null });
async function payments(userId, { before, limit = 20, status = 'paid' }) {
  const vals = [userId, status, limit + 1]; let cond = '';
  if (before) { vals.push(before); cond = ' AND p.created_at < $4'; }
  const { rows } = await db().query(`SELECT p.*, s.code AS plan_code FROM payments p LEFT JOIN subscriptions s ON s.id = p.subscription_id WHERE p.user_id = $1 AND p.status = $2${cond} ORDER BY p.created_at DESC LIMIT $3`, vals);
  const more = rows.length > limit; const items = rows.slice(0, limit).map(payOut);
  return { items, nextCursor: more ? items[items.length - 1].createdAt : null };
}
async function payment(userId, id) {
  const p = one(await db().query('SELECT p.*, s.code AS plan_code, s.rides_total FROM payments p LEFT JOIN subscriptions s ON s.id = p.subscription_id WHERE p.id = $1 AND p.user_id = $2', [id, userId]));
  if (!p) throw E.notFound('Payment');
  return { ...payOut(p), ridesInPlan: p.rides_total || null };
}
async function receiptText(user, id) {
  const p = await payment(user.id, id);
  if (p.status !== 'paid') throw E.rule('NOT_PAID', 'A receipt is available once the payment goes through.');
  const rs = n => `Rs ${(n / 100).toFixed(2)}`;
  return [`BLOOP COMMUTE - RECEIPT`, `Receipt no: ${p.receiptNo}`, `Date: ${new Date(p.paidAt).toISOString().slice(0, 10)}`, `For: ${p.description}`, p.planCode ? `Plan: ${p.planCode}` : null,
    `From wallet: ${rs(p.walletPaise)}`, `Charged: ${rs(p.amountPaise)} (${p.method || 'wallet'})`, `Name: ${user.name || '-'}`, `Phone: +91 ${user.phone}`, '', 'Tax details will appear once GST registration is confirmed.'].filter(x => x !== null).join('\n') + '\n';
}

/* ---------- support ---------- */
const TYPES = ['Driver was late', 'Driver didn\'t come', 'Driver behaviour', 'Car condition', 'Charged wrongly', 'Lost an item', 'App problem', 'Something else'];
const tOut = t => ({ id: t.id, ticketNo: t.ticket_no, type: t.type, description: t.description, status: t.status, rideId: t.ride_id, createdAt: t.created_at, updatedAt: t.updated_at });
async function createTicket(userId, { rideId, type, description }) {
  return db().tx(async c => {
    if (rideId && !one(await c.query('SELECT 1 FROM rides WHERE id = $1 AND user_id = $2', [rideId, userId]))) throw E.notFound('Ride');
    const recent = one(await c.query(`SELECT count(*)::int AS n FROM support_tickets WHERE user_id = $1 AND created_at > now() - interval '1 hour'`, [userId])).n;
    if (recent >= 5) throw E.rateLimited(600);
    let no; for (;;) { no = ids.code('SUP', 4); if (!one(await c.query('SELECT 1 FROM support_tickets WHERE ticket_no = $1', [no]))) break; }
    const t = one(await c.query('INSERT INTO support_tickets (ticket_no, user_id, ride_id, type, description) VALUES ($1,$2,$3,$4,$5) RETURNING *', [no, userId, rideId || null, type, description]));
    await c.query(`INSERT INTO messages (user_id, channel, sender, body) VALUES ($1, 'support', 'system', $2)`, [userId, `We got your report ${no} (${type}). Someone from the team will reply here.`]);
    return tOut(t);
  });
}
async function tickets(userId) { return (await db().query('SELECT * FROM support_tickets WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100', [userId])).rows.map(tOut); }
async function ticket(userId, id) { const t = one(await db().query('SELECT * FROM support_tickets WHERE id = $1 AND user_id = $2', [id, userId])); if (!t) throw E.notFound('Request'); return tOut(t); }
function supportHours() { const h = T.istParts(T.nowMs()).h; return { callOpen: h >= 5 && h < 23, hours: '5 am to 11 pm IST', chatOpen: true }; }

/* Callback from the support line through the masked-call provider. Needs SUPPORT_PHONE and the call provider configured. */
async function callSupport(user) {
  const h = supportHours(); if (!h.callOpen) throw E.rule('LINE_CLOSED', `The call line runs ${h.hours}. Chat is open now.`);
  const to = require('../config').config.supportPhone; if (!to) throw E.notConfigured('Support phone line (SUPPORT_PHONE)');
  return require('../integrations').calls.connect({ fromPhone: user.phone, toPhone: to });
}

/* ---------- messages ---------- */
const mOut = m => ({ id: m.id, channel: m.channel, rideId: m.ride_id, sender: m.sender, body: m.body, clientMsgId: m.client_msg_id, at: m.created_at });
async function messages(userId, { channel, rideId, after, limit = 50 }) {
  const vals = [userId, channel, limit]; let cond = '';
  if (channel === 'driver') { if (!rideId) throw E.validation([{ field: 'rideId', issue: 'required for driver chat' }]); vals.push(rideId); cond += ` AND ride_id = $${vals.length}`; }
  if (after) { vals.push(after); cond += ` AND id > $${vals.length}`; }
  const { rows } = await db().query(`SELECT * FROM (SELECT * FROM messages WHERE user_id = $1 AND channel = $2${cond} ORDER BY id DESC LIMIT $3) x ORDER BY id`, vals);
  return rows.map(mOut);
}
async function sendMessage(userId, { channel, rideId, body, clientMsgId }) {
  if (channel === 'driver') {
    const r = one(await db().query('SELECT status FROM rides WHERE id = $1 AND user_id = $2', [rideId, userId]));
    if (!r) throw E.notFound('Ride');
    if (!['assigned', 'on_the_way', 'arrived', 'in_progress'].includes(r.status)) throw E.rule('NO_DRIVER', 'You can message the driver once one is assigned.');
  }
  if (clientMsgId) { const dup = one(await db().query('SELECT * FROM messages WHERE user_id = $1 AND client_msg_id = $2', [userId, clientMsgId])); if (dup) return mOut(dup); }
  const m = one(await db().query(`INSERT INTO messages (user_id, channel, ride_id, sender, sender_user_id, body, client_msg_id) VALUES ($1,$2,$3,'rider',$1,$4,$5)
    ON CONFLICT (user_id, client_msg_id) WHERE client_msg_id IS NOT NULL DO UPDATE SET client_msg_id = EXCLUDED.client_msg_id RETURNING *`, [userId, channel, channel === 'driver' ? rideId : null, body, clientMsgId || null]));
  return mOut(m);
}

module.exports = { callSupport, wallet, payments, payment, receiptText, createTicket, tickets, ticket, supportHours, messages, sendMessage, TYPES };
