'use strict';
/* One error type for every expected failure; the error middleware turns it into JSON. */
class AppError extends Error {
  constructor(status, code, message, details) { super(message); this.status = status; this.code = code; this.details = details; }
}
const E = {
  validation: (details, msg = 'Some fields are missing or invalid.') => new AppError(400, 'VALIDATION_FAILED', msg, details),
  badRequest: (msg, code = 'BAD_REQUEST') => new AppError(400, code, msg),
  unauthenticated: (msg = 'Sign in to continue.') => new AppError(401, 'UNAUTHENTICATED', msg),
  forbidden: (msg = 'You can\'t do that.', code = 'FORBIDDEN') => new AppError(403, code, msg),
  notFound: (what = 'Item') => new AppError(404, 'NOT_FOUND', `${what} not found.`),
  conflict: (code, msg, details) => new AppError(409, code, msg, details),
  gone: (code, msg) => new AppError(410, code, msg),
  rule: (code, msg, details) => new AppError(422, code, msg, details),
  locked: (msg, details) => new AppError(423, 'PHONE_LOCKED', msg, details),
  rateLimited: (retryAfterSec) => new AppError(429, 'RATE_LIMITED', 'Too many requests. Try again shortly.', { retryAfterSec }),
  notConfigured: (what) => new AppError(503, 'INTEGRATION_NOT_CONFIGURED', `${what} isn't set up on this server yet.`),
  upstream: (what, msg) => new AppError(502, 'UPSTREAM_FAILED', msg || `${what} didn't respond. Try again.`)
};
/* Map Postgres constraint violations to user-safe errors. */
function fromPg(e) {
  if (!e || !e.code) return null;
  if (e.code === '23505' && e.constraint === 'payments_idem_uq') return E.conflict('IDEMPOTENCY_IN_PROGRESS', 'This request is already being processed. Try again in a moment.');
  if (e.code === '23505') return E.conflict('DUPLICATE', 'This already exists.', { constraint: e.constraint });
  if (e.code === '23514' || e.code === '22P02' || e.code === '22001' || e.code === '22007' || e.code === '22008') return E.validation({ constraint: e.constraint || null }, 'A value is outside what\'s allowed.');
  if (e.code === '23503') return E.conflict('REFERENCE', 'This refers to something that no longer exists.', { constraint: e.constraint });
  return null;
}
module.exports = { AppError, E, fromPg };
