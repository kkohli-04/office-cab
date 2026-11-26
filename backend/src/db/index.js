'use strict';
const { Pool } = require('./pg');
const { config } = require('../config');
let pool = null;
function db() { if (!pool) pool = new Pool(config.db); return pool; }
async function closeDb() { if (pool) { await pool.end(); pool = null; } }
module.exports = { db, closeDb };
