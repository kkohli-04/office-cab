'use strict';
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { api, rider, activePlan, db, T } = h;

before(h.setup); after(h.teardown); afterEach(() => T.setNow(null));

const skippable = rides => rides.filter(r => r.canSkip);

test('skip: first two in a month refund cash, the third goes to the wallet; unskip reverses each', async () => {
  const u = await rider();
  const { rides } = await activePlan(u, { planLength: 'month' });
  const [a, b, c] = skippable(rides);
  const r1 = await api('POST', `/rides/${a.id}/skip`, { token: u.token });
  const r2 = await api('POST', `/rides/${b.id}/skip`, { token: u.token });
  const r3 = await api('POST', `/rides/${c.id}/skip`, { token: u.token });
  assert.deepEqual([r1.body.data.refund, r2.body.data.refund, r3.body.data.refund], ['cash', 'cash', 'wallet']);
  assert.equal(r3.body.data.cashRefundsLeftThisMonth, 0);
  let w = (await api('GET', '/wallet', { token: u.token })).body.data;
  assert.equal(w.balancePaise, c.pricePaise);
  const refunds = (await db().query(`SELECT count(*)::int n FROM refunds WHERE user_id = $1 AND status = 'pending'`, [u.userId])).rows[0].n;
  assert.equal(refunds, 2);
  // undo the wallet one: credit is reversed by an append-only debit
  assert.equal((await api('POST', `/rides/${c.id}/unskip`, { token: u.token })).status, 200);
  w = (await api('GET', '/wallet', { token: u.token })).body.data;
  assert.equal(w.balancePaise, 0); assert.equal(w.transactions.length, 2);
  // undo a cash one: pending refund is withdrawn
  assert.equal((await api('POST', `/rides/${a.id}/unskip`, { token: u.token })).status, 200);
  const left = (await db().query(`SELECT count(*)::int n FROM refunds WHERE user_id = $1`, [u.userId])).rows[0].n;
  assert.equal(left, 1);
});

test('skipping twice is harmless and parallel skips produce one refund', async () => {
  const u = await rider();
  const { rides } = await activePlan(u);
  const r = skippable(rides)[0];
  const results = await Promise.all(Array.from({ length: 6 }, () => api('POST', `/rides/${r.id}/skip`, { token: u.token })));
  assert.ok(results.every(x => x.status === 200), results.map(x => x.text).join('\n'));
  assert.equal(results.filter(x => !x.body.data.alreadySkipped).length, 1);
  const n = (await db().query(`SELECT (SELECT count(*) FROM refunds WHERE ride_id = $1)::int + (SELECT count(*) FROM wallet_transactions WHERE ride_id = $1)::int AS n`, [r.id])).rows[0].n;
  assert.equal(n, 1);
});

test('parallel skips of different rides never exceed two cash refunds', async () => {
  const u = await rider();
  const { rides } = await activePlan(u, { planLength: 'month' });
  const pick = skippable(rides).slice(0, 6);
  const res = await Promise.all(pick.map(r => api('POST', `/rides/${r.id}/skip`, { token: u.token })));
  assert.ok(res.every(x => x.status === 200));
  assert.equal(res.filter(x => x.body.data.refund === 'cash').length, 2);
  assert.equal(res.filter(x => x.body.data.refund === 'wallet').length, 4);
  const bal = (await api('GET', '/wallet', { token: u.token })).body.data.balancePaise;
  assert.equal(bal, pick[0].pricePaise * 4);
});

test('skip cutoff: morning rides lock at 8 pm the day before', async () => {
  const u = await rider();
  const { rides } = await activePlan(u);
  const am = rides.find(r => r.direction === 'am' && r.canSkip);
  T.setNow(new Date(Date.parse(am.skipCutoffAt) + 60000).toISOString());
  const r = await api('POST', `/rides/${am.id}/skip`, { token: u.token });
  assert.equal(r.status, 422); assert.equal(r.body.error.code, 'CUTOFF_PASSED');
  T.setNow(new Date(Date.parse(am.skipCutoffAt) - 60000).toISOString());
  assert.equal((await api('POST', `/rides/${am.id}/skip`, { token: u.token })).status, 200);
});

test('wallet never goes negative: unskip after the credit was spent is refused', async () => {
  const u = await rider();
  const { rides } = await activePlan(u, { planLength: 'month' });
  const s = skippable(rides);
  for (const r of s.slice(0, 3)) await api('POST', `/rides/${r.id}/skip`, { token: u.token }); // third → wallet
  await db().query(`INSERT INTO wallet_transactions (user_id, amount_paise, balance_after_paise, kind, description) VALUES ($1, $2, 0, 'adjustment', 'test spend')`, [u.userId, -s[2].pricePaise]);
  const r = await api('POST', `/rides/${s[2].id}/unskip`, { token: u.token });
  assert.ok(r.status >= 400 && r.status < 500, r.text);
  const neg = (await db().query('SELECT count(*)::int n FROM wallet_transactions WHERE balance_after_paise < 0')).rows[0].n;
  assert.equal(neg, 0);
  const ride = (await api('GET', `/rides/${s[2].id}`, { token: u.token })).body.data;
  assert.equal(ride.status, 'skipped', 'failed unskip leaves the ride skipped');
});

