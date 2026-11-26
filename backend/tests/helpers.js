'use strict';
/* Test harness: real HTTP server on an ephemeral port, real Postgres (DB_NAME=bloop_test, reset per file). */
process.env.NODE_ENV = 'test';
process.env.DB_NAME = process.env.TEST_DB_NAME || 'bloop_test';
process.env.EXPOSE_DEV_OTP = 'true';
process.env.JOBS_ENABLED = 'false';
process.env.SMS_PROVIDER = 'console';
process.env.PAYMENT_PROVIDER = 'dev';
process.env.OPS_PHONE = '9000000999';

const { reset, migrate } = require('../src/db/migrate');
const { seed } = require('../src/db/seed');
const { db, closeDb } = require('../src/db');
const { createServer } = require('../src/server');
const mw = require('../src/middleware');
const T = require('../src/lib/time');

let server, base, phoneSeq = 0;
const log = () => {};
const origLog = console.log;

async function setup() {
  console.log = (...a) => { if (typeof a[0] === 'string' && a[0].startsWith('[sms]')) return; origLog(...a); };
  await reset({ log }); await migrate({ log }); await seed({ dev: true, log });
  server = createServer();
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
async function teardown() {
  T.setNow(null);
  await new Promise(r => server.close(r));
  await closeDb();
  console.log = origLog;
}

async function api(method, path, { token, body, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  if (body !== undefined) h['content-type'] = 'application/json';
  const res = await fetch(base + '/api/v1' + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { }
  return { status: res.status, body: json, text, headers: res.headers };
}

async function raw(method, path, body, headers = {}) { const r = await fetch(base + path, { method, headers, body }); return { status: r.status, text: await r.text(), headers: r.headers }; }

const newPhone = () => `98${String(process.pid % 1000).padStart(3, '0')}${String(++phoneSeq).padStart(5, '0')}`;

/* Sign in a phone through the real OTP endpoints (dev OTP is exposed only in test/dev). */
async function login(phone = newPhone()) {
  mw.resetRateLimits();
  const o = await api('POST', '/auth/otp', { body: { phone } });
  if (o.status !== 201) throw new Error('otp ' + o.text);
  const v = await api('POST', '/auth/verify', { body: { challengeId: o.body.data.challengeId, code: o.body.data.devCode } });
  if (v.status !== 200) throw new Error('verify ' + v.text);
  return { phone, token: v.body.data.token, userId: v.body.data.user.id };
}

/* A rider with profile and HSR → Ecospace places, ready to buy. */
async function rider(name = 'Test Rider') {
  const u = await login();
  await api('PATCH', '/me', { token: u.token, body: { name, acceptTerms: true } });
  await api('PUT', '/me/places/home', { token: u.token, body: { catalogPlaceId: 'home' } });
  await api('PUT', '/me/places/work', { token: u.token, body: { catalogPlaceId: 'esp' } });
  return u;
}

const SLOTS = [1, 2, 3, 4, 5].flatMap(d => [{ weekday: d, direction: 'am', timeMin: 570 }, { weekday: d, direction: 'pm', timeMin: 1110 }]);

/* Buy and pay (dev checkout) a plan. Returns { sub, rides }. */
async function activePlan(u, { planLength = 'week', mode = 'cab', startDate, slots = SLOTS } = {}) {
  const q = await api('POST', '/quotes', { token: u.token, body: { pattern: 'daily', slots } });
  if (q.status !== 200) throw new Error('quote ' + q.text);
  const start = startDate || q.body.data.startOptions[0];
  const c = await api('POST', '/subscriptions', { token: u.token, body: { pattern: 'daily', slots, mode, planLength, startDate: start } });
  if (c.status !== 201) throw new Error('create ' + c.text);
  const p = await api('POST', `/payments/${c.body.data.payment.id}/confirm`, { token: u.token, body: { outcome: 'success' } });
  if (p.status !== 200) throw new Error('confirm ' + p.text);
  const r = await api('GET', '/rides?limit=500', { token: u.token });
  return { sub: c.body.data.subscription, payment: c.body.data.payment, rides: r.body.data };
}

async function opsLogin() { const u = await login('9000000999'); return u; }

module.exports = { raw, setup, teardown, api, login, rider, activePlan, opsLogin, newPhone, SLOTS, db, T, mw };
