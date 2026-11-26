'use strict';
/* IST helpers. India has no daylight saving, so a fixed +05:30 offset is exact. */
const IST_MS = 330 * 60000, MIN = 60000, HR = 3600000, DAY = 86400000;

let clockOffsetMs = 0; // tests move the clock with setNow(); production never touches it
const nowMs = () => Date.now() + clockOffsetMs;
const setNow = iso => { clockOffsetMs = iso ? Date.parse(iso) - Date.now() : 0; };

const istParts = ms => { const d = new Date(ms + IST_MS); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), min: d.getUTCMinutes() }; };
const pad = n => String(n).padStart(2, '0');
/* 'YYYY-MM-DD' of the IST calendar day containing ms */
const istDate = ms => { const p = istParts(ms); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
/* epoch ms of IST midnight for a 'YYYY-MM-DD' */
const dateStartMs = ds => Date.parse(ds + 'T00:00:00Z') - IST_MS;
const addDays = (ds, n) => istDate(dateStartMs(ds) + n * DAY + HR);
/* ISO weekday 1=Mon..7=Sun */
const isoDow = ds => { const w = new Date(Date.parse(ds + 'T00:00:00Z')).getUTCDay(); return w === 0 ? 7 : w; };
const weekMonday = ds => addDays(ds, 1 - isoDow(ds));
/* absolute instant for minutes-of-day on a service date; evening times past midnight roll to the next day */
const atMinutes = (ds, minutes) => new Date(dateStartMs(ds) + minutes * MIN).toISOString();
const fmtMin = m => { m = ((m % 1440) + 1440) % 1440; let h = Math.floor(m / 60); const mm = m % 60; const ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return `${h}:${pad(mm)} ${ap}`; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtDay = ds => { const d = new Date(Date.parse(ds + 'T00:00:00Z')); return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const monthStartIso = ms => { const p = istParts(ms); return new Date(Date.parse(`${p.y}-${pad(p.m)}-01T00:00:00Z`) - IST_MS).toISOString(); };

module.exports = { IST_MS, MIN, HR, DAY, nowMs, setNow, istParts, istDate, dateStartMs, addDays, isoDow, weekMonday, atMinutes, fmtMin, fmtDay, monthStartIso };
