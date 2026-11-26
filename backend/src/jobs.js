'use strict';
/* Background jobs. Each run is safe to repeat (idempotent) and safe across instances (row locks with SKIP LOCKED).
   Run in-process (JOBS_ENABLED=true) or call runAll() from a scheduler. */
const { db } = require('./db');
const T = require('./lib/time');
const P = require('./lib/pricing');
const ids = require('./lib/ids');
const { sms, payments: payGw } = require('./integrations');
const core = require('./services/core');
const { one } = core;

/* Send queued notifications. Critical → SMS. Non-critical push is skipped until device registration exists. */
async function dispatchNotifications(limit = 50) {
  let sent = 0;
  // claim a batch atomically so two workers never send the same message
  const rows = (await db().query(`WITH c AS (SELECT id FROM notifications WHERE status = 'queued' ORDER BY id LIMIT $1 FOR UPDATE SKIP LOCKED)
     UPDATE notifications n SET status = 'sending' FROM c WHERE n.id = c.id
     RETURNING n.*, (SELECT phone FROM users u WHERE u.id = n.user_id) AS user_phone`, [limit])).rows;
  for (const n of rows) {
    if (n.channel === 'push') { await db().query(`UPDATE notifications SET status = 'skipped', last_error = 'push not configured' WHERE id = $1`, [n.id]); continue; }
    const to = n.phone || n.user_phone;
    try { await sms.send(to, `${n.title}: ${n.body}`); await db().query(`UPDATE notifications SET status = 'sent', sent_at = now(), attempts = attempts + 1 WHERE id = $1`, [n.id]); sent++; }
    catch (e) { await db().query(`UPDATE notifications SET attempts = attempts + 1, last_error = $2, status = CASE WHEN attempts + 1 >= 5 THEN 'failed' ELSE 'queued' END WHERE id = $1 AND status = 'sending'`, [n.id, String(e.message).slice(0, 200)]); }
  }
  return sent;
}

/* Cash refunds for skipped / failed rides. */
async function processRefunds(limit = 20) {
  let done = 0;
  const rows = (await db().query(`SELECT f.*, p.provider_payment_id FROM refunds f JOIN payments p ON p.id = f.payment_id WHERE f.status = 'pending' ORDER BY f.created_at LIMIT $1`, [limit])).rows;
  for (const f of rows) {
    // Leave a short grace period so an undo of a skip can still cancel the pending refund.
    if (f.reason === 'skip' && Date.parse(f.created_at) > Date.now() - 10 * 60000) continue;
    try {
      const r = await payGw.refund({ providerPaymentId: f.provider_payment_id, amountPaise: f.amount_paise, notes: { ride: f.ride_id } });
      await db().query(`UPDATE refunds SET status = $2, provider_refund_id = $3, processed_at = CASE WHEN $2 = 'processed' THEN now() END WHERE id = $1 AND status = 'pending'`, [f.id, r.status, r.id]); done++;
    } catch (e) { if (e.code === 'INTEGRATION_NOT_CONFIGURED') break; await db().query(`UPDATE refunds SET status = 'failed' WHERE id = $1`, [f.id]); }
  }
  return done;
}

/* Pending plan purchases that were never paid free the rider's slot after 30 minutes. */
async function expirePending() {
  const r = await db().query(`WITH x AS (UPDATE subscriptions SET status = 'expired' WHERE status = 'pending_payment' AND created_at < now() - make_interval(mins => $1) RETURNING id)
    UPDATE payments SET status = 'failed', failure_reason = 'expired' WHERE subscription_id IN (SELECT id FROM x) AND status = 'created'`, [P.RULES.pendingPaymentTtlMin]);
  return r.rowCount;
}

