'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { api, rider, activePlan, db, SLOTS } = h;
const jobs = require('../src/jobs');

before(h.setup); after(h.teardown);

test('unpaid plans expire after 30 minutes and free the rider to buy again', async () => {
  const u = await rider();
  const q = await api('POST', '/quotes', { token: u.token, body: { pattern: 'daily', slots: SLOTS } });
  const c = await api('POST', '/subscriptions', { token: u.token, body: { pattern: 'daily', slots: SLOTS, mode: 'cab', planLength: 'week', startDate: q.body.data.startOptions[0] } });
  await db().query(`UPDATE subscriptions SET created_at = now() - interval '31 minutes' WHERE id = $1`, [c.body.data.subscription.id]);
  await jobs.expirePending();
  const s = (await db().query('SELECT status FROM subscriptions WHERE id = $1', [c.body.data.subscription.id])).rows[0];
  assert.equal(s.status, 'expired');
  const p = (await db().query('SELECT status FROM payments WHERE id = $1', [c.body.data.payment.id])).rows[0];
  assert.equal(p.status, 'failed');
});

test('notification dispatch sends each queued message once, even with two workers', async () => {
  const u = await rider();
  await activePlan(u);
  await db().query(`INSERT INTO notifications (user_id, type, channel, title, body) SELECT $1, 'test', 'sms', 'T', 'B' FROM generate_series(1, 20)`, [u.userId]);
  const [a, b] = await Promise.all([jobs.dispatchNotifications(50), jobs.dispatchNotifications(50)]);
  const rows = (await db().query(`SELECT status, attempts FROM notifications WHERE user_id = $1 AND type = 'test'`, [u.userId])).rows;
  assert.ok(rows.every(r => r.status === 'sent' && r.attempts === 1));
  assert.ok(a + b >= 20);
});

test('refund job processes pending cash refunds after the undo grace period', async () => {
  const u = await rider();
  const { rides } = await activePlan(u);
  const r = rides.find(x => x.canSkip);
  await api('POST', `/rides/${r.id}/skip`, { token: u.token });
  await jobs.processRefunds();
  assert.equal((await db().query('SELECT status FROM refunds WHERE ride_id = $1', [r.id])).rows[0].status, 'pending', 'still undoable');
  await db().query(`UPDATE refunds SET created_at = now() - interval '11 minutes' WHERE ride_id = $1`, [r.id]);
  await jobs.processRefunds();
  const f = (await db().query('SELECT status, provider_refund_id FROM refunds WHERE ride_id = $1', [r.id])).rows[0];
  assert.ok(['processed', 'processing'].includes(f.status)); assert.ok(f.provider_refund_id);
  const undo = await api('POST', `/rides/${r.id}/unskip`, { token: u.token });
  assert.equal(undo.body.error.code, 'REFUND_SENT');
});

test('runAll is safe to repeat', async () => {
  await jobs.runAll(); await jobs.runAll();
});

test('evening reminder goes out before the 8 pm skip cut-off, not after', async () => {
  const { T } = h;
  const u = await rider();
  await activePlan(u);
  const first = (await api('GET', '/rides', { token: u.token })).body.data[0];
  const dayBefore = T.addDays(first.date, -1);
  try {
    T.setNow(`${dayBefore}T14:40:00Z`); // 8:10 pm IST: too late to act on it, so nothing is sent
    assert.equal(await jobs.eveningReminders(), 0);
    T.setNow(`${dayBefore}T13:40:00Z`); // 7:10 pm IST
    assert.ok(await jobs.eveningReminders() >= 1);
  } finally { T.setNow(null); }
});

test('renewal: an auto-renewing plan that reaches its end date becomes a new paid plan', async () => {
  const u = await rider();
  const { sub } = await activePlan(u, { planLength: 'week' });
  try {
    h.T.setNow(`${sub.endDate}T01:00:00Z`); // 6:30 am IST on the end date
    const n = await jobs.renewals();
    assert.ok(n >= 1);
    const rows = (await db().query(`SELECT status, start_date::text s, end_date::text e, renewed_from_id FROM subscriptions WHERE user_id = $1 ORDER BY created_at`, [u.userId])).rows;
    assert.equal(rows[0].status, 'ended'); assert.equal(rows[1].status, 'active');
    assert.equal(rows[1].s, sub.endDate); assert.ok(rows[1].renewed_from_id);
    const pays = (await db().query(`SELECT purpose, status FROM payments WHERE user_id = $1 ORDER BY created_at`, [u.userId])).rows;
    assert.deepEqual(pays.map(p => p.purpose + ':' + p.status), ['plan:paid', 'renewal:paid']);
    assert.equal(await jobs.renewals(), 0, 'running again does nothing');
  } finally { h.T.setNow(null); }
});

test('hybrid: pick next week, charged Sunday night, rides only on picked days', async () => {
  const u = await rider();
  const slots = h.SLOTS.filter(s => s.weekday <= 3);
  const q = await api('POST', '/quotes', { token: u.token, body: { pattern: 'hybrid', minDays: 3, slots } });
  const start = q.body.data.startOptions[0];
  const c = await api('POST', '/subscriptions', { token: u.token, body: { pattern: 'hybrid', minDays: 3, slots, mode: 'cab', planLength: 'week', startDate: start } });
  assert.equal(c.status, 201, c.text);
  await api('POST', `/payments/${c.body.data.payment.id}/confirm`, { token: u.token, body: { outcome: 'success' } });
  const mon = h.T.addDays(h.T.weekMonday(start), 7);
  const sun = h.T.addDays(mon, -1);
  try {
    h.T.setNow(`${sun}T10:00:00Z`); // Sunday 3:30 pm IST
    const two = await api('PUT', `/subscriptions/current/weeks/${mon}`, { token: u.token, body: { weekdays: [2, 4] } });
    assert.equal(two.body.error.code, 'HYBRID_DAYS');
    const pick = await api('PUT', `/subscriptions/current/weeks/${mon}`, { token: u.token, body: { weekdays: [2, 4, 5] } });
    assert.equal(pick.status, 200, pick.text);
    h.T.setNow(`${sun}T16:00:00Z`); // Sunday 9:30 pm IST
    assert.equal(await jobs.chargeHybridWeeks(), 1);
    assert.equal(await jobs.chargeHybridWeeks(), 0, 'not charged twice');
    const rides = (await api('GET', `/rides?from=${mon}&to=${h.T.addDays(mon, 6)}`, { token: u.token })).body.data;
    const days = [...new Set(rides.map(r => h.T.isoDow(r.date)))].sort();
    assert.deepEqual(days, [2, 4, 5]); assert.equal(rides.length, 6);
    const late = await api('PUT', `/subscriptions/current/weeks/${mon}`, { token: u.token, body: { weekdays: [1, 2, 3] } });
    assert.equal(late.status, 409);
  } finally { h.T.setNow(null); }
});
