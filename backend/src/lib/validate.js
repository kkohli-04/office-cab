'use strict';
/* Small declarative validator. Each field: { type, required, min, max, pattern, enum, items, of, trim, nullable }.
   Returns a clean object containing only declared fields; throws VALIDATION_FAILED listing every problem. */
const { E } = require('./errors');

const PHONE = /^[6-9]\d{9}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function checkValue(v, r, path, errs) {
  if (v === undefined || v === null || v === '') {
    if (r.required) errs.push({ field: path, issue: 'required' });
    return r.nullable && v === null ? null : undefined;
  }
  switch (r.type) {
    case 'string': case 'phone': case 'email': case 'date': case 'uuid': {
      if (typeof v !== 'string') { errs.push({ field: path, issue: 'must be text' }); return; }
      let s = r.trim === false ? v : v.trim();
      if (r.type === 'phone') s = s.replace(/[\s-]/g, '').replace(/^(\+91|91)(?=\d{10}$)/, '');
      if (r.type === 'phone' && !PHONE.test(s)) { errs.push({ field: path, issue: 'must be a 10-digit Indian mobile number' }); return; }
      if (r.type === 'email' && !EMAIL.test(s)) { errs.push({ field: path, issue: 'must be a valid email' }); return; }
      if (r.type === 'date') { if (!DATE.test(s) || Number.isNaN(Date.parse(s + 'T00:00:00Z'))) { errs.push({ field: path, issue: 'must be a date YYYY-MM-DD' }); return; } }
      if (r.type === 'uuid' && !UUID.test(s)) { errs.push({ field: path, issue: 'must be an id' }); return; }
      if (r.min !== undefined && s.length < r.min) { errs.push({ field: path, issue: `must be at least ${r.min} characters` }); return; }
      if (r.max !== undefined && s.length > r.max) { errs.push({ field: path, issue: `must be at most ${r.max} characters` }); return; }
      if (r.pattern && !r.pattern.test(s)) { errs.push({ field: path, issue: r.patternMsg || 'has the wrong format' }); return; }
      if (r.enum && !r.enum.includes(s)) { errs.push({ field: path, issue: `must be one of: ${r.enum.join(', ')}` }); return; }
      if (r.type === 'email') s = s.toLowerCase();
      return s;
    }
    case 'int': case 'number': {
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
      if (typeof n !== 'number' || Number.isNaN(n) || (r.type === 'int' && !Number.isInteger(n))) { errs.push({ field: path, issue: r.type === 'int' ? 'must be a whole number' : 'must be a number' }); return; }
      if (r.min !== undefined && n < r.min) { errs.push({ field: path, issue: `must be ≥ ${r.min}` }); return; }
      if (r.max !== undefined && n > r.max) { errs.push({ field: path, issue: `must be ≤ ${r.max}` }); return; }
      if (r.enum && !r.enum.includes(n)) { errs.push({ field: path, issue: `must be one of: ${r.enum.join(', ')}` }); return; }
      return n;
    }
    case 'bool':
      if (typeof v !== 'boolean') { errs.push({ field: path, issue: 'must be true or false' }); return; }
      return v;
    case 'array': {
      if (!Array.isArray(v)) { errs.push({ field: path, issue: 'must be a list' }); return; }
      if (r.min !== undefined && v.length < r.min) { errs.push({ field: path, issue: `needs at least ${r.min} items` }); return; }
      if (r.max !== undefined && v.length > r.max) { errs.push({ field: path, issue: `allows at most ${r.max} items` }); return; }
      return v.map((x, i) => checkValue(x, r.items, `${path}[${i}]`, errs));
    }
    case 'object': {
      if (typeof v !== 'object' || Array.isArray(v)) { errs.push({ field: path, issue: 'must be an object' }); return; }
      return shape(v, r.of, errs, path + '.');
    }
    default: throw new Error('Unknown rule type ' + r.type);
  }
}
function shape(obj, rules, errs, prefix = '') {
  const out = {};
  for (const [k, r] of Object.entries(rules)) { const v = checkValue(obj[k], r, prefix + k, errs); if (v !== undefined) out[k] = v; }
  return out;
}
function validate(obj, rules) {
  const errs = []; const out = shape(obj || {}, rules, errs);
  if (errs.length) throw E.validation(errs);
  return out;
}
module.exports = { validate, PHONE, UUID };
