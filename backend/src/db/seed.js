'use strict';
/* Seed data. Reference data (service zones, address catalogue, holidays) is needed in every environment.
   Fleet and an ops login are development/test fixtures and are only inserted with --dev. All inserts are idempotent. */
const { db, closeDb } = require('./index');

const ZONES = [
  ['Bengaluru Central-East', 'Bengaluru', 12.935, 77.660, 15, 'live'],
  ['Hyderabad', 'Hyderabad', 17.385, 78.4867, 20, 'waitlist'],
  ['Pune', 'Pune', 18.5204, 73.8567, 20, 'waitlist'],
  ['Gurugram', 'Gurugram', 28.4595, 77.0266, 20, 'waitlist'],
  ['Chennai', 'Chennai', 13.0827, 80.2707, 20, 'waitlist'],
  ['Mumbai', 'Mumbai', 19.076, 72.8777, 25, 'waitlist']
];
// Same list the app ships with, so ids line up.
const PLACES = [
  ['home', 'HSR Layout', 'Flat 1204, 27th Main Rd, HSR Layout Sector 2', 12.911, 77.647, 'home'],
  ['work', 'Embassy TechVillage', 'Embassy TechVillage, Outer Ring Rd, Bellandur', 12.931, 77.692, 'office'],
  ['kor', 'Koramangala', '80 Feet Rd, Koramangala 4th Block', 12.935, 77.624, 'home'],
  ['ind', 'Indiranagar', '100 Feet Rd, HAL 2nd Stage, Indiranagar', 12.978, 77.640, 'home'],
  ['bel', 'Bellandur', 'Sarjapur–Marathahalli Rd, Bellandur', 12.926, 77.676, 'home'],
  ['mar', 'Marathahalli', 'Outer Ring Rd, Marathahalli', 12.956, 77.701, 'home'],
  ['sar', 'Sarjapur Road', 'Kaikondrahalli, Sarjapur Rd', 12.905, 77.690, 'home'],
  ['btm', 'BTM Layout', '16th Main Rd, BTM 2nd Stage', 12.916, 77.610, 'home'],
  ['jpn', 'JP Nagar', '24th Main Rd, JP Nagar 6th Phase', 12.906, 77.585, 'home'],
  ['jay', 'Jayanagar', '11th Main Rd, Jayanagar 4th Block', 12.925, 77.593, 'home'],
  ['hsr2', 'HSR Layout Sector 7', '19th Main Rd, HSR Layout Sector 7', 12.909, 77.636, 'home'],
  ['kad', 'Kadubeesanahalli', 'Panathur Rd, Kadubeesanahalli', 12.938, 77.699, 'home'],
  ['wfh', 'Whitefield', 'Varthur Rd, Whitefield', 12.969, 77.750, 'home'],
  ['heb', 'Hebbal', 'Hebbal Kempapura, Hebbal', 13.035, 77.597, 'home'],
  ['eco', 'RMZ Ecoworld', 'Sarjapur–Marathahalli Rd, Bellandur', 12.927, 77.682, 'office'],
  ['esp', 'Ecospace', 'Outer Ring Rd, Bellandur', 12.924, 77.684, 'office'],
  ['ptp', 'Prestige Tech Park', 'Kadubeesanahalli, Marathahalli', 12.940, 77.695, 'office'],
  ['bag', 'Bagmane Tech Park', 'CV Raman Nagar', 12.981, 77.660, 'office'],
  ['mny', 'Manyata Tech Park', 'Nagavara, Hebbal', 13.045, 77.621, 'office'],
  ['itpl', 'ITPL', 'Whitefield Main Rd, Whitefield', 12.986, 77.733, 'office'],
  ['ecp', 'Electronic City', 'Infosys Gate, Electronic City Phase 1', 12.845, 77.660, 'office'],
  ['wwk', 'WeWork Koramangala', '80 Feet Rd, Koramangala 6th Block', 12.937, 77.627, 'office'],
  ['ub', 'UB City', 'Vittal Mallya Rd, Ashok Nagar', 12.972, 77.596, 'office']
];
const HOLIDAYS = [['2026-12-25', 'Christmas'], ['2027-01-26', 'Republic Day']];

async function seed({ dev = false, opsPhone = process.env.OPS_PHONE, log = console.log } = {}) {
  const pool = db();
  for (const z of ZONES) await pool.query(`INSERT INTO service_zones (name, city, center_lat, center_lng, radius_km, status, launched_at) VALUES ($1,$2,$3,$4,$5,$6, CASE WHEN $6 = 'live' THEN now() END) ON CONFLICT (name) DO NOTHING`, z);
  for (const p of PLACES) await pool.query('INSERT INTO catalog_places (id, name, address, lat, lng, kind) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING', p);
  for (const h of HOLIDAYS) await pool.query('INSERT INTO holidays (holiday_date, name) VALUES ($1,$2) ON CONFLICT DO NOTHING', h);
  if (dev) {
    const cabs = [['Tata Tigor EV', 'White'], ['Tata Tigor EV', 'Blue'], ['MG ZS EV', 'Grey'], ['Tata Nexon EV', 'White']];
    for (let i = 0; i < 12; i++) {
      const [model, color] = cabs[i % cabs.length];
      await pool.query(`INSERT INTO vehicles (type, model, color, plate, seats) VALUES ('cab',$1,$2,$3,4) ON CONFLICT (plate) DO NOTHING`, [model, color, `KA 03 AB ${4800 + i}`]);
      await pool.query(`INSERT INTO drivers (name, phone, rating) VALUES ($1,$2,$3) ON CONFLICT (phone) DO NOTHING`, [['Ravi', 'Suresh', 'Imran', 'Prakash', 'Anil', 'Venkatesh', 'Rahul', 'Kiran', 'Naveen', 'Arun', 'Shiva', 'Mohan'][i], `90000000${String(10 + i).padStart(2, '0')}`, 4.8]);
    }
    for (let i = 0; i < 6; i++) {
      await pool.query(`INSERT INTO vehicles (type, model, color, plate, seats) VALUES ('auto','Piaggio Ape E-City','Green',$1,3) ON CONFLICT (plate) DO NOTHING`, [`KA 51 C ${7700 + i}`]);
      await pool.query(`INSERT INTO drivers (name, phone, rating) VALUES ($1,$2,4.85) ON CONFLICT (phone) DO NOTHING`, [['Manju', 'Raju', 'Basava', 'Gopal', 'Lokesh', 'Ramesh'][i], `90000001${String(10 + i).padStart(2, '0')}`]);
    }
    if (opsPhone) await pool.query(`INSERT INTO users (phone, name, role, terms_accepted_at) VALUES ($1, 'Ops Desk', 'ops', now()) ON CONFLICT DO NOTHING`, [opsPhone]);
  }
  log(`seeded ${ZONES.length} zones, ${PLACES.length} places, ${HOLIDAYS.length} holidays${dev ? ', dev fleet' : ''}`);
}
module.exports = { seed, PLACES };

if (require.main === module) seed({ dev: process.argv.includes('--dev') }).then(closeDb).catch(e => { console.error(e.message); process.exit(1); });
