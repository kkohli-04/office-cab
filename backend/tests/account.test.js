'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { api, rider, login, activePlan, db } = h;

before(h.setup); after(h.teardown);

test('preferences and emergency contact persist', async () => {
  const u = await rider();
  assert.equal((await api('PUT', '/me/preferences', { token: u.token, body: { notifyOffers: false, pushPermission: 'granted' } })).status, 200);
  assert.equal((await api('PUT', '/me/emergency-contact', { token: u.token, body: { name: 'Maa', phone: '9876500000', relation: 'Parent' } })).status, 200);
  assert.equal((await api('PUT', '/me/emergency-contact', { token: u.token, body: { name: 'Self', phone: u.phone } })).status >= 400, true, 'own number refused');
  const me = (await api('GET', '/me', { token: u.token })).body.data;
  assert.equal(me.preferences.notifyOffers, false);
  assert.equal(me.emergencyContact.name, 'Maa');
});

test('export returns the rider’s own data', async () => {
  const u = await rider('Export Me');
  await activePlan(u);
  const x = await api('GET', '/me/export', { token: u.token });
  assert.equal(x.status, 200);
  assert.equal(x.body.data.profile.name, 'Export Me');
  assert.ok(x.body.data.subscriptions.length >= 1);
});

test('delete is blocked by an active plan or wallet money, then anonymises and frees the phone', async () => {
  const u = await rider('Delete Me');
  await activePlan(u);
  const blocked = await api('DELETE', '/me', { token: u.token, body: { confirm: 'DELETE' } });
  assert.equal(blocked.body.error.code, 'ACTIVE_PLAN');
  await api('POST', '/subscriptions/current/cancel', { token: u.token });
  const wallet = await api('DELETE', '/me', { token: u.token, body: { confirm: 'DELETE' } });
  assert.equal(wallet.body.error.code, 'WALLET_BALANCE');
  const bal = (await api('GET', '/wallet', { token: u.token })).body.data.balancePaise;
  await db().query(`INSERT INTO wallet_transactions (user_id, amount_paise, balance_after_paise, kind, description) VALUES ($1, $2, 0, 'adjustment', 'refunded to bank (test)')`, [u.userId, -bal]);
  assert.equal((await api('DELETE', '/me', { token: u.token, body: { confirm: 'nope' } })).status, 400);
  assert.equal((await api('DELETE', '/me', { token: u.token, body: { confirm: 'DELETE' } })).status, 200);
  assert.equal((await api('GET', '/me', { token: u.token })).status, 401);
  const row = (await db().query('SELECT name, status FROM users WHERE id = $1', [u.userId])).rows[0];
  assert.deepEqual(row, { name: null, status: 'deleted' });
  assert.ok((await db().query('SELECT count(*)::int n FROM payments WHERE user_id = $1', [u.userId])).rows[0].n > 0, 'financial records kept');
  await db().query(`UPDATE otp_challenges SET created_at = created_at - interval '1 minute' WHERE phone = $1`, [u.phone]);
  const again = await login(u.phone);
  assert.notEqual(again.userId, u.userId, 'same phone signs up as a new account');
});

test('place catalog is public; support callback reports when calling is not set up', async () => {
  const c = await api('GET', '/places/catalog');
  assert.equal(c.status, 200); assert.ok(c.body.data.some(p => p.id === 'esp'));
  const u = await rider();
  const call = await api('POST', '/support/call', { token: u.token });
  assert.ok([503, 422].includes(call.status), call.text); // 503 INTEGRATION_NOT_CONFIGURED, or 422 LINE_CLOSED outside 5 am–11 pm
  if (call.status === 503) assert.equal(call.body.error.code, 'INTEGRATION_NOT_CONFIGURED');
});