/* Plans whose last day has passed end; auto-renewing daily plans get the next period charged; reminders 3 days before. */
async function renewals() {
  const today = T.istDate(T.nowMs()); let renewed = 0;
  const remind = (await db().query(`SELECT id, user_id, end_date::text AS end FROM subscriptions WHERE status = 'active' AND pattern = 'daily' AND end_date = $1::date`, [T.addDays(today, P.RULES.renewalReminderDays)])).rows;
  for (const s of remind) await db().tx(async c => {
    const seen = one(await c.query(`SELECT 1 FROM notifications WHERE user_id = $1 AND type = 'renewal_reminder' AND created_at > now() - interval '2 days'`, [s.user_id]));
    if (!seen) await core.notify(c, { userId: s.user_id, type: 'renewal_reminder', critical: true, title: 'Your plan renews soon', body: `Your plan ends ${T.fmtDay(s.end)}. Turn off auto-renew in the app if you don't want the next one.` });
  });
  const due = (await db().query(`SELECT * FROM subscriptions WHERE status = 'active' AND end_date <= $1::date`, [today])).rows;
  for (const s of due) {
    await db().tx(async c => {
      const cur = one(await c.query(`SELECT * FROM subscriptions WHERE id = $1 AND status = 'active' FOR UPDATE SKIP LOCKED`, [s.id])); if (!cur) return;
      await c.query(`UPDATE subscriptions SET status = 'ended', ended_at = now() WHERE id = $1`, [s.id]);
      if (!cur.auto_renew || cur.pattern !== 'daily') return;
      const slots = (await c.query(`SELECT DISTINCT ON (weekday, direction) weekday, direction, time_min FROM subscription_slots WHERE subscription_id = $1 ORDER BY weekday, direction, effective_from DESC`, [s.id])).rows;
      const weeks = P.RULES.planWeeks[cur.plan_length]; const start = cur.end_date; const end = T.addDays(start, 7 * weeks);
      const code = ids.code('BLC', 5);
      const next = one(await c.query(`INSERT INTO subscriptions (code, user_id, mode, pattern, plan_length, from_place_id, to_place_id, from_snapshot, to_snapshot, distance_km, per_ride_paise, rides_total, gross_paise, discount_paise, total_paise, start_date, end_date, auto_renew, renewed_from_id)
        SELECT $2, user_id, mode, pattern, plan_length, from_place_id, to_place_id, from_snapshot, to_snapshot, distance_km, per_ride_paise, rides_total, gross_paise, discount_paise, total_paise, $3, $4, true, id FROM subscriptions WHERE id = $1 RETURNING *`, [s.id, code, start, end]));
      for (const sl of slots) await c.query('INSERT INTO subscription_slots (subscription_id, weekday, direction, time_min, effective_from) VALUES ($1,$2,$3,$4,$5)', [next.id, sl.weekday, sl.direction, sl.time_min, start]);
      await core.lockUser(c, cur.user_id);
      const bal = await core.walletBalance(c, cur.user_id); const fromW = Math.min(bal, next.total_paise); const charge = next.total_paise - fromW;
      let status = 'paid', provider = 'wallet', provPay = null, reason = null;
      if (charge > 0) {
        const r = await payGw.chargeRecurring({ amountPaise: charge, customerToken: null, receipt: code }).catch(e => ({ status: 'failed', reason: e.code || e.message }));
        status = r.status; provider = payGw.provider(); provPay = r.providerPaymentId || null; reason = r.reason || null;
      }
      const pay = one(await c.query(`INSERT INTO payments (receipt_no, user_id, subscription_id, purpose, description, amount_paise, wallet_paise, method_type, provider, provider_payment_id, status, paid_at, failure_reason)
        VALUES ($1,$2,$3,'renewal',$4,$5,$6,$7,$8,$9,$10, CASE WHEN $10 = 'paid' THEN now() END, $11) RETURNING *`,
        [await core.newReceiptNo(c), cur.user_id, next.id, `Renewal · ${cur.plan_length === 'month' ? '1 month' : '1 week'} plan`, charge, status === 'paid' ? fromW : 0, charge ? 'upi' : 'wallet', provider, provPay, status === 'paid' ? 'paid' : 'failed', reason]));
      if (status === 'paid') { await core.fulfil(c, pay); renewed++; }
      else {
        await c.query(`UPDATE subscriptions SET status = 'expired' WHERE id = $1`, [next.id]);
        await core.notify(c, { userId: cur.user_id, type: 'renewal_failed', critical: true, title: 'Renewal didn\'t go through', body: 'We couldn\'t charge your plan. Open the app to renew and keep your rides.' });
      }
    });
  }
  return renewed;
}

