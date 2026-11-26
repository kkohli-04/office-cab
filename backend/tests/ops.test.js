'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { api, rider, activePlan, opsLogin, db, T } = h;

after(h.teardown);
let ops; const fleet = {};
before(async () => {
  await h.setup();
  ops = await opsLogin();
  const f = (await api('GET', '/ops/fleet', { token: ops.token })).body.data;
  fleet.cabs = f.vehicles.filter(v => v.type === 'cab'); fleet.autos = f.vehicles.filter(v => v.type === 'auto'); fleet.drivers = f.drivers;
});

test('riders cannot use ops routes', async () => {
  const u = await rider();
  for (const [m, p] of [['GET', '/ops/rides'], ['GET', '/ops/fleet'], ['GET', '/ops/sos'], ['POST', '/ops/holidays']]) {
    const r = await api(m, p, { token: u.token, body: m === 'POST' ? { date: '2026-12-31', name: 'x' } : undefined });
    assert.equal(r.status, 403, p);
  }
});

test('assign checks vehicle type and double booking; full ride lifecycle with PINs', async () => {
  const a = await rider('A'); const b = await rider('B');
  const ra = (await activePlan(a)).rides[0]; const rb = (await activePlan(b)).rides[0];
  const wrong = await api('POST', `/ops/rides/${ra.id}/assign`, { token: ops.token, body: { driverId: fleet.drivers[0].id, vehicleId: fleet.autos[0].id } });
  assert.equal(wrong.body.error.code, 'WRONG_VEHICLE');
  const ok = await api('POST', `/ops/rides/${ra.id}/assign`, { token: ops.token, body: { driverId: fleet.drivers[0].id, vehicleId: fleet.cabs[0].id } });
  assert.equal(ok.status, 200);
  const clash = await api('POST', `/ops/rides/${rb.id}/assign`, { token: ops.token, body: { driverId: fleet.drivers[0].id, vehicleId: fleet.cabs[1].id } });
  assert.equal(clash.body.error.code, 'DOUBLE_BOOKED');
  const seen = (await api('GET', `/rides/${ra.id}`, { token: a.token })).body.data;
  assert.equal(seen.status, 'assigned'); assert.ok(seen.driver && seen.driver.name);
  const jump = await api('POST', `/ops/rides/${ra.id}/status`, { token: ops.token, body: { status: 'completed' } });
  assert.equal(jump.body.error.code, 'BAD_TRANSITION');
  const pins = (await db().query('SELECT start_pin, end_pin FROM rides WHERE id = $1', [ra.id])).rows[0];
  assert.equal((await api('POST', `/ops/rides/${ra.id}/status`, { token: ops.token, body: { status: 'on_the_way' } })).status, 200);
  assert.equal((await api('POST', `/ops/rides/${ra.id}/status`, { token: ops.token, body: { status: 'arrived' } })).status, 200);
  const badPin = pins.start_pin === '0000' ? '1111' : '0000';
  assert.equal((await api('POST', `/ops/rides/${ra.id}/status`, { token: ops.token, body: { status: 'in_progress', pin: badPin } })).body.error.code, 'WRONG_PIN');
  assert.equal((await api('POST', `/ops/rides/${ra.id}/status`, { token: ops.token, body: { status: 'in_progress', pin: pins.start_pin } })).status, 200);
  assert.equal((await api('POST', `/ops/rides/${ra.id}/status`, { token: ops.token, body: { status: 'completed', pin: pins.end_pin } })).status, 200);
  const hist = (await api('GET', '/rides/history', { token: a.token })).body.data;
  assert.equal(hist.length, 1);
  const notes = (await db().query(`SELECT type FROM notifications WHERE user_id = $1 ORDER BY id`, [a.userId])).rows.map(r => r.type);
  for (const t of ['assigned', 'on_the_way', 'arrived']) assert.ok(notes.includes(t), t);
});

test('no-show only after the free wait', async () => {
  const u = await rider();
  const r = (await activePlan(u)).rides[1];
  await api('POST', `/ops/rides/${r.id}/assign`, { token: ops.token, body: { driverId: fleet.drivers[2].id, vehicleId: fleet.cabs[2].id } });
  await api('POST', `/ops/rides/${r.id}/status`, { token: ops.token, body: { status: 'on_the_way' } });
  await api('POST', `/ops/rides/${r.id}/status`, { token: ops.token, body: { status: 'arrived' } });
  assert.equal((await api('POST', `/ops/rides/${r.id}/status`, { token: ops.token, body: { status: 'no_show' } })).body.error.code, 'WAIT_NOT_OVER');
  T.setNow(new Date(Date.now() + 6 * 60000).toISOString());
  try { assert.equal((await api('POST', `/ops/rides/${r.id}/status`, { token: ops.token, body: { status: 'no_show' } })).status, 200); }
  finally { T.setNow(null); }
});

test("couldn't send a car: cash refund that doesn't count toward the monthly two", async () => {
  const u = await rider();
  const r = (await activePlan(u)).rides[2];
  assert.equal((await api('POST', `/ops/rides/${r.id}/status`, { token: ops.token, body: { status: 'failed' } })).status, 200);
  const f = (await db().query('SELECT reason, counts_to_limit, amount_paise FROM refunds WHERE ride_id = $1', [r.id])).rows[0];
  assert.deepEqual(f, { reason: 'no_car', counts_to_limit: false, amount_paise: r.pricePaise });
  assert.equal((await api('GET', '/wallet', { token: u.token })).body.data.cashRefundsLeftThisMonth, 2);
});

test('declaring a holiday credits every affected ride to the wallet', async () => {
  const u = await rider();
  const { rides } = await activePlan(u);
  const day = rides[0].date; const hit = rides.filter(r => r.date === day);
  const res = await api('POST', '/ops/holidays', { token: ops.token, body: { date: day, name: 'Test Holiday' } });
  assert.equal(res.status, 201); assert.ok(res.body.data.ridesCredited >= hit.length);
  const w = (await api('GET', '/wallet', { token: u.token })).body.data;
  assert.equal(w.balancePaise, hit.reduce((s, r) => s + r.pricePaise, 0));
  const after = (await api('GET', `/rides?from=${day}&to=${day}`, { token: u.token })).body.data;
  assert.ok(after.every(r => r.status === 'holiday'));
});

test('ticket reply reaches the rider thread; suspension blocks and ends sessions', async () => {
  const u = await rider();
  const t = (await api('POST', '/support/tickets', { token: u.token, body: { type: 'Car condition', description: 'AC was not working today' } })).body.data;
  assert.ok((await api('GET', '/ops/tickets?status=open', { token: ops.token })).body.data.some(x => x.id === t.id));
  assert.equal((await api('POST', `/ops/tickets/${t.id}/reply`, { token: ops.token, body: { body: 'Sorry, we fixed it.', status: 'resolved' } })).status, 200);
  const thread = (await api('GET', '/messages?channel=support', { token: u.token })).body.data;
  assert.ok(thread.some(m => m.sender === 'agent' && m.body === 'Sorry, we fixed it.'));
  assert.equal((await api('GET', `/support/tickets/${t.id}`, { token: u.token })).body.data.status, 'resolved');
  assert.equal((await api('POST', `/ops/users/${u.userId}/suspend`, { token: ops.token, body: { reason: 'test' } })).status, 200);
  const blocked = await api('GET', '/me', { token: u.token });
  assert.ok([401, 403].includes(blocked.status));
  assert.equal((await api('POST', `/ops/users/${ops.userId}/suspend`, { token: ops.token, body: { reason: 'self' } })).body.error.code, 'SELF');
});
