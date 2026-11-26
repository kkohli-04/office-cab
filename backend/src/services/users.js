'use strict';
const { db } = require('../db');
const { E } = require('../lib/errors');
const { one, walletBalance, ACTIVE_RIDE } = require('./core');

const prefsOut = p => p && ({ notifyReminder: p.notify_reminder, notifyWeekly: p.notify_weekly, notifyOffers: p.notify_offers, pushPermission: p.push_permission, locationPermission: p.location_permission, autoRenew: p.auto_renew });
const placeOut = p => ({ id: p.id, kind: p.kind, name: p.name, address: p.address, lat: p.lat, lng: p.lng, catalogPlaceId: p.catalog_place_id });
const contactOut = c => c && ({ name: c.name, phone: c.phone, relation: c.relation });

async function me(userId) {
  const pool = db();
  const u = one(await pool.query('SELECT id, phone, name, email, role, status, terms_accepted_at, created_at FROM users WHERE id = $1', [userId]));
  const [prefs, contact, places, wallet] = await Promise.all([
    pool.query('SELECT * FROM user_preferences WHERE user_id = $1', [userId]).then(one),
    pool.query('SELECT * FROM emergency_contacts WHERE user_id = $1', [userId]).then(one),
    pool.query('SELECT * FROM user_places WHERE user_id = $1 ORDER BY kind', [userId]).then(r => r.rows),
    walletBalance(pool, userId)
  ]);
  return { id: u.id, phone: u.phone, name: u.name, email: u.email, role: u.role, termsAcceptedAt: u.terms_accepted_at, memberSince: u.created_at,
    needsProfile: !u.name || !u.terms_accepted_at, preferences: prefsOut(prefs), emergencyContact: contactOut(contact), places: places.map(placeOut), walletPaise: wallet };
}

async function updateProfile(userId, { name, email, acceptTerms }) {
  const pool = db();
  const u = one(await pool.query('SELECT terms_accepted_at FROM users WHERE id = $1', [userId]));
  if (!u.terms_accepted_at && acceptTerms !== true) throw E.rule('TERMS_REQUIRED', 'Please agree to the Terms and Privacy policy to continue.');
  const sets = []; const vals = [userId];
  if (name !== undefined) { vals.push(name); sets.push(`name = $${vals.length}`); }
  if (email !== undefined) { vals.push(email || null); sets.push(`email = $${vals.length}`); }
  if (acceptTerms === true && !u.terms_accepted_at) sets.push('terms_accepted_at = now()');
  if (sets.length) await pool.query(`UPDATE users SET ${sets.join(', ')} WHERE id = $1`, vals);
  return me(userId);
}

async function updatePreferences(userId, p) {
  const map = { notifyReminder: 'notify_reminder', notifyWeekly: 'notify_weekly', notifyOffers: 'notify_offers', pushPermission: 'push_permission', locationPermission: 'location_permission', autoRenew: 'auto_renew' };
  const sets = []; const vals = [userId];
  for (const [k, col] of Object.entries(map)) if (p[k] !== undefined) { vals.push(p[k]); sets.push(`${col} = $${vals.length}`); }
  await db().query('INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [userId]);
  if (sets.length) await db().query(`UPDATE user_preferences SET ${sets.join(', ')} WHERE user_id = $1`, vals);
  if (p.autoRenew !== undefined) await db().query(`UPDATE subscriptions SET auto_renew = $2 WHERE user_id = $1 AND status = 'active'`, [userId, p.autoRenew]);
  return prefsOut(one(await db().query('SELECT * FROM user_preferences WHERE user_id = $1', [userId])));
}

async function setEmergencyContact(user, { name, phone, relation }) {
  if (phone === user.phone) throw E.rule('OWN_NUMBER', 'This is your own number. Add someone else.');
  const r = one(await db().query(`INSERT INTO emergency_contacts (user_id, name, phone, relation) VALUES ($1,$2,$3,$4)
    ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name, phone = EXCLUDED.phone, relation = EXCLUDED.relation RETURNING *`, [user.id, name, phone, relation || null]));
  return contactOut(r);
}
async function removeEmergencyContact(userId) {
  const r = await db().query('DELETE FROM emergency_contacts WHERE user_id = $1', [userId]);
  if (!r.rowCount) throw E.notFound('Emergency contact');
}

async function exportData(userId) {
  const pool = db(); const q = (sql) => pool.query(sql, [userId]).then(r => r.rows);
  return {
    exportedAt: new Date().toISOString(),
    profile: await me(userId),
    subscriptions: await q('SELECT code, status, mode, pattern, min_days, plan_length, from_snapshot, to_snapshot, distance_km, per_ride_paise, rides_total, total_paise, start_date, end_date, auto_renew, created_at, cancelled_at FROM subscriptions WHERE user_id = $1 ORDER BY created_at'),
    rides: await q('SELECT service_date, direction, origin, status, pickup_at, price_paise, skip_refund FROM rides WHERE user_id = $1 ORDER BY service_date, direction'),
    payments: await q('SELECT receipt_no, purpose, description, amount_paise, wallet_paise, method_type, status, created_at, paid_at FROM payments WHERE user_id = $1 ORDER BY created_at'),
    refunds: await q('SELECT reason, amount_paise, status, created_at, processed_at FROM refunds WHERE user_id = $1 ORDER BY created_at'),
    wallet: await q('SELECT amount_paise, balance_after_paise, kind, description, created_at FROM wallet_transactions WHERE user_id = $1 ORDER BY id'),
    supportTickets: await q('SELECT ticket_no, type, description, status, created_at FROM support_tickets WHERE user_id = $1 ORDER BY created_at'),
    messages: await q('SELECT channel, sender, body, created_at FROM messages WHERE user_id = $1 ORDER BY id')
  };
}

/* PRD AUTH-05: no deletion while a plan still has rides to run. Ride, payment and wallet records are kept
   (legal/accounting); personal profile data is removed and the phone number is freed for a new account. */
async function deleteAccount(userId) {
  return db().tx(async c => {
    await c.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const live = one(await c.query(`SELECT s.code, s.end_date FROM subscriptions s WHERE s.user_id = $1 AND s.status = 'active'
      AND EXISTS (SELECT 1 FROM rides r WHERE r.subscription_id = s.id AND r.status = ANY($2::text[]))`, [userId, ACTIVE_RIDE]));
    if (live) throw E.conflict('ACTIVE_PLAN', 'Cancel your plan first. Unused rides go to your wallet.', { planEnds: live.end_date });
    const bal = await walletBalance(c, userId);
    if (bal > 0) throw E.conflict('WALLET_BALANCE', 'Your wallet still has money. Use it, or ask us to refund it, before deleting.', { walletPaise: bal });
    await c.query(`UPDATE subscriptions SET status = 'expired' WHERE user_id = $1 AND status = 'pending_payment'`, [userId]);
    await c.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
    for (const t of ['emergency_contacts', 'user_preferences', 'payment_methods', 'messages', 'trip_shares']) await c.query(`DELETE FROM ${t} WHERE user_id = $1`, [userId]);
    await c.query('UPDATE subscriptions SET from_place_id = NULL, to_place_id = NULL WHERE user_id = $1', [userId]);
    await c.query('DELETE FROM user_places WHERE user_id = $1', [userId]);
    await c.query(`UPDATE users SET status = 'deleted', deleted_at = now(), name = NULL, email = NULL WHERE id = $1`, [userId]);
    return { deleted: true };
  });
}

module.exports = { me, updateProfile, updatePreferences, setEmergencyContact, removeEmergencyContact, exportData, deleteAccount, placeOut };
