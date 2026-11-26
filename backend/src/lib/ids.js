'use strict';
const crypto = require('node:crypto');
const { config } = require('../config');
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const code = (prefix, n = 6) => { const b = crypto.randomBytes(n); let s = ''; for (let i = 0; i < n; i++) s += ALPH[b[i] % ALPH.length]; return `${prefix}-${s}`; };
const pin = () => String(crypto.randomInt(0, 10000)).padStart(4, '0');
const otpCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const token = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
const otpHash = (challengeId, codeStr) => crypto.createHmac('sha256', config.otpPepper).update(`${challengeId}:${codeStr}`).digest('hex');
const safeEqual = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
module.exports = { code, pin, otpCode, token, sha256, otpHash, safeEqual };
