'use strict';
/* PRD AUTH-01/02: mobile number + 6-digit code. No passwords exist in this product, so there is
   nothing to hash, reset or recover: the phone number is the identity and the OTP is the proof. */
const crypto = require('node:crypto');
const { db } = require('../db');
const { config } = require('../config');
const { E } = require('../lib/errors');
const ids = require('../lib/ids');
const { sms } = require('../integrations');
const { one } = require('./core');

const OTP_TTL_MIN = 10, RESEND_SEC = 30, MAX_PER_HOUR = 5, MAX_TRIES = 3, LOCK_MIN = 15, SESSION_DAYS = 30;

async function activeLock(c, phone) {
  const l = one(await c.query('SELECT locked_until FROM phone_lockouts WHERE phone = $1 AND locked_until > now()', [phone]));
  return l ? l.locked_until : null;
}

async function requestOtp({ phone, purpose, user, ip }) {
  const pool = db();
  const lockedUntil = await activeLock(pool, phone);
  if (lockedUntil) throw E.locked('Too many wrong codes for this number. Try again later.', { lockedUntil });
  if (purpose === 'change_phone') {
    if (!user) throw E.unauthenticated();
    if (user.phone === phone) throw E.rule('SAME_PHONE', 'That\'s already your number.');
    const taken = one(await pool.query(`SELECT 1 FROM users WHERE phone = $1 AND status <> 'deleted'`, [phone]));
    if (taken) throw E.conflict('PHONE_IN_USE', 'This number has its own Bloop account. Use a different number.');
  }
  const recent = (await pool.query(`SELECT created_at FROM otp_challenges WHERE phone = $1 AND created_at > now() - interval '1 hour' ORDER BY created_at DESC`, [phone])).rows;
  if (recent.length) {
    const wait = RESEND_SEC - Math.floor((Date.now() - Date.parse(recent[0].created_at)) / 1000);
    if (wait > 0) throw E.rateLimited(wait);
  }
  if (recent.length >= MAX_PER_HOUR) throw E.rateLimited(3600 - Math.floor((Date.now() - Date.parse(recent[recent.length - 1].created_at)) / 1000));

  const id = crypto.randomUUID(); const code = ids.otpCode();
  const row = one(await pool.query(`INSERT INTO otp_challenges (id, phone, purpose, user_id, code_hash, expires_at, created_ip)
    VALUES ($1,$2,$3,$4,$5, now() + make_interval(mins => $6), $7) RETURNING expires_at`,
    [id, phone, purpose, purpose === 'change_phone' ? user.id : null, ids.otpHash(id, code), OTP_TTL_MIN, ip || null]));
  try { await sms.send(phone, `${code} is your Bloop code. It expires in ${OTP_TTL_MIN} minutes. Don't share it.`, { templateVars: { otp: code } }); }
  catch (e) { await pool.query('DELETE FROM otp_challenges WHERE id = $1', [id]); throw e; }
  const out = { challengeId: id, expiresAt: row.expires_at, resendAfterSec: RESEND_SEC };
  // Local development only: lets the web prototype show the code that the console "SMS" printed.
  if (config.exposeDevOtp && config.sms.provider === 'console' && config.env !== 'production') out.devCode = code;
  return out;
}

async function createSession(c, userId, { ip, userAgent }) {
  const token = ids.token(32);
  const s = one(await c.query(`INSERT INTO sessions (user_id, token_hash, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4, now() + make_interval(days => $5)) RETURNING expires_at`,
    [userId, ids.sha256(token), ip || null, (userAgent || '').slice(0, 200), SESSION_DAYS]));
  return { token, expiresAt: s.expires_at };
}

async function verifyOtp({ challengeId, code, user, ip, userAgent }) {
  const outcome = await db().tx(async c => {
    const ch = one(await c.query('SELECT * FROM otp_challenges WHERE id = $1 FOR UPDATE', [challengeId]));
    if (!ch) return { err: E.gone('OTP_EXPIRED', 'This code has expired. Get a new one.') };
    if (ch.consumed_at) return { err: E.gone('OTP_USED', 'This code was already used. Get a new one.') };
    const lockedUntil = await activeLock(c, ch.phone);
    if (lockedUntil) return { err: E.locked('Too many wrong codes for this number. Try again later.', { lockedUntil }) };
    if (Date.parse(ch.expires_at) <= Date.now()) return { err: E.gone('OTP_EXPIRED', 'This code has expired. Get a new one.') };
    if (!ids.safeEqual(ids.otpHash(ch.id, code), ch.code_hash)) {
      const attempts = ch.attempts + 1;
      await c.query('UPDATE otp_challenges SET attempts = $2 WHERE id = $1', [ch.id, attempts]);
      if (attempts >= MAX_TRIES) {
        const l = one(await c.query(`INSERT INTO phone_lockouts (phone, locked_until) VALUES ($1, now() + make_interval(mins => $2))
          ON CONFLICT (phone) DO UPDATE SET locked_until = EXCLUDED.locked_until, created_at = now() RETURNING locked_until`, [ch.phone, LOCK_MIN]));
        await c.query('UPDATE otp_challenges SET consumed_at = now() WHERE phone = $1 AND consumed_at IS NULL', [ch.phone]);
        return { err: E.locked('Too many wrong codes. Sign-in is paused for 15 minutes.', { lockedUntil: l.locked_until }) };
      }
      return { err: Object.assign(E.unauthenticated('That code isn\'t right.'), { code: 'OTP_INVALID', details: { triesLeft: MAX_TRIES - attempts } }) };
    }
    await c.query('UPDATE otp_challenges SET consumed_at = now() WHERE id = $1', [ch.id]);

    if (ch.purpose === 'change_phone') {
      if (!user || user.id !== ch.user_id) return { err: E.forbidden() };
      const taken = one(await c.query(`SELECT 1 FROM users WHERE phone = $1 AND status <> 'deleted' AND id <> $2`, [ch.phone, user.id]));
      if (taken) return { err: E.conflict('PHONE_IN_USE', 'This number has its own Bloop account. Use a different number.') };
      await c.query('UPDATE users SET phone = $2 WHERE id = $1', [user.id, ch.phone]);
      return { changed: true, phone: ch.phone };
    }
    let u = one(await c.query(`SELECT * FROM users WHERE phone = $1 AND status <> 'deleted'`, [ch.phone]));
    let isNew = false;
    if (!u) {
      u = one(await c.query('INSERT INTO users (phone) VALUES ($1) RETURNING *', [ch.phone]));
      await c.query('INSERT INTO user_preferences (user_id) VALUES ($1)', [u.id]);
      isNew = true;
    }
    if (u.status === 'suspended') return { err: E.forbidden('This account is suspended. Contact support.', 'ACCOUNT_SUSPENDED') };
    const s = await createSession(c, u.id, { ip, userAgent });
    return { session: s, user: u, isNew };
  });
  if (outcome.err) throw outcome.err;
  if (outcome.changed) return { phone: outcome.phone };
  const u = outcome.user;
  return { token: outcome.session.token, expiresAt: outcome.session.expiresAt, needsProfile: !u.name || !u.terms_accepted_at, isNewUser: outcome.isNew,
    user: { id: u.id, phone: u.phone, name: u.name, email: u.email, role: u.role } };
}

async function logout(sessionId) { await db().query('UPDATE sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [sessionId]); }

module.exports = { requestOtp, verifyOtp, logout, createSession };
