'use strict';
/*
 * Minimal PostgreSQL client (wire protocol v3) with a connection pool.
 * Written in-house because this project has no third-party dependencies.
 * Interface mirrors node-postgres: pool.query(text, params) -> { rows, rowCount }.
 * Supports: SCRAM-SHA-256 / md5 / cleartext / trust auth, extended-query protocol
 * with $1..$n text parameters (no SQL string building), simple query for migrations,
 * transactions on a dedicated connection, typed result parsing.
 */
const net = require('node:net');
const crypto = require('node:crypto');

class PgError extends Error {
  constructor(fields) {
    super(fields.M || 'PostgreSQL error');
    this.name = 'PgError';
    this.code = fields.C; this.detail = fields.D; this.constraint = fields.n; this.table = fields.t; this.column = fields.c; this.severity = fields.S;
  }
}

/* ---------- value parsing by type OID ---------- */
const parseArray = (s, conv) => {
  if (s === '{}') return [];
  return s.slice(1, -1).split(',').map(x => (x === 'NULL' ? null : conv(x.replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1'))));
};
const PARSERS = {
  16: v => v === 't',
  20: v => { const n = Number(v); return Number.isSafeInteger(n) ? n : v; },
  21: Number, 23: Number, 26: Number, 700: Number, 701: Number,
  1700: Number,
  114: JSON.parse, 3802: JSON.parse,
  1082: v => v,                                  // date -> 'YYYY-MM-DD'
  1114: v => new Date(v + 'Z').toISOString(),
  1184: v => new Date(v.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')).toISOString(),
  1005: v => parseArray(v, Number), 1007: v => parseArray(v, Number), 1016: v => parseArray(v, Number),
  1009: v => parseArray(v, String), 1015: v => parseArray(v, String),
  869: v => v                                    // inet
};

function serialize(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return v ? 't' : 'f';
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return '{' + v.map(x => (x === null ? 'NULL' : typeof x === 'number' ? String(x) : '"' + String(x).replace(/["\\]/g, '\\$&') + '"')).join(',') + '}';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/* ---------- message builder ---------- */
class Writer {
  constructor() { this.parts = []; this.len = 0; }
  byte(c) { const b = Buffer.from([typeof c === 'string' ? c.charCodeAt(0) : c]); this.parts.push(b); this.len += 1; return this; }
  int16(n) { const b = Buffer.alloc(2); b.writeInt16BE(n); this.parts.push(b); this.len += 2; return this; }
  int32(n) { const b = Buffer.alloc(4); b.writeInt32BE(n); this.parts.push(b); this.len += 4; return this; }
  cstr(s) { const b = Buffer.from(s + '\0', 'utf8'); this.parts.push(b); this.len += b.length; return this; }
  bytes(b) { this.parts.push(b); this.len += b.length; return this; }
  msg(type) { const body = Buffer.concat(this.parts); const head = Buffer.alloc(type ? 5 : 4); if (type) { head[0] = type.charCodeAt(0); head.writeInt32BE(body.length + 4, 1); } else head.writeInt32BE(body.length + 4, 0); return Buffer.concat([head, body]); }
}

/* ---------- one connection ---------- */
class Connection {
  constructor(cfg) { this.cfg = cfg; this.buf = Buffer.alloc(0); this.waiters = []; this.queue = []; this.dead = false; }

  connect() {
    return new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: this.cfg.host, port: this.cfg.port });
      this.sock = sock;
      sock.setNoDelay(true);
      let settled = false;
      const fail = e => { this.dead = true; if (!settled) { settled = true; reject(e); } this._failAll(e); };
      sock.on('error', fail);
      sock.on('close', () => { this.dead = true; this._failAll(new Error('Connection closed')); });
      sock.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this._drain(); });
      sock.on('connect', async () => {
        try {
          const w = new Writer().int32(196608).cstr('user').cstr(this.cfg.user).cstr('database').cstr(this.cfg.database).cstr('client_encoding').cstr('UTF8').cstr('TimeZone').cstr('UTC');
          w.byte(0); sock.write(w.msg(null));
          await this._auth();
          settled = true; resolve(this);
        } catch (e) { fail(e); }
      });
    });
  }

  _failAll(e) { const ws = this.waiters; this.waiters = []; ws.forEach(w => w.reject(e)); }
  _drain() {
    while (this.buf.length >= 5) {
      const len = this.buf.readInt32BE(1);
      if (this.buf.length < len + 1) return;
      const type = String.fromCharCode(this.buf[0]); const body = this.buf.subarray(5, len + 1);
      this.buf = this.buf.subarray(len + 1);
      if (type === 'N' || type === 'S' || type === 'K' || type === 'A') continue; // notices, params, key data, notifications
      const w = this.waiters[0];
      if (w) w.onMsg(type, body); else this.queue.push([type, body]);
    }
  }
  _next() {
    return new Promise((resolve, reject) => {
      if (this.queue.length) return resolve(this.queue.shift());
      if (this.dead) return reject(new Error('Connection closed'));
      const w = { onMsg: (t, b) => { this.waiters.shift(); resolve([t, b]); }, reject };
      this.waiters.push(w);
    });
  }
  static fields(body) { const f = {}; let i = 0; while (i < body.length && body[i] !== 0) { const k = String.fromCharCode(body[i]); const end = body.indexOf(0, i + 1); f[k] = body.toString('utf8', i + 1, end); i = end + 1; } return f; }

  async _auth() {
    let scram = null;
    for (;;) {
      const [t, b] = await this._next();
      if (t === 'E') throw new PgError(Connection.fields(b));
      if (t === 'Z') return;
      if (t !== 'R') continue;
      const code = b.readInt32BE(0);
      if (code === 0) continue;
      if (code === 3) { this.sock.write(new Writer().cstr(this.cfg.password || '').msg('p')); continue; }
      if (code === 5) {
        const salt = b.subarray(4, 8);
        const inner = crypto.createHash('md5').update((this.cfg.password || '') + this.cfg.user).digest('hex');
        const outer = 'md5' + crypto.createHash('md5').update(Buffer.concat([Buffer.from(inner), salt])).digest('hex');
        this.sock.write(new Writer().cstr(outer).msg('p')); continue;
      }
      if (code === 10) {
        const nonce = crypto.randomBytes(18).toString('base64');
        const first = `n=*,r=${nonce}`; scram = { nonce, first };
        const payload = Buffer.from('n,,' + first);
        this.sock.write(new Writer().cstr('SCRAM-SHA-256').int32(payload.length).bytes(payload).msg('p')); continue;
      }
      if (code === 11) {
        const s = b.subarray(4).toString('utf8'); const a = Object.fromEntries(s.split(',').map(x => [x[0], x.slice(2)]));
        if (!a.r.startsWith(scram.nonce)) throw new Error('SCRAM nonce mismatch');
        const salted = crypto.pbkdf2Sync(this.cfg.password || '', Buffer.from(a.s, 'base64'), Number(a.i), 32, 'sha256');
        const clientKey = crypto.createHmac('sha256', salted).update('Client Key').digest();
        const storedKey = crypto.createHash('sha256').update(clientKey).digest();
        const without = `c=biws,r=${a.r}`; const authMsg = `${scram.first},${s},${without}`;
        const sig = crypto.createHmac('sha256', storedKey).update(authMsg).digest();
        const proof = Buffer.from(clientKey.map((x, i) => x ^ sig[i])).toString('base64');
        const serverKey = crypto.createHmac('sha256', salted).update('Server Key').digest();
        scram.serverSig = crypto.createHmac('sha256', serverKey).update(authMsg).digest('base64');
        this.sock.write(new Writer().bytes(Buffer.from(`${without},p=${proof}`)).msg('p')); continue;
      }
      if (code === 12) {
        const v = b.subarray(4).toString('utf8').replace(/^v=/, '');
        if (v !== scram.serverSig) throw new Error('SCRAM server signature mismatch');
        continue;
      }
      throw new Error(`Unsupported auth method ${code}`);
    }
  }

  /* extended query: one statement, $n params */
  async query(text, params = []) {
    const w = [];
    w.push(new Writer().cstr('').cstr(text).int16(0).msg('P'));
    const bind = new Writer().cstr('').cstr('').int16(0).int16(params.length);
    for (const p of params) { const s = serialize(p); if (s === null) bind.int32(-1); else { const bb = Buffer.from(s, 'utf8'); bind.int32(bb.length).bytes(bb); } }
    bind.int16(0); w.push(bind.msg('B'));
    w.push(new Writer().byte('P').cstr('').msg('D'));
    w.push(new Writer().cstr('').int32(0).msg('E'));
    w.push(new Writer().msg('S'));
    this.sock.write(Buffer.concat(w));
    return this._collect();
  }
  /* simple query: may contain many statements (migrations) */
  async simple(text) { this.sock.write(new Writer().cstr(text).msg('Q')); return this._collect(); }

  async _collect() {
    let cols = null; const rows = []; let rowCount = 0; let err = null;
    for (;;) {
      const [t, b] = await this._next();
      if (t === 'T') {
        const n = b.readInt16BE(0); let i = 2; cols = [];
        for (let k = 0; k < n; k++) { const end = b.indexOf(0, i); const name = b.toString('utf8', i, end); i = end + 1; const oid = b.readInt32BE(i + 6); i += 18; cols.push({ name, oid }); }
      } else if (t === 'D') {
        const n = b.readInt16BE(0); let i = 2; const row = {};
        for (let k = 0; k < n; k++) { const len = b.readInt32BE(i); i += 4; if (len === -1) { row[cols[k].name] = null; continue; } const s = b.toString('utf8', i, i + len); i += len; const p = PARSERS[cols[k].oid]; row[cols[k].name] = p ? p(s) : s; }
        rows.push(row);
      } else if (t === 'C') {
        const tag = b.toString('utf8', 0, b.length - 1); const m = tag.match(/(\d+)$/); rowCount = m ? Number(m[1]) : 0;
      } else if (t === 'E') { err = new PgError(Connection.fields(b)); }
      else if (t === 'Z') { if (err) throw err; return { rows, rowCount }; }
    }
  }
  end() { try { this.sock.write(new Writer().msg('X')); this.sock.end(); } catch (e) { /* already closed */ } }
}

/* ---------- pool ---------- */
class Pool {
  constructor(cfg) { this.cfg = { max: 10, ...cfg }; this.idle = []; this.all = new Set(); this.waiting = []; }
  async _acquire() {
    while (this.idle.length) { const c = this.idle.pop(); if (!c.dead) return c; this.all.delete(c); }
    if (this.all.size < this.cfg.max) { const c = new Connection(this.cfg); this.all.add(c); try { await c.connect(); } catch (e) { this.all.delete(c); throw e; } return c; }
    return new Promise((resolve, reject) => this.waiting.push({ resolve, reject }));
  }
  _release(c) {
    if (c.dead) { this.all.delete(c); const w = this.waiting.shift(); if (w) this._acquire().then(w.resolve, w.reject); return; }
    const w = this.waiting.shift(); if (w) w.resolve(c); else this.idle.push(c);
  }
  async query(text, params) { const c = await this._acquire(); try { return await c.query(text, params); } finally { this._release(c); } }
  async simple(text) { const c = await this._acquire(); try { return await c.simple(text); } finally { this._release(c); } }
  /* run fn(client) inside BEGIN/COMMIT; rolls back on throw. Retries once on serialization failure / deadlock. */
  async tx(fn, { retries = 1 } = {}) {
    for (let attempt = 0; ; attempt++) {
      const c = await this._acquire();
      try {
        await c.query('BEGIN');
        const client = { query: (t, p) => c.query(t, p), simple: t => c.simple(t) };
        const out = await fn(client);
        await c.query('COMMIT');
        return out;
      } catch (e) {
        try { await c.query('ROLLBACK'); } catch (_) { /* connection may be gone */ }
        if (attempt < retries && (e.code === '40001' || e.code === '40P01')) continue;
        throw e;
      } finally { this._release(c); }
    }
  }
  async end() { for (const c of this.all) c.end(); this.all.clear(); this.idle = []; }
}

module.exports = { Pool, PgError };
