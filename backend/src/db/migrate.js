'use strict';
/* Forward-only migrations: migrations/NNN_name.sql applied in order, each in its own transaction,
   recorded in schema_migrations with a checksum so an edited, already-applied file is caught.
   An advisory lock stops two app instances migrating at once. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db } = require('./index');

const DIR = path.join(__dirname, '..', '..', 'migrations');
const LOCK_ID = 7342001;

async function migrate({ log = console.log } = {}) {
  const pool = db();
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, checksum char(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
  const files = fs.readdirSync(DIR).filter(f => /^\d{3}_.+\.sql$/.test(f)).sort();
  const applied = new Map((await pool.query('SELECT version, checksum FROM schema_migrations')).rows.map(r => [r.version, r.checksum]));
  const done = [];
  for (const f of files) {
    const sql = fs.readFileSync(path.join(DIR, f), 'utf8');
    const sum = crypto.createHash('sha256').update(sql).digest('hex');
    if (applied.has(f)) {
      if (applied.get(f) !== sum) throw new Error(`Migration ${f} was changed after it was applied. Add a new migration instead.`);
      continue;
    }
    await pool.tx(async c => {
      await c.query('SELECT pg_advisory_xact_lock($1)', [LOCK_ID]);
      const again = await c.query('SELECT 1 FROM schema_migrations WHERE version = $1', [f]);
      if (again.rows.length) return;
      // simple-protocol path: a migration file may hold many statements
      await c.query('SET LOCAL lock_timeout = \'10s\'');
      await c.simple(sql);
      await c.query('INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)', [f, sum]);
    });
    done.push(f); log(`applied ${f}`);
  }
  if (!done.length) log('database is up to date');
  return done;
}

async function reset() {
  // development/test only: drop everything in the public schema
  const pool = db();
  await pool.simple('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
}

module.exports = { migrate, reset };

if (require.main === module) {
  const { closeDb } = require('./index');
  const doReset = process.argv.includes('--reset');
  (async () => {
    if (doReset) { if (require('../config').config.env === 'production') throw new Error('Refusing to reset a production database.'); await reset(); console.log('schema dropped'); }
    await migrate();
  })().then(() => closeDb()).catch(e => { console.error(e.message); process.exit(1); });
}
