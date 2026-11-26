'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { api, rider, activePlan, login, db, SLOTS } = h;

before(h.setup); after(h.teardown);

test('quote needs home and work, and prices the route', async () => {
  const u = await login();
  const none = await api('POST', '/quotes', { token: u.token, body: { pattern: 'daily', slots: SLOTS } });
  assert.equal(none.body.error.code, 'PLACES_MISSING');
  const r = await rider();
  const q = await api('POST', '/quotes', { token: r.token, body: { pattern: 'daily', slots: SLOTS } });
  assert.equal(q.status, 200);
  const cab = q.body.data.modes.cab;
  assert.ok(cab.perRidePaise > 0 && cab.perRidePaise % 500 === 0, 'per ride rounds to ₹5');
  const week = cab.plans.find(p => p.planLength === 'week'), month = cab.plans.find(p => p.planLength === 'month');
  assert.equal(week.rides, 10); assert.equal(month.rides, 40);
  assert.ok(month.totalPaise < month.grossPaise, 'month plan has its discount');
  assert.ok(!cab.plans.some(p => p.planLength === 'quarter'), 'no quarter plan');
});

test('places outside the service zone are refused', async () => {
  const u = await login();
  const r = await api('PUT', '/me/places/home', { token: u.token, body: { name: 'Mysuru', address: 'Mysuru', lat: 12.30, lng: 76.64 } });
  assert.equal(r.body.error.code, 'OUT_OF_AREA');
});

test('slot validation: times out of range, duplicates, hybrid needs weekly', async () => {
  const r = await rider();
  const bad = await api('POST', '/quotes', { token: r.token, body: { pattern: 'daily', slots: [{ weekday: 1, direction: 'am', timeMin: 100 }] } });
  assert.equal(bad.status >= 400 && bad.status < 500, true);
  const sun = await api('POST', '/quotes', { token: r.token, body: { pattern: 'daily', slots: [{ weekday: 7, direction: 'am', timeMin: 570 }] } });
  assert.equal(sun.status >= 400 && sun.status < 500, true);
  const q = await api('POST', '/quotes', { token: r.token, body: { pattern: 'daily', slots: SLOTS } });
  const five = await api('POST', '/quotes', { token: r.token, body: { pattern: 'hybrid', minDays: 3, slots: SLOTS } });
  assert.equal(five.body.error.code, 'HYBRID_DAYS');
  const two = await api('POST', '/quotes', { token: r.token, body: { pattern: 'daily', slots: SLOTS.filter(s => s.weekday <= 2) } });
  assert.equal(two.body.error.code, 'TOO_FEW_DAYS');
  const hyb = await api('POST', '/subscriptions', { token: r.token, body: { pattern: 'hybrid', minDays: 3, slots: SLOTS.filter(s => s.weekday <= 3), mode: 'cab', planLength: 'month', startDate: q.body.data.startOptions[0] } });
  assert.equal(hyb.body.error.code, 'HYBRID_WEEKLY');
  const far = await api('POST', '/subscriptions', { token: r.token, body: { pattern: 'daily', slots: SLOTS, mode: 'cab', planLength: 'week', startDate: '2030-01-07' } });
  assert.equal(far.body.error.code, 'BAD_START_DATE');
});

test('buying: pending until paid, then active with rides generated', async () => {
  const r = await rider();
  const q = await api('POST', '/quotes', { token: r.token, body: { pattern: 'daily', slots: SLOTS } });
  const start = q.body.data.startOptions[0];
  const c = await api('POST', '/subscriptions', { token: r.token, body: { pattern: 'daily', slots: SLOTS, mode: 'cab', planLength: 'month', startDate: start } });
  assert.equal(c.status, 201); assert.equal(c.body.data.subscription.status, 'pending_payment');
  assert.equal((await api('GET', '/rides', { token: r.token })).body.data.length, 0, 'no rides before payment');
  const p = await api('POST', `/payments/${c.body.data.payment.id}/confirm`, { token: r.token, body: { outcome: 'success' } });
  assert.equal(p.body.data.status, 'paid');
  const again = await api('POST', `/payments/${c.body.data.payment.id}/confirm`, { token: r.token, body: { outcome: 'success' } });
  assert.equal(again.body.data.alreadyConfirmed, true);
  const cur = await api('GET', '/subscriptions/current', { token: r.token });
  assert.equal(cur.body.data.status, 'active');
  const rides = (await api('GET', '/rides?limit=500', { token: r.token })).body.data;
  const hol = (await db().query(`SELECT count(*)::int n FROM holidays WHERE holiday_date >= $1 AND holiday_date < $2 AND extract(isodow FROM holiday_date) <= 5`, [start, cur.body.data.endDate])).rows[0].n;
  assert.equal(rides.filter(x => x.status !== 'holiday').length + hol * 2, 40);
  const dup = await api('POST', '/subscriptions', { token: r.token, body: { pattern: 'daily', slots: SLOTS, mode: 'cab', planLength: 'week', startDate: start } });
  assert.equal(dup.body.error.code, 'ACTIVE_PLAN_EXISTS');
});

