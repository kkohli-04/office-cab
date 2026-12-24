/* IST helpers. India has no daylight saving, so a fixed +05:30 offset is exact, whatever the phone's own time zone is.
   Dates are 'YYYY-MM-DD' (IST), times are minutes after IST midnight. */
const IST = 330 * 60000;
export const MIN = 60000, HR = 3600000, DAY = 86400000;
export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const FULLDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEK = [1, 2, 3, 4, 5, 6];
const pad = n => String(n).padStart(2, '0');

export const dateOf = ms => new Date(ms + IST).toISOString().slice(0, 10);
export const today = () => dateOf(Date.now());
export const startMs = ds => Date.parse(ds + 'T00:00:00Z') - IST;
export const addDays = (ds, n) => new Date(Date.parse(ds + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const weekday = ds => new Date(ds + 'T00:00:00Z').getUTCDay();
export const monday = ds => addDays(ds, -((weekday(ds) + 6) % 7));
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);

export const fMin = m => { const x = ((m % 1440) + 1440) % 1440; const h = Math.floor(x / 60); return `${h % 12 || 12}:${pad(x % 60)} ${h < 12 ? 'am' : 'pm'}`; };
export const minOf = iso => { const d = new Date(Date.parse(iso) + IST); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
export const fTime = iso => fMin(minOf(iso));
export const fDate = ds => `${+ds.slice(8, 10)} ${MON[+ds.slice(5, 7) - 1]}`;
export const fDay = ds => `${DOW[weekday(ds)]} ${fDate(ds)}`;
export const relDay = ds => { const n = daysBetween(today(), ds); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : fDay(ds); };
export const daysLabel = list => {
  const s = [...list].sort((a, b) => a - b); const k = s.join();
  return k === '1,2,3,4,5' ? 'Mon–Fri' : k === '1,2,3,4,5,6' ? 'Mon–Sat' : s.map(d => DOW[d]).join(', ');
};
