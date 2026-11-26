'use strict';
/* Router, body parsing, responses. Built on node:http (no framework). */
const { E } = require('./errors');

const MAX_BODY = 64 * 1024;
function readJson(req) {
  return new Promise((resolve, reject) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return resolve({});
    const tooLarge = () => new (require('./errors').AppError)(413, 'BODY_TOO_LARGE', 'Request is too large.');
    if (+req.headers['content-length'] > MAX_BODY) { req.resume(); return reject(tooLarge()); } // drain, then answer 413 on a live socket
    let size = 0, over = false; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { over = true; chunks.length = 0; } else if (!over) chunks.push(c); });
    req.on('end', () => {
      if (over) return reject(tooLarge());
      const raw = Buffer.concat(chunks).toString('utf8'); req.rawBody = raw;
      if (!raw) return resolve({});
      const ct = req.headers['content-type'] || '';
      if (!ct.includes('application/json')) return reject(E.badRequest('Send JSON with Content-Type: application/json.', 'UNSUPPORTED_MEDIA_TYPE'));
      try { const v = JSON.parse(raw); if (v === null || typeof v !== 'object' || Array.isArray(v)) return reject(E.badRequest('Body must be a JSON object.')); resolve(v); }
      catch (e) { reject(E.badRequest('Body is not valid JSON.', 'INVALID_JSON')); }
    });
    req.on('error', reject);
  });
}

class Router {
  constructor() { this.routes = []; }
  add(method, pattern, ...handlers) {
    const keys = []; const re = new RegExp('^' + pattern.replace(/\/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, keys, handlers, pattern });
  }
  get(p, ...h) { this.add('GET', p, ...h); } post(p, ...h) { this.add('POST', p, ...h); } put(p, ...h) { this.add('PUT', p, ...h); }
  patch(p, ...h) { this.add('PATCH', p, ...h); } del(p, ...h) { this.add('DELETE', p, ...h); }
  match(method, path) {
    let pathHit = false;
    for (const r of this.routes) {
      const m = path.match(r.re); if (!m) continue; pathHit = true;
      if (r.method !== method) continue;
      const params = {}; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      return { route: r, params };
    }
    return { pathHit };
  }
}

function send(res, status, body, headers = {}) {
  const json = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(json);
}
const ok = (res, data, meta, status = 200) => send(res, status, meta ? { data, meta } : { data });

module.exports = { Router, readJson, send, ok };