test('a declined dev payment fails and leaves no active plan', async () => {
  const r = await rider();
  const q = await api('POST', '/quotes', { token: r.token, body: { pattern: 'daily', slots: SLOTS } });
  const c = await api('POST', '/subscriptions', { token: r.token, body: { pattern: 'daily', slots: SLOTS, mode: 'auto', planLength: 'week', startDate: q.body.data.startOptions[0] } });
  const f = await api('POST', `/payments/${c.body.data.payment.id}/confirm`, { token: r.token, body: { outcome: 'failed' } });
  assert.equal(f.body.data.status, 'failed');
  const later = await api('POST', `/payments/${c.body.data.payment.id}/confirm`, { token: r.token, body: { outcome: 'success' } });
  assert.equal(later.body.error.code, 'PAYMENT_FAILED');
  assert.equal((await api('GET', '/rides', { token: r.token })).body.data.length, 0);
});

test('idempotency key replays the same purchase instead of creating two', async () => {
  const r = await rider();
  const q = await api('POST', '/quotes', { token: r.token, body: { pattern: 'daily', slots: SLOTS } });
  const body = { pattern: 'daily', slots: SLOTS, mode: 'cab', planLength: 'week', startDate: q.body.data.startOptions[0] };
  const headers = { 'idempotency-key': 'test-key-000001' };
  const a = await api('POST', '/subscriptions', { token: r.token, body, headers });
  const b = await api('POST', '/subscriptions', { token: r.token, body, headers });
  assert.equal(a.body.data.subscription.id, b.body.data.subscription.id);
  const n = (await db().query('SELECT count(*)::int n FROM subscriptions WHERE user_id = $1', [r.userId])).rows[0].n;
  assert.equal(n, 1);
});

test('cancel puts unused rides into the wallet; auto-renew can be turned off', async () => {
  const r = await rider();
  const { sub, rides } = await activePlan(r, { planLength: 'week' });
  const ar = await api('PATCH', '/subscriptions/current', { token: r.token, body: { autoRenew: false } });
  assert.equal(ar.status, 200);
  const c = await api('POST', '/subscriptions/current/cancel', { token: r.token });
  assert.equal(c.status, 200);
  const unused = rides.filter(x => ['scheduled', 'assigned'].includes(x.status)).reduce((s, x) => s + x.pricePaise, 0);
  const w = await api('GET', '/wallet', { token: r.token });
  assert.equal(w.body.data.balancePaise, unused);
  assert.ok(sub.id);
});

test('payments list, receipt and authorization between riders', async () => {
  const a = await rider('Rider A'); const b = await rider('Rider B');
  const { payment, rides } = await activePlan(a);
  const list = await api('GET', '/payments', { token: a.token });
  assert.equal(list.body.data.length, 1);
  const rc = await api('GET', `/payments/${payment.id}/receipt`, { token: a.token });
  assert.equal(rc.status, 200); assert.match(rc.text, /RECEIPT/);
  assert.equal((await api('GET', `/payments/${payment.id}`, { token: b.token })).status, 404);
  assert.equal((await api('GET', `/payments/${payment.id}/receipt`, { token: b.token })).status, 404);
  assert.equal((await api('GET', `/rides/${rides[0].id}`, { token: b.token })).status, 404);
  assert.equal((await api('POST', `/rides/${rides[0].id}/skip`, { token: b.token })).status, 404);
  assert.equal((await api('POST', `/payments/${payment.id}/confirm`, { token: b.token, body: { outcome: 'success' } })).status, 404);
});
