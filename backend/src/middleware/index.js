'use strict';
const crypto = require('node:crypto');
const { config } = require('../config');
const { db } = require('../db');
const { E, AppError, fromPg } = require('../lib/errors');
const { sha256 } = require('../lib/ids');
const { send } = require('../lib/http');

/* ---------- request context ---------- */
function clientIp(req) {
  if (config.trustProxy && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}
function context(req) { req.id = crypto.randomUUID(); req.ip = clientIp(req); req.started = Date.now(); }

/* ---------- security headers + CORS ---------- */
function securityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Request-Id', req.id);
  if (config.env === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  const origin = req.headers.origin;
  if (origin && config.corsOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE');
  }
}

/* ---------- rate limiting (fixed window, in-memory; use Redis when running more than one instance) ---------- */
const buckets = new Map();
function hit(key, limit, windowSec) {
  const now = Date.now(); let b = buckets.get(key);
  if (!b || b.reset <= now) { b = { n: 0, reset: now + windowSec * 1000 }; buckets.set(key, b); }
  b.n++;
  if (b.n > limit) throw E.rateLimited(Math.ceil((b.reset - now) / 1000));
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k); }, 60000).unref();
const rateLimit = (name, limit, windowSec, keyFn = req => req.ip) => async req => hit(`${name}:${keyFn(req)}`, limit, windowSec);
const resetRateLimits = () => buckets.clear();

/* ---------- authentication ---------- */
async function loadSession(req) {
  const h = req.headers.authorization || '';
  const m = h.match(/^Bearer ([A-Za-z0-9_-]{20,100})$/);
  if (!m) return null;
  const { rows } = await db().query(
    `SELECT s.id AS session_id, s.expires_at, s.last_used_at, u.id, u.phone, u.name, u.email, u.role, u.status
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`, [sha256(m[1])]);
  const r = rows[0]; if (!r) return null;
  if (r.status === 'suspended') throw E.forbidden('This account is suspended. Contact support.', 'ACCOUNT_SUSPENDED');
  if (r.status !== 'active') return null;
  // sliding 30-day session: extend at most once an hour
  if (Date.now() - Date.parse(r.last_used_at) > 3600000) db().query(`UPDATE sessions SET last_used_at = now(), expires_at = now() + interval '30 days' WHERE id = $1`, [r.session_id]).catch(() => { });
  return r;
}
const auth = async req => { const u = await loadSession(req); if (!u) throw E.unauthenticated(); req.user = u; };
const optionalAuth = async req => { try { req.user = await loadSession(req); } catch (e) { req.user = null; } };
const role = (...roles) => async req => { if (!req.user || !roles.includes(req.user.role)) throw E.forbidden(); };

/* ---------- errors ---------- */
function handleError(req, res, err) {
  let e = err instanceof AppError ? err : fromPg(err);
  if (!e) {
    console.error(JSON.stringify({ level: 'error', requestId: req.id, path: req.url, message: err.message, code: err.code, stack: config.env === 'production' ? undefined : err.stack }));
    e = new AppError(500, 'INTERNAL', 'Something went wrong on our side. Try again.');
  }
  const headers = e.code === 'RATE_LIMITED' && e.details ? { 'Retry-After': String(e.details.retryAfterSec) } : {};
  send(res, e.status, { error: { code: e.code, message: e.message, details: e.details, requestId: req.id } }, headers);
}

function accessLog(req, res) {
  if (config.env === 'test') return;
  console.log(JSON.stringify({ t: new Date().toISOString(), id: req.id, m: req.method, p: req.url.split('?')[0], s: res.statusCode, ms: Date.now() - req.started, u: req.user ? req.user.id : undefined }));
}

module.exports = { context, securityHeaders, rateLimit, resetRateLimits, auth, optionalAuth, role, handleError, accessLog };