test('a direct negative wallet write is rejected by the database', async () => {
  const u = await rider();
  await assert.rejects(db().query(`INSERT INTO wallet_transactions (user_id, amount_paise, balance_after_paise, kind, description) VALUES ($1, -100, -100, 'adjustment', 'x')`, [u.userId]));
});

test('shift evening ride: 5-minute steps, limits', async () => {
  const u = await rider();
  const { rides } = await activePlan(u);
  const pm = rides.find(r => r.direction === 'pm' && r.canShift);
  assert.equal((await api('POST', `/rides/${pm.id}/shift`, { token: u.token, body: { minutes: 7 } })).status, 400);
  assert.equal((await api('POST', `/rides/${pm.id}/shift`, { token: u.token, body: { minutes: 90 } })).status, 400);
  const ok = await api('POST', `/rides/${pm.id}/shift`, { token: u.token, body: { minutes: 30 } });
  assert.equal(ok.status, 200); assert.equal(ok.body.data.shiftMin, 30);
  const am = rides.find(r => r.direction === 'am');
  assert.notEqual((await api('POST', `/rides/${am.id}/shift`, { token: u.token, body: { minutes: 30 } })).status, 200);
});

test('extra day: priced at the plan rate, idempotent, then appears as a ride', async () => {
  const u = await rider();
  const { sub, rides } = await activePlan(u, { planLength: 'month' });
  const sat = (() => { for (let d = sub.startDate; d < sub.endDate; d = T.addDays(d, 1)) if (T.isoDow(d) === 6) return d; })();
  const headers = { 'idempotency-key': 'extra-test-00001' };
  const a = await api('POST', '/rides/extra', { token: u.token, body: { date: sat, direction: 'am' }, headers });
  const b = await api('POST', '/rides/extra', { token: u.token, body: { date: sat, direction: 'am' }, headers });
  assert.equal(a.status, 201); assert.equal(a.body.data.payment.id, b.body.data.payment.id);
  assert.equal(a.body.data.payment.amountPaise, sub.perRidePaise);
  await api('POST', `/payments/${a.body.data.payment.id}/confirm`, { token: u.token, body: { outcome: 'success' } });
  const list = (await api('GET', `/rides?from=${sat}&to=${sat}`, { token: u.token })).body.data;
  assert.equal(list.length, 1); assert.equal(list[0].origin, 'extra');
  const dup = await api('POST', '/rides/extra', { token: u.token, body: { date: sat, direction: 'am' } });
  assert.equal(dup.body.error.code, 'RIDE_EXISTS');
  const sun = T.addDays(sat, 1);
  assert.notEqual((await api('POST', '/rides/extra', { token: u.token, body: { date: sun, direction: 'am' } })).status, 201);
  void rides;
});

test('trip share link works without login and hides personal data', async () => {
  const u = await rider('Share Person');
  const { rides } = await activePlan(u);
  const s = await api('POST', `/rides/${rides[0].id}/share`, { token: u.token });
  assert.equal(s.status, 201);
  const pub = await api('GET', `/shared-trips/${s.body.data.token}`);
  assert.equal(pub.status, 200);
  assert.ok(!pub.text.includes(u.phone), 'no rider phone on the public page');
  assert.equal((await api('GET', '/shared-trips/aaaaaaaaaaaaaaaaaaaa')).status, 404);
});

test('support ticket, chat dedupe by clientMsgId, SOS record', async () => {
  const u = await rider();
  const t = await api('POST', '/support/tickets', { token: u.token, body: { type: 'App problem', description: 'The map did not load at all' } });
  assert.equal(t.status, 201);
  assert.equal((await api('POST', '/support/tickets', { token: u.token, body: { type: 'Not a type', description: 'xxxxxxxxxxxx' } })).status, 400);
  const m1 = await api('POST', '/messages', { token: u.token, body: { channel: 'support', body: 'hi', clientMsgId: 'm-1' } });
  const m2 = await api('POST', '/messages', { token: u.token, body: { channel: 'support', body: 'hi', clientMsgId: 'm-1' } });
  assert.equal(m1.body.data.id, m2.body.data.id);
  const thread = (await api('GET', '/messages?channel=support', { token: u.token })).body.data;
  assert.equal(thread.filter(m => m.sender === 'rider').length, 1);
  const sos = await api('POST', '/sos', { token: u.token, body: { lat: 12.93, lng: 77.66 } });
  assert.equal(sos.status, 201);
});
