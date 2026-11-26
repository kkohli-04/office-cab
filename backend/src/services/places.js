'use strict';
const { db } = require('../db');
const { E } = require('../lib/errors');
const { one } = require('./core');
const { placeOut } = require('./users');

const OUTSIDE = ['mysuru', 'mysore', 'hosur', 'tumakuru', 'tumkur', 'devanahalli', 'airport', 'nelamangala', 'chennai', 'hyderabad', 'mumbai', 'pune', 'delhi', 'kolar', 'mandya', 'gurugram'];

/* live zone containing a point (haversine in SQL) */
async function zoneFor(c, lat, lng) {
  return one(await c.query(`SELECT id, name, city FROM service_zones WHERE status = 'live'
    AND 2 * 6371 * asin(sqrt(power(sin(radians(center_lat - $1) / 2), 2) + cos(radians($1)) * cos(radians(center_lat)) * power(sin(radians(center_lng - $2) / 2), 2))) <= radius_km
    ORDER BY radius_km LIMIT 1`, [lat, lng]));
}

async function search(q, limit = 8) {
  const term = q.trim().toLowerCase();
  const outside = OUTSIDE.find(o => term.includes(o));
  if (outside) return { results: [], outsideArea: outside.charAt(0).toUpperCase() + outside.slice(1) };
  const like = '%' + term.replace(/[\\%_]/g, m => '\\' + m) + '%';
  const { rows } = await db().query(`SELECT id, name, address, lat, lng, kind FROM catalog_places
     WHERE lower(name) LIKE $1 OR lower(address) LIKE $1 ORDER BY (lower(name) LIKE $2) DESC, name LIMIT $3`, [like, term.replace(/[\\%_]/g, m => '\\' + m) + '%', limit]);
  return { results: rows, outsideArea: null };
}

async function list(userId) { return (await db().query('SELECT * FROM user_places WHERE user_id = $1 ORDER BY kind', [userId])).rows.map(placeOut); }

async function setPlace(userId, kind, body) {
  const pool = db();
  let p = body;
  if (body.catalogPlaceId) {
    const cp = one(await pool.query('SELECT * FROM catalog_places WHERE id = $1', [body.catalogPlaceId]));
    if (!cp) throw E.notFound('Place');
    p = { name: cp.name, address: cp.address, lat: cp.lat, lng: cp.lng, catalogPlaceId: cp.id };
  } else if (p.lat === undefined || p.lng === undefined || !p.name || !p.address) {
    throw E.validation([{ field: 'catalogPlaceId', issue: 'pick a place, or send name, address, lat and lng' }]);
  }
  const zone = await zoneFor(pool, p.lat, p.lng);
  if (!zone) throw E.rule('OUT_OF_AREA', 'We don\'t serve this area yet. Join the waitlist and we\'ll text you when we open.');
  const other = one(await pool.query('SELECT lat, lng FROM user_places WHERE user_id = $1 AND kind = $2', [userId, kind === 'home' ? 'work' : 'home']));
  if (other && Math.abs(other.lat - p.lat) < 0.002 && Math.abs(other.lng - p.lng) < 0.002) throw E.rule('SAME_PLACE', 'Home and work can\'t be the same place.');
  const r = one(await pool.query(`INSERT INTO user_places (user_id, kind, name, address, lat, lng, catalog_place_id, zone_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (user_id, kind) DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address, lat = EXCLUDED.lat, lng = EXCLUDED.lng, catalog_place_id = EXCLUDED.catalog_place_id, zone_id = EXCLUDED.zone_id
    RETURNING *`, [userId, kind, p.name, p.address, p.lat, p.lng, p.catalogPlaceId || null, zone.id]));
  return placeOut(r);
}

async function joinWaitlist(user, { area, city }) {
  const r = await db().query(`INSERT INTO waitlist_entries (user_id, phone, area, city) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`, [user.id, user.phone, area, city || 'Bengaluru']);
  return { joined: true, alreadyOnList: r.rowCount === 0 };
}

async function zones() { return (await db().query('SELECT name, city, center_lat AS "centerLat", center_lng AS "centerLng", radius_km AS "radiusKm", status FROM service_zones ORDER BY status, city')).rows; }

async function catalog() {
  const { rows } = await db().query(`SELECT c.id, c.name, c.address, c.lat, c.lng, c.kind FROM catalog_places c ORDER BY c.kind, c.name`);
  return rows;
}

module.exports = { catalog, search, list, setPlace, joinWaitlist, zones, zoneFor };
