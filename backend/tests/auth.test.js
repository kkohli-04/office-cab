'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { api, login, newPhone, db, mw } = h;

before(h.setup); after(h.teardown);

test('rejects malformed phone numbers', async () => {
  for (const phone of ['12345', '5123456789', 'abcdefghij', '']) {
    const r = await api('POST', '/auth/otp', { body: { phone } });
    assert.equal(r.status, 400, phone); assert.equal(r.body.error.code, 'VALIDATION_FAILED');
  }
});

test('OTP login creates a user and a working session; logout revokes it', async () => {
  const u = await login();
  const me = await api('GET', '/me', { token: u.token });
  assert.equal(me.status, 200); assert.equal(me.body.data.phone, u.phone);
  const row = (await db().query('SELECT token_hash FROM sessions WHERE user_id = $1', [u.userId])).rows[0];
  assert.notEqual(row.token_hash, u.token, 'token must be stored hashed');
  assert.equal((await api('POST', '/auth/logout', { token: u.token })).status, 200);
  assert.equal((await api('GET', '/me', { token: u.token })).status, 401);
});

test('OTP codes are stored hashed, not in plain text', async () => {
  mw.resetRateLimits();
  const phone = newPhone();
  const o = await api('POST', '/auth/otp', { body: { phone } });
  const row = (await db().query('SELECT * FROM otp_challenges WHERE id = $1', [o.body.data.challengeId])).rows[0];
  assert.ok(!JSON.stringify(row).includes(o.body.data.devCode));
});

test('resend is throttled for 30 seconds', async () => {
  mw.resetRateLimits();
  const phone = newPhone();
  assert.equal((await api('POST', '/auth/otp', { body: { phone } })).status, 201);
  const again = await api('POST', '/auth/otp', { body: { phone } });
  assert.equal(again.status, 429); assert.ok(again.headers.get('retry-after'));
});

test('three wrong codes lock the phone for 15 minutes, even with a fresh code', async () => {
  mw.resetRateLimits();
  const phone = newPhone();
  const o = await api('POST', '/auth/otp', { body: { phone } });
  const id = o.body.data.challengeId; const wrong = o.body.data.devCode === '000000' ? '111111' : '000000';
  const r1 = await api('POST', '/auth/verify', { body: { challengeId: id, code: wrong } });
  assert.equal(r1.body.error.code, 'OTP_INVALID'); assert.equal(r1.body.error.details.triesLeft, 2);
  await api('POST', '/auth/verify', { body: { challengeId: id, code: wrong } });
  const r3 = await api('POST', '/auth/verify', { body: { challengeId: id, code: wrong } });
  assert.equal(r3.status, 423);
  const right = await api('POST', '/auth/verify', { body: { challengeId: id, code: o.body.data.devCode } });
  assert.notEqual(right.status, 200, 'the correct code must not work after lockout');
  await db().query(`UPDATE otp_challenges SET created_at = created_at - interval '1 minute' WHERE phone = $1`, [phone]);
  const fresh = await api('POST', '/auth/otp', { body: { phone } });
  assert.equal(fresh.status, 423);
});

test('expired codes are refused', async () => {
  mw.resetRateLimits();
  const phone = newPhone();
  const o = await api('POST', '/auth/otp', { body: { phone } });
  await db().query(`UPDATE otp_challenges SET expires_at = now() - interval '1 second' WHERE id = $1`, [o.body.data.challengeId]);
  const r = await api('POST', '/auth/verify', { body: { challengeId: o.body.data.challengeId, code: o.body.data.devCode } });
  assert.equal(r.status, 410); assert.equal(r.body.error.code, 'OTP_EXPIRED');
});

test('a code can be used only once', async () => {
  mw.resetRateLimits();
  const o = await api('POST', '/auth/otp', { body: { phone: newPhone() } });
  const b = { challengeId: o.body.data.challengeId, code: o.body.data.devCode };
  assert.equal((await api('POST', '/auth/verify', { body: b })).status, 200);
  assert.notEqual((await api('POST', '/auth/verify', { body: b })).status, 200);
});

test('protected routes need a valid token', async () => {
  assert.equal((await api('GET', '/me')).status, 401);
  assert.equal((await api('GET', '/me', { token: 'x'.repeat(30) })).status, 401);
  assert.equal((await api('GET', '/rides')).status, 401);
});

test('profile needs terms and validates fields', async () => {
  const u = await login();
  const bad = await api('PATCH', '/me', { token: u.token, body: { name: 'A' } });
  assert.equal(bad.status, 400);
  const noTerms = await api('PATCH', '/me', { token: u.token, body: { name: 'Asha Rao' } });
  assert.equal(noTerms.body.error.code, 'TERMS_REQUIRED');
  const okr = await api('PATCH', '/me', { token: u.token, body: { name: 'Asha Rao', acceptTerms: true, email: 'asha@example.com' } });
  assert.equal(okr.status, 200);
  const email = await api('PATCH', '/me', { token: u.token, body: { email: 'not-an-email' } });
  assert.equal(email.status, 400);
});

test('unknown routes 404, wrong methods 405, bad JSON 400', async () => {
  assert.equal((await api('GET', '/nope')).status, 404);
  assert.equal((await api('DELETE', '/health')).status, 405);
  const bad = await h.raw('POST', '/api/v1/auth/otp', '{"phone":', { 'content-type': 'application/json' });
  assert.equal(bad.status, 400);
  const big = await h.raw('POST', '/api/v1/auth/otp', JSON.stringify({ phone: 'x'.repeat(70000) }), { 'content-type': 'application/json' });
  assert.equal(big.status, 413);
});
