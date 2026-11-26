'use strict';
/* Pricing and timing rules — same formulas as the app (see app.js "pricing + timing"), now the source of truth.
   All money returned here is in rupees; services convert to paise for storage. */
const RULES = {
  minKm: 3, maxKm: 60,
  peak: [[8, 11], [17, 21]],
  nightFrom: 23, nightTo: 6, nightPct: 0.15,
  planWeeks: { week: 1, month: 4 },
  planDisc: { week: 0, month: 0.03 },
  cashRefundsPerMonth: 2,
  skipCutoffHour: 20,     // morning ride: skip until 8 pm the day before
  eveSkipHours: 3,        // evening ride: skip until 3 h before pickup
  extraNoticeHours: 12,
  shiftLaterMax: 60, shiftCutoffHours: 2, earlyNoticeMin: 30, earlyMax: 120,
  freeWaitMin: 5,
  amRange: [300, 720], pmRange: [840, 1425],
  startWindowDays: 21,
  pendingPaymentTtlMin: 30,
  renewalReminderDays: 3
};
const hourOf = m => Math.floor((((m % 1440) + 1440) % 1440) / 60);
const isPeak = m => RULES.peak.some(([a, b]) => hourOf(m) >= a && hourOf(m) < b);
const isNight = m => hourOf(m) >= RULES.nightFrom || hourOf(m) < RULES.nightTo;
const r5 = n => Math.round(n / 5) * 5;
const r10 = n => Math.round(n / 10) * 10;
const floor5 = m => Math.floor(m / 5) * 5;

function kmBetween(a, b) {
  const R = 6371, t = x => x * Math.PI / 180; const dl = t(b.lat - a.lat), dg = t(b.lng - a.lng);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dg / 2) ** 2;
  return Math.max(1, Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.35));
}
const driveMin = (km, at) => Math.round(km * (isPeak(at) ? 3.3 : 2.3) + 6);
const bufferMin = at => (isPeak(at) ? 15 : 10);
/* morning: pickup time so the rider reaches work by `arrive` */
const amPickup = (km, arrive) => { const t = arrive - 30; return floor5(arrive - driveMin(km, t) - bufferMin(t)); };
/* evening: pickup is the leave time itself */
const pickupFor = (km, direction, targetMin) => (direction === 'am' ? amPickup(km, targetMin) : targetMin);
/* normal (non-surge) app fare; we price at this average, never below, never surge */
const marketFare = (mode, km) => (mode === 'cab' ? 100 + Math.max(0, km - 4) * 24 : 36 + Math.max(0, km - 2) * 18);

/* slots: [{weekday 1-6, direction 'am'|'pm', timeMin}] */
function quote({ mode, km, slots }) {
  const base = marketFare(mode, km);
  const rows = slots.map(s => { const pick = pickupFor(km, s.direction, s.timeMin); return { ...s, pickupMin: pick, night: isNight(pick) }; });
  const avg = rows.length ? rows.reduce((sum, r) => sum + base * (r.night ? 1 + RULES.nightPct : 1), 0) / rows.length : base;
  return { mode, km, base, perRide: r5(avg), rows, perWeek: rows.length, night: rows.some(r => r.night) };
}
function planTotal({ perRide, perWeek, pattern, planLength }) {
  const weeks = pattern === 'hybrid' ? 1 : RULES.planWeeks[planLength];
  const disc = pattern === 'hybrid' ? 0 : RULES.planDisc[planLength];
  const rides = perWeek * weeks; const gross = perRide * rides; const total = r10(gross * (1 - disc));
  return { weeks, disc, rides, gross, total, discount: gross - total, per: Math.round(total / Math.max(1, rides)) };
}
module.exports = { RULES, isPeak, isNight, kmBetween, driveMin, amPickup, pickupFor, marketFare, quote, planTotal };