/* Hybrid: on Sunday from 9 pm IST, charge next week's picked days (or repeat last week's if no pick). */
async function chargeHybridWeeks() {
  const now = T.nowMs(); const p = T.istParts(now); if (p.wd !== 0 || p.h < 21) return 0;
  const nextMon = T.addDays(T.istDate(now), 1); let n = 0;
  const subs = (await db().query(`SELECT * FROM subscriptions WHERE status = 'active' AND pattern = 'hybrid'`)).rows;
  for (const s of subs) await db().tx(async c => {
    const lock = one(await c.query('SELECT id FROM subscriptions WHERE id = $1 FOR UPDATE SKIP LOCKED', [s.id])); if (!lock) return;
    let pick = one(await c.query('SELECT * FROM hybrid_week_picks WHERE subscription_id = $1 AND week_start = $2', [s.id, nextMon]));
    if (pick && pick.charged_payment_id) return;
    if (!pick) {
      const last = one(await c.query('SELECT weekdays FROM hybrid_week_picks WHERE subscription_id = $1 ORDER BY week_start DESC LIMIT 1', [s.id]));
      const days = last ? last.weekdays : [...new Set((await c.query('SELECT weekday FROM subscription_slots WHERE subscription_id = $1', [s.id])).rows.map(r => r.weekday))].sort();
      pick = one(await c.query('INSERT INTO hybrid_week_picks (subscription_id, week_start, weekdays) VALUES ($1,$2,$3) RETURNING *', [s.id, nextMon, days]));
    }
    const week = core.weekSlots((await c.query(core.CURRENT_SLOTS, [s.id])).rows, pick.weekdays);
    const legs = new Set(week.map(x => x.direction)).size;
    const total = s.per_ride_paise * week.length;
    await core.lockUser(c, s.user_id);
    const bal = await core.walletBalance(c, s.user_id); const fromW = Math.min(bal, total); const charge = total - fromW;
    const r = charge > 0 ? await payGw.chargeRecurring({ amountPaise: charge, customerToken: null, receipt: s.code }).catch(e => ({ status: 'failed', reason: e.code || e.message })) : { status: 'paid' };
    const pay = one(await c.query(`INSERT INTO payments (receipt_no, user_id, subscription_id, purpose, description, amount_paise, wallet_paise, method_type, provider, provider_payment_id, status, paid_at, failure_reason, meta)
      VALUES ($1,$2,$3,'hybrid_week',$4,$5,$6,$7,$8,$9,$10, CASE WHEN $10 = 'paid' THEN now() END, $11, $12) RETURNING *`,
      [await core.newReceiptNo(c), s.user_id, s.id, `Hybrid week of ${T.fmtDay(nextMon)}`, charge, r.status === 'paid' ? fromW : 0, charge ? 'upi' : 'wallet', charge ? payGw.provider() : 'wallet', r.providerPaymentId || null, r.status === 'paid' ? 'paid' : 'failed', r.reason || null, { weekStart: nextMon, weekdays: pick.weekdays, legs }]));
    if (r.status === 'paid') { await core.fulfil(c, pay); n++; }
    else await core.notify(c, { userId: s.user_id, type: 'renewal_failed', critical: true, title: 'Next week isn\'t booked', body: 'We couldn\'t charge your hybrid week. Open the app to pay and keep your rides.' });
  });
  return n;
}

/* 9 pm IST reminder for tomorrow's rides whose driver is not assigned yet goes to ops; riders get theirs on assignment. */
async function eveningReminders() {
  const p = T.istParts(T.nowMs()); if (p.h !== P.RULES.skipCutoffHour - 1) return 0; // one hour before the morning skip cut-off, so the advice still applies
  const tomorrow = T.addDays(T.istDate(T.nowMs()), 1); let n = 0;
  const rows = (await db().query(`SELECT DISTINCT user_id FROM rides WHERE service_date = $1 AND status IN ('scheduled', 'assigned')`, [tomorrow])).rows;
  for (const r of rows) await db().tx(async c => {
    const seen = one(await c.query(`SELECT 1 FROM notifications WHERE user_id = $1 AND type = 'reminder' AND created_at > now() - interval '20 hours'`, [r.user_id]));
    if (seen) return;
    await core.notify(c, { userId: r.user_id, type: 'reminder', critical: false, title: 'Tomorrow\'s rides', body: 'Your pickup times are in the app. Skip a morning ride until 8 pm.' }); n++;
  });
  return n;
}

async function runAll() {
  const out = {};
  for (const [k, fn] of Object.entries({ expirePending, renewals, chargeHybridWeeks, eveningReminders, processRefunds, dispatchNotifications })) {
    try { out[k] = await fn(); } catch (e) { out[k] = 'error: ' + e.message; console.error(JSON.stringify({ level: 'error', job: k, message: e.message })); }
  }
  return out;
}
function start(intervalMs = 60000) { const t = setInterval(() => { runAll().catch(() => { }); }, intervalMs); t.unref(); return t; }

module.exports = { runAll, start, dispatchNotifications, processRefunds, expirePending, renewals, chargeHybridWeeks, eveningReminders };
