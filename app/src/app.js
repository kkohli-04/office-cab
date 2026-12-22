/* ================= product config (from Bloop Commute PRD, V1; tunable) ================= */
const CFG = {
  minKm: 3,
  peak: [[8, 11], [17, 21]],
  nightFrom: 23, nightTo: 6, nightPct: 0.15,
  planWeeks: { week: 1, month: 4 },
  planDisc: { week: 0, month: 0.03 },
  cashPerMonth: 2,
  skipCutoffHour: 20,      // morning rides: skip until 8 pm the day before
  eveSkipH: 3,             // evening rides: skip until 3 h before
  extraNoticeH: 12,
  shiftMax: 60, shiftCutoffH: 2,
  earlyNoticeMin: 30,
  freeWait: 5,
  assignHour: 21, remindAt: '9:30 pm'
};
const IST = 330 * 60000, MIN = 60000, HR = 3600000, DAY = 86400000;
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULLMON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK = [1, 2, 3, 4, 5, 6];
const CITIES = [['Bengaluru', true], ['Hyderabad', false], ['Pune', false], ['Gurugram', false], ['Chennai', false], ['Mumbai', false]];

/* ================= helpers ================= */
const now = () => Date.now();
const ist = ms => new Date(ms + IST);
const istMidnight = ms => { const d = ist(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - IST; };
const fTime = ms => { const d = ist(ms); let h = d.getUTCHours(); const m = d.getUTCMinutes(); const ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}`; };
const fDay = ms => { const d = ist(ms); return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const fDate = ms => { const d = ist(ms); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const relDay = ms => { const diff = Math.round((istMidnight(ms) - istMidnight(now())) / DAY); return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : fDay(ms); };
const wdOf = ms => ist(ms).getUTCDay();
const norm = m => ((m % 1440) + 1440) % 1440;
const fMin = m => { m = norm(m); let h = Math.floor(m / 60); const mm = m % 60; const ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return `${h}:${String(mm).padStart(2, '0')} ${ap}`; };
const shortM = m => fMin(m).replace(/ (am|pm)$/, '');
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const r5 = n => Math.round(n / 5) * 5;
const r10 = n => Math.round(n / 10) * 10;
const floor5 = m => Math.floor(m / 5) * 5;
const hm = m => { const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h} hr ${r} min` : `${h} hr`) : `${r} min`; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hourOf = m => Math.floor(norm(m) / 60);
const isPeakM = m => CFG.peak.some(([a, b]) => hourOf(m) >= a && hourOf(m) < b);
const isNightM = m => hourOf(m) >= CFG.nightFrom || hourOf(m) < CFG.nightTo;
const daysLabel = ds => { const s = [...ds].sort((a, b) => a - b); if (s.join() === '1,2,3,4,5') return 'Mon–Fri'; if (s.join() === '1,2,3,4,5,6') return 'Mon–Sat'; return s.map(d => DOW[d]).join(', '); };

/* ================= icons ================= */
const I = (p, s = 22, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ic = {
  back: s => I('<path d="M19 12H5M11 18l-6-6 6-6"/>', s || 24),
  chev: s => I('<path d="M9 18l6-6-6-6"/>', s || 18),
  chevL: s => I('<path d="M15 18l-6-6 6-6"/>', s || 16),
  x: s => I('<path d="M18 6L6 18M6 6l12 12"/>', s || 16, 2.5),
  search: s => I('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', s || 22, 2.5),
  home: s => I('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>', s || 20),
  work: s => I('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2"/>', s || 20),
  tower: s => I('<path d="M5 21V4h9v17M14 9h5v12M3 21h18"/><path d="M8 8h3M8 12h3M8 16h3"/>', s || 20),
  pin: s => I('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', s || 20),
  clock: s => I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', s || 20),
  cal: s => I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', s || 20),
  shield: s => I('<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>', s || 18),
  user: s => `<svg width="${s || 14}" height="${s || 14}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4.5"/><path d="M3.5 21.5c.6-4.6 4.1-7.5 8.5-7.5s7.9 2.9 8.5 7.5z"/></svg>`,
  alert: s => I('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>', s || 18),
  check: s => I('<path d="M5 12.5l4.5 4.5L19 7.5"/>', s || 14, 3),
  info: s => I('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/>', s || 18),
  phone: s => I('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2"/>', s || 20),
  tag: s => I('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>', s || 20),
  down: s => I('<path d="M6 9l6 6 6-6"/>', s || 14, 2.5),
  wallet: s => I('<path d="M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M3 7l12-4v4"/><circle cx="16.5" cy="13.5" r="1.3"/>', s || 20),
  repeat: s => I('<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 01-3 3H3"/>', s || 18),
  moon: s => I('<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>', s || 16),
  sun: s => I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', s || 16),
  plus: s => I('<path d="M12 5v14M5 12h14"/>', s || 18),
  skip: s => I('<circle cx="12" cy="12" r="9"/><path d="M8 8l8 8"/>', s || 16)
};
function carSVG(body, w = 76, spin = false) {
  return `<svg width="${w}" viewBox="0 0 120 52" aria-hidden="true">
    <ellipse cx="60" cy="46" rx="52" ry="3.5" fill="#000" opacity=".55"/>
    <path d="M8 36c0-6 4-8.5 12-9.5l13-2.5c6-7 14-11 26-11h15c10 0 17 4 24 11l8 1.5c6 1 9 4 9 9.5v3c0 2-1.5 3-3.5 3H11.5C9.5 41 8 40 8 38z" fill="${body}"/>
    <path d="M9 35.5h102.5v3.5c0 1.6-1.2 2.4-3 2.4H11.5C10 41.4 9 40.4 9 39z" fill="#000" opacity=".16"/>
    <path d="M38 24c5-6 10-8 19-8v8z M61 16h11c8 0 13 3 18 8H61z" fill="var(--k15171A)"/>
    <path d="M59 16.5h1.6v7.5H59z" fill="${body}"/>
    <path d="M59.8 25.5v10.5M35 27.5h63" stroke="#000" stroke-opacity=".14" stroke-width=".8"/>
    <path d="M36 23.5h4.5v2.5H36z" fill="var(--k15171A)" opacity=".85"/>
    <rect x="102" y="29" width="7" height="3" rx="1.5" fill="var(--fg)" opacity=".75"/>
    <g ${spin ? 'class="wheel"' : ''}><circle cx="31" cy="41" r="8.5" fill="var(--k0E0E0E)"/><circle cx="31" cy="41" r="5.6" fill="none" stroke="var(--k3B3B3B)" stroke-width="1.2"/><path d="M26 41h10M31 36v10" stroke="var(--k3B3B3B)" stroke-width="1"/><circle cx="31" cy="41" r="2.4" fill="var(--k8A8A8A)"/></g>
    <g ${spin ? 'class="wheel"' : ''}><circle cx="91" cy="41" r="8.5" fill="var(--k0E0E0E)"/><circle cx="91" cy="41" r="5.6" fill="none" stroke="var(--k3B3B3B)" stroke-width="1.2"/><path d="M86 41h10M91 36v10" stroke="var(--k3B3B3B)" stroke-width="1"/><circle cx="91" cy="41" r="2.4" fill="var(--k8A8A8A)"/></g>
  </svg>`;
}
/* side-view e-auto, same drawing language as the car */
function autoSVG(body, w = 76, spin = false) {
  return `<svg width="${w}" viewBox="0 0 120 52" aria-hidden="true">
    <ellipse cx="62" cy="46" rx="46" ry="3.5" fill="#000" opacity=".55"/>
    <path d="M22 21c0-9 6-14 18-14h38c10 0 16 4 19 11l1.5 3z" fill="var(--k15171A)"/>
    <path d="M18 21h82l8 11c1.4 2.2.4 5.5-2.6 5.5H18z" fill="${body}"/>
    <path d="M18 34h90v2c0 1.2-1 2-2.4 2H18z" fill="#000" opacity=".16"/>
    <path d="M74 21h24l6.5 9.5H74z" fill="var(--k15171A)"/>
    <rect x="26" y="23.5" width="30" height="9" rx="2" fill="var(--k15171A)" opacity=".85"/>
    <path d="M64 21v16M18 27h50" stroke="#000" stroke-opacity=".14" stroke-width=".8"/>
    <rect x="103" y="26" width="5" height="3" rx="1.5" fill="var(--fg)" opacity=".75"/>
    <g ${spin ? 'class="wheel"' : ''}><circle cx="34" cy="41" r="7.5" fill="var(--k0E0E0E)"/><circle cx="34" cy="41" r="4.8" fill="none" stroke="var(--k3B3B3B)" stroke-width="1.2"/><path d="M29.5 41h9M34 36.5v9" stroke="var(--k3B3B3B)" stroke-width="1"/><circle cx="34" cy="41" r="2.1" fill="var(--k8A8A8A)"/></g>
    <g ${spin ? 'class="wheel"' : ''}><circle cx="94" cy="41" r="7.5" fill="var(--k0E0E0E)"/><circle cx="94" cy="41" r="4.8" fill="none" stroke="var(--k3B3B3B)" stroke-width="1.2"/><path d="M89.5 41h9M94 36.5v9" stroke="var(--k3B3B3B)" stroke-width="1"/><circle cx="94" cy="41" r="2.1" fill="var(--k8A8A8A)"/></g>
  </svg>`;
}
const vehSVG = (mode, body, w, spin) => mode === 'auto' ? autoSVG(body, w, spin) : carSVG(body, w, spin);
const inner = svg => svg.replace(/^<svg[^>]*>|<\/svg>$/g, '');
const nested = (mode, w, spin) => `<svg width="${w}" height="${(w * 52 / 120).toFixed(1)}" viewBox="0 0 120 52" overflow="visible">${inner(vehSVG(mode, 'var(--fg)', w, spin))}</svg>`;
const tabbarHTML = on => `<nav class="tabbar" aria-label="Main">
  <button data-act="tab" data-v="ride" ${on === 'ride' ? 'aria-current="page"' : ''}>${I('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>', 22)}Home</button>
  <button data-act="tab" data-v="week" ${on === 'week' ? 'aria-current="page"' : ''}>${I('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>', 22)}Rides</button>
  <button data-act="tab" data-v="rides" ${on === 'rides' ? 'aria-current="page"' : ''}>${I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', 22)}History</button>
  <button data-act="tab" data-v="account" ${on === 'account' ? 'aria-current="page"' : ''}>${I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>', 22)}Account</button></nav>`;

/* ================= places (Bengaluru) ================= */
const SAVED = [
  { id: 'home', label: 'Home', name: 'HSR Layout', addr: 'Flat 1204, 27th Main Rd, HSR Layout Sector 2', lat: 12.911, lng: 77.647, kind: 'home' },
  { id: 'work', label: 'Work', name: 'Embassy TechVillage', addr: 'Embassy TechVillage, Outer Ring Rd, Bellandur', lat: 12.931, lng: 77.692, kind: 'office' }
];
const PLACES = [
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
].map(([id, name, addr, lat, lng, kind]) => ({ id, name, addr, lat, lng, kind }));
const ALL = () => [...SAVED, ...PLACES];
const OUTSIDE = ['mysuru', 'mysore', 'hosur', 'tumakuru', 'tumkur', 'devanahalli', 'airport', 'nelamangala', 'chennai', 'hyderabad', 'mumbai', 'pune', 'delhi', 'kolar', 'mandya'];
const placeLabel = p => p.label || p.name;
function kmBetween(a, b) {
  const R = 6371, t = x => x * Math.PI / 180; const dl = t(b.lat - a.lat), dg = t(b.lng - a.lng);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dg / 2) ** 2;
  return Math.max(1, Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.35));
}

/* ================= pricing + timing ================= */
const driveMin = (km, at) => Math.round(km * (isPeakM(at) ? 3.3 : 2.3) + 6);
const bufferMin = at => isPeakM(at) ? 15 : 10;
function amPick(km, arrive) { const t = arrive - 30; return floor5(arrive - driveMin(km, t) - bufferMin(t)); }
/* normal (non-surge) app fare for the trip; we price at this average, never below, never surge */
const marketFare = (mode, km) => mode === 'cab' ? 100 + Math.max(0, km - 4) * 24 : 36 + Math.max(0, km - 2) * 18;
const legList = () => S.legs === 'both' ? ['am', 'pm'] : [S.legs];
const usualDays = () => [...S.days].sort((a, b) => a - b);
function syncDays() { S.am.sort((a, b) => a - b); S.pm.sort((a, b) => a - b); S.days = [...new Set([...S.am, ...S.pm])].sort((a, b) => a - b); S.legs = !S.pm.length ? 'am' : !S.am.length ? 'pm' : 'both'; }
const arriveFor = d => S.perDay[d] != null ? S.perDay[d] : S.arrive;
const leaveFor = d => S.perPm[d] != null ? S.perPm[d] : S.leave;
const subLeave = (s, d) => s.perPm && s.perPm[d] != null ? s.perPm[d] : s.leave;
const FULLDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const AM_RANGE = [300, 720], PM_RANGE = [840, 1425];
const AM_CHIPS = [480, 510, 540, 570, 600, 630, 660], PM_CHIPS = [1020, 1050, 1080, 1110, 1140, 1170, 1200, 1260];
/* the most common time becomes the usual one; other days keep their own */
function normTimes() {
  const fix = (days, get, key, map) => { if (!days.length) { S[map] = {}; return; } const ts = days.map(get); const cnt = {}; ts.forEach(t => cnt[t] = (cnt[t] || 0) + 1);
    const mode = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a - b)[0]; const out = {}; days.forEach((d, i) => { if (ts[i] !== mode) out[d] = ts[i]; }); S[key] = mode; S[map] = out; };
  fix(S.am, arriveFor, 'arrive', 'perDay'); fix(S.pm, leaveFor, 'leave', 'perPm');
}
function quote(mode = S.mode) {
  const km = kmBetween(S.from, S.to);
  const rows = [];
  usualDays().forEach(d => ['am', 'pm'].filter(l => (l === 'am' ? S.am : S.pm).includes(d)).forEach(leg => {
    const pick = leg === 'am' ? amPick(km, arriveFor(d)) : leaveFor(d);
    rows.push({ d, leg, pick, night: isNightM(pick) });
  }));
  const base = marketFare(mode, km);
  const avg = rows.length ? rows.reduce((s, r) => s + base * (r.night ? 1 + CFG.nightPct : 1), 0) / rows.length : base;
  const perRide = r5(avg);
  return { km, base, perRide, rows, perWeek: rows.length, night: rows.some(r => r.night), drive: driveMin(km, S.arrive - 30), pickAm: amPick(km, S.arrive) };
}
function planTotal(plan, q = quote()) {
  const weeks = S.type === 'hybrid' ? 1 : CFG.planWeeks[plan];
  const disc = S.type === 'hybrid' ? 0 : CFG.planDisc[plan];
  const rides = q.perWeek * weeks;
  const gross = q.perRide * rides;
  const total = r10(gross * (1 - disc));
  return { weeks, disc, rides, gross, total, per: Math.round(total / Math.max(1, rides)) };
}
const planName = p => S.type === 'hybrid' ? 'Weekly' : { week: '1 week', month: '1 month' }[p];
const modeName = m => m === 'auto' ? 'Private auto' : 'Private cab';
const legName = l => l === 'am' ? 'Morning' : 'Evening';
const legsName = l => ({ am: 'Morning only', pm: 'Evening only', both: 'Morning + evening' }[l]);
const payName = p => p === 'upi' ? 'Google Pay UPI' : 'Visa •••• 4821';
const payIcon = p => p === 'upi' ? 'UPI' : 'VISA';

function startOptions(max = 5, span = 21) {
  const n = now(), t0 = istMidnight(n), out = [];
  const first = ist(n).getUTCHours() >= CFG.skipCutoffHour ? 2 : 1;
  for (let i = first; out.length < max && i < span; i++) { const d = t0 + i * DAY; if (usualDays().includes(wdOf(d))) out.push(d); }
  return out;
}

/* ================= state ================= */
const demo = { noCab: false, payFail: false, noCar: false, noShow: false, offline: false };
let S;
function fresh() {
  return {
    screen: 'home', stack: [], editing: false,
    from: null, to: null, field: 'from', q: '',
    type: 'daily', days: [], am: [], pm: [], minDays: 3, legs: 'both',
    arrive: 9 * 60 + 30, leave: 18 * 60 + 30, perDay: {}, perPm: {}, slot: null, shift: false,
    mode: 'cab', plan: 'month', start: null, autopay: true, pay: 'upi',
    quoteState: 'idle', quoteKey: '', submitting: false, payError: false, payFailedOnce: false,
    sub: null, trip: null, wkOff: 0, wallet: 0, cashUsed: 0, walletLog: [], past: [], pickNext: null,
    me: null, form: {}, ferr: {}, auth: {}, busy: false, netErr: false, payments: [], tickets: [], contact: null,
    notifs: { remind: true, weekly: true, offers: false }, chat: [], dchat: [], perms: null, chatWith: 'support', sel: null, faq: null, legalTab: 'terms'
  };
}
S = fresh();

/* ================= navigation ================= */
const stepT = n => S.editing ? 'Edit' : '';
const FLOW = { route: 'days', days: 'plan', plan: 'review' };
function go(screen) { S.stack.push(S.screen); S.screen = screen; onEnter(); render(true); }
function back() {
  if (S.screen === 'setup') { endSession(); S.me = null; S.stack = []; S.screen = 'welcome'; render(true); return; }
  if (S.screen === 'phone' && !S.stack.length) { S.screen = S.me ? 'account' : 'welcome'; render(true); return; }
  if (S.editing && FLOW[S.screen]) return toReview();
  S.screen = S.stack.pop() || 'home'; onEnter(); render(true);
}
function toReview() { S.editing = false; while (S.stack.length && S.stack[S.stack.length - 1] !== 'review') S.stack.pop(); S.stack.pop(); S.screen = 'review'; onEnter(); render(true); }
function next(from) { if (S.editing) return toReview(); go(FLOW[from]); }
const qKey = () => [S.from && S.from.id, S.to && S.to.id, S.type, S.am.join(''), S.pm.join(''), S.minDays, S.legs, S.arrive, S.leave, JSON.stringify(S.perDay), JSON.stringify(S.perPm)].join('|');
function onEnter() {
  if (S.screen === 'plan' && qKey() !== S.quoteKey) {
    if (!net()) { S.quoteState = 'error'; return; }
    const key = qKey(); S.quoteState = 'loading';
    setTimeout(() => { if (qKey() !== key) return; S.quoteState = 'ready'; S.quoteKey = key; if (demo.noCab && S.mode === 'cab') S.mode = 'auto'; render(); }, 800);
  }
  if (S.screen === 'plan' && !S.start) S.start = startOptions()[0];
  if (S.plan === 'quarter') S.plan = 'month';
  if (S.screen === 'plan' && S.start && !usualDays().includes(wdOf(S.start))) S.start = startOptions()[0];
  if (S.screen === 'review') S.payError = false;
}

/* ================= map (home ↔ office) ================= */
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function mapSVG(from, to, o = {}) {
  const W = p => [(p.lng - 77.3) * 1000, (13.35 - p.lat) * 1030];
  const a = W(from), b = W(to);
  const vw = 390, vh = o.vh || 400;
  let x0 = Math.min(a[0], b[0]) - 60, x1 = Math.max(a[0], b[0]) + 60, y0 = Math.min(a[1], b[1]) - (o.padTop || 60), y1 = Math.max(a[1], b[1]) + (o.padBot || 70);
  let w = x1 - x0, hh = y1 - y0; const A = vw / vh;
  if (w / hh < A) { const nw = hh * A; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / A; y0 -= (nh - hh) / 2; hh = nh; }
  const k = w / vw;
  const r = rng(Math.round(a[0] * 7 + a[1] * 13 + b[0]));
  let streets = '';
  const ang = -0.22, ca = Math.cos(ang), sa = Math.sin(ang);
  const cx = x0 + w / 2, cy = y0 + hh / 2, R = Math.max(w, hh) * .8;
  const X = (uu, vv) => [cx + uu * ca - vv * sa, cy + uu * sa + vv * ca];
  for (const dir of [0, 1]) for (let t = -R; t < R; t += (14 + r() * 22) * k) { let s = -R; while (s < R) { const len = (40 + r() * 140) * k; if (r() > .22) { const p1 = dir ? X(t, s) : X(s, t), p2 = dir ? X(t, s + len) : X(s + len, t); streets += `M${p1[0].toFixed(1)},${p1[1].toFixed(1)}L${p2[0].toFixed(1)},${p2[1].toFixed(1)}`; } s += len + (6 + r() * 30) * k; } }
  const c = [290, 391];
  const majors = [`M${c} L180,450`, `M${c} L160,280`, `M${c} L470,365`, `M${c} L390,530`, `M${c} L270,560`, `M${c} L480,412`, `M297,324 L360,318 L470,300`];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const ctl = [(a[0] + b[0]) / 2 - dy * .25, (a[1] + b[1]) / 2 + dx * .25];
  const route = `M${a} Q${ctl} ${b}`;
  const labels = [['KORAMANGALA', 300, 425], ['INDIRANAGAR', 355, 385], ['BELLANDUR', 380, 432], ['HSR', 345, 458], ['WHITEFIELD', 455, 360], ['MARATHAHALLI', 405, 400], ['HEBBAL', 275, 318], ['JAYANAGAR', 292, 438], ['E-CITY', 362, 520]];
  const callout = (x, y, t, side) => { const w1 = t.length * 7.2 * k + 22 * k, h2 = 30 * k; const xx = side === 'r' ? x + 16 * k : side === 'l' ? x - 16 * k - w1 : x - w1 / 2, yy = side === 't' ? y - 14 * k - h2 : side === 'b' ? y + 14 * k : y - h2 / 2; return `<rect class="m-white" x="${xx}" y="${yy}" width="${w1}" height="${h2}" rx="${6 * k}"/><text class="m-callt" x="${xx + w1 / 2}" y="${yy + 19.5 * k}" font-size="${13 * k}" text-anchor="middle">${t}</text>`; };
  const at = f => { const u = 1 - f; return [u * u * a[0] + 2 * u * f * ctl[0] + f * f * b[0], u * u * a[1] + 2 * u * f * ctl[1] + f * f * b[1]]; };
  const cp = at(o.carAt || .15);
  return `<svg viewBox="${x0} ${y0} ${w} ${hh}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Route from ${esc(from.name)} to ${esc(to.name)}">
    <rect x="${x0}" y="${y0}" width="${w}" height="${hh}" style="fill:var(--map-bg)"/>
    <rect class="m-park" x="288" y="372" width="16" height="12" rx="3"/><rect class="m-park" x="283" y="402" width="13" height="11" rx="3"/><rect class="m-park" x="352" y="418" width="14" height="10" rx="3"/>
    <ellipse class="m-water" cx="380" cy="430" rx="16" ry="7"/><ellipse class="m-water" cx="325" cy="436" rx="7" ry="5"/><ellipse class="m-water" cx="327" cy="374" rx="4.5" ry="3"/><ellipse class="m-water" cx="368" cy="447" rx="5" ry="3.5"/><ellipse class="m-water" cx="398" cy="414" rx="6" ry="4"/>
    <path class="m-street" d="${streets}" vector-effect="non-scaling-stroke"/>
    <ellipse class="m-major" cx="305" cy="385" rx="92" ry="78" vector-effect="non-scaling-stroke"/>
    ${majors.map(d => `<path class="m-major" d="${d}" vector-effect="non-scaling-stroke"/>`).join('')}
    ${labels.map(([t, x, y]) => `<text class="m-label" x="${x}" y="${y}" font-size="${9.5 * k}" letter-spacing="${1 * k}" text-anchor="middle">${t}</text>`).join('')}
    <path class="m-route-o" d="${route}" pathLength="1" style="stroke-width:${8 * k}"/>
    <path class="m-route" d="${route}" pathLength="1" style="stroke-width:${4.5 * k}"/>
    <circle class="m-white" cx="${a[0]}" cy="${a[1]}" r="${8 * k}"/><circle class="m-black" cx="${a[0]}" cy="${a[1]}" r="${3.2 * k}"/>
    <rect class="m-white" x="${b[0] - 8 * k}" y="${b[1] - 8 * k}" width="${16 * k}" height="${16 * k}"/><rect class="m-black" x="${b[0] - 3 * k}" y="${b[1] - 3 * k}" width="${6 * k}" height="${6 * k}"/>
    ${o.car ? `<g transform="translate(${cp[0]},${cp[1]}) rotate(${Math.atan2(dy, dx) * 180 / Math.PI + 90}) scale(${k})"><rect x="-6" y="-11" width="12" height="22" rx="4" fill="var(--fg)"/><rect x="-4.5" y="-6" width="9" height="5" rx="1.5" fill="var(--ink)"/></g>` : ''}
    ${o.pickupLabel ? callout(a[0], a[1], o.pickupLabel, a[0] <= b[0] ? 'l' : 'r') : ''}
    ${o.destLabel ? callout(b[0], b[1], o.destLabel, b[1] <= a[1] ? 't' : 'b') : ''}
  </svg>`;
}

/* ================= scenes (the motion, re-drawn for a commute) ================= */
const houseG = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><g fill="var(--s2)"><rect x="6" y="24" width="52" height="38" rx="2"/><path d="M0 28L32 2L64 28Z"/></g><rect x="26" y="40" width="12" height="22" fill="var(--s3)"/><rect class="hwin" x="12" y="32" width="9" height="8" rx="1" fill="var(--k33312D)"/><rect class="hwin" x="43" y="32" width="9" height="8" rx="1" fill="var(--k33312D)"/></g>`;
const towerG = (x, y, s = 1, label = 'OFFICE') => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="0" y="0" width="70" height="96" rx="2" fill="var(--s2)"/><rect x="18" y="-12" width="34" height="12" rx="2" fill="var(--s2)"/>
  <g fill="var(--k33312D)">${Array.from({ length: 6 }, (_, r) => Array.from({ length: 4 }, (_, c) => `<rect class="${(r * 4 + c) % 3 ? '' : 'twin'}" x="${8 + c * 15}" y="${10 + r * 12}" width="9" height="7" rx="1"/>`).join('')).join('')}</g>
  <rect x="26" y="80" width="18" height="16" fill="var(--s3)"/><text x="35" y="-17" fill="var(--k5B5852)" font-size="8.5" font-weight="700" letter-spacing="1.8" text-anchor="middle" font-family="Inter,sans-serif">${label}</text></g>`;

/* Home hero: car drives home → office by day, office → home by night, every workday */
function heroSVG(generic) {
  const t = S.sub ? S.sub : null;
  const am = t ? fMin(amPick(t.km, t.arrive)) : '8:05 am', pm = t ? fMin(t.leave) : '6:30 pm';
  const mode = t ? t.mode : 'cab';
  const dur = '10s';
  return `<svg viewBox="0 66 390 166" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <path id="sky" d="M30 176 Q 195 40 360 176" fill="none"/>
    <g><animateMotion dur="${dur}" repeatCount="indefinite" keyPoints="0;.5;.5;.5" keyTimes="0;.45;.5;1" calcMode="linear"><mpath href="#sky"/></animateMotion>
      <circle r="9" fill="var(--fg)"><animate attributeName="opacity" values="0;.95;.95;0;0" keyTimes="0;.06;.44;.5;1" dur="${dur}" repeatCount="indefinite"/></circle></g>
    <g><animateMotion dur="${dur}" repeatCount="indefinite" keyPoints=".5;.5;1;1" keyTimes="0;.5;.95;1" calcMode="linear"><mpath href="#sky"/></animateMotion>
      <path d="M4 -8A9 9 0 1 0 4 8A7 7 0 1 1 4 -8Z" fill="var(--fg)" transform="rotate(-25)"><animate attributeName="opacity" values="0;0;.9;.9;0;0" keyTimes="0;.5;.56;.9;.95;1" dur="${dur}" repeatCount="indefinite"/></path></g>
    <text x="195" y="228" fill="var(--muted)" font-size="11" font-weight="600" letter-spacing="1.2" text-anchor="middle" font-family="Inter,sans-serif">${generic ? 'MORNING · TO WORK' : `MORNING PICKUP ${am.toUpperCase()}`}<animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;.46;.5;.97;1" dur="${dur}" repeatCount="indefinite"/></text>
    <text x="195" y="228" fill="var(--muted)" font-size="11" font-weight="600" letter-spacing="1.2" text-anchor="middle" font-family="Inter,sans-serif" opacity="0">${generic ? 'EVENING · BACK HOME' : `EVENING PICKUP ${pm.toUpperCase()}`}<animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;.5;.54;.95;1" dur="${dur}" repeatCount="indefinite"/></text>
    <path d="M0 200H400" stroke="var(--s3)" stroke-width="1.5"/>
    <path d="M10 210H380" stroke="var(--s3)" stroke-width="1.5" stroke-dasharray="10 12"/>
    ${houseG(18, 138)}
    ${towerG(298, 104)}
    <g fill="var(--fg)" opacity="0"><animate attributeName="opacity" values="0;0;.55;.55;0" keyTimes="0;.5;.56;.93;1" dur="${dur}" repeatCount="indefinite"/>
      <rect x="30" y="170" width="9" height="8" rx="1"/><rect x="61" y="170" width="9" height="8" rx="1"/></g>
    <g fill="var(--fg)" opacity=".5"><animate attributeName="opacity" values=".08;.5;.5;.08;.08" keyTimes="0;.36;.5;.6;1" dur="${dur}" repeatCount="indefinite"/>
      ${[[306, 114], [336, 114], [321, 126], [351, 138], [306, 150], [336, 162], [321, 174]].map(([x, y]) => `<rect x="${x}" y="${y}" width="9" height="7" rx="1"/>`).join('')}</g>
    <g><animateTransform attributeName="transform" type="translate" values="78 168; 214 168; 214 168" keyTimes="0;.38;1" calcMode="spline" keySplines=".35 0 .25 1;0 0 1 1" dur="${dur}" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="1;1;0;0" keyTimes="0;.42;.45;1" dur="${dur}" repeatCount="indefinite"/>${nested(mode, 76, true)}</g>
    <g opacity="0"><animateTransform attributeName="transform" type="translate" values="214 168; 214 168; 78 168; 78 168" keyTimes="0;.52;.9;1" calcMode="spline" keySplines="0 0 1 1;.35 0 .25 1;0 0 1 1" dur="${dur}" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;.5;.53;.92;.95;1" dur="${dur}" repeatCount="indefinite"/><g transform="translate(76 0) scale(-1 1)">${nested(mode, 76, true)}</g></g>
  </svg>`;
}

/* Commute arc card: pickup at home → at work, a car rides the arc */
function commuteArc(pickLabel, endLabel, pickT, endT, label) {
  const H = 168, py = 122, ay = 96;
  const d = `M44 ${py} Q 179 -2 314 ${ay}`;
  return `<svg viewBox="0 0 358 ${H}" role="img" aria-label="${label}: pickup ${pickT}, ${endLabel} ${endT}">
    <defs><pattern id="arcdots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="var(--k2A2926)"/></pattern></defs>
    <rect width="358" height="${H}" fill="url(#arcdots)"/>
    <text x="18" y="26" fill="var(--muted)" font-size="11" font-weight="600" letter-spacing="1.1" font-family="Inter,sans-serif">${label.toUpperCase()}</text>
    <path id="arcpath" d="${d}" fill="none" stroke="var(--faint)" stroke-width="1.5" stroke-dasharray="2 7" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="var(--fg)" stroke-width="2" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" values="1;0;0" keyTimes="0;.8;1" dur="7s" repeatCount="indefinite"/></path>
    <g><animateMotion dur="7s" repeatCount="indefinite" rotate="auto" keyPoints="0;1;1" keyTimes="0;.8;1" calcMode="linear"><mpath href="#arcpath"/></animateMotion><rect x="-8" y="-5" width="16" height="10" rx="3.5" fill="var(--fg)"/><rect x="2" y="-3.5" width="3.5" height="7" rx="1" fill="var(--ink)"/></g>
    <circle cx="44" cy="${py}" r="6.5" fill="var(--fg)"/><circle cx="44" cy="${py}" r="2.4" fill="var(--ink)"/>
    <rect x="307" y="${ay - 7}" width="14" height="14" fill="var(--fg)"/><rect x="311.5" y="${ay - 2.5}" width="5" height="5" fill="var(--ink)"/>
    <g font-family="Inter,sans-serif" text-anchor="middle">
      <text x="44" y="${py + 25}" fill="var(--fg)" font-size="14" font-weight="700">${pickT}</text><text x="44" y="${py + 40}" fill="var(--muted)" font-size="11">${pickLabel}</text>
      <text x="314" y="${ay + 25}" fill="var(--fg)" font-size="14" font-weight="700">${endT}</text><text x="314" y="${ay + 40}" fill="var(--muted)" font-size="11">${endLabel}</text>
    </g></svg>`;
}


/* step 1: isometric block — pins bob over your house and your tower, a car runs the road */
function isoBlock(x, y, w, d, h, top = 'var(--s3)', l = 'var(--s2)', r = 'var(--k171715)') {
  const P = (a, b, c) => `${x + (a - b) * .866},${y + (a + b) * .5 - c}`;
  return `<polygon points="${P(0, 0, h)} ${P(w, 0, h)} ${P(w, d, h)} ${P(0, d, h)}" fill="${top}"/><polygon points="${P(0, d, h)} ${P(w, d, h)} ${P(w, d, 0)} ${P(0, d, 0)}" fill="${l}"/><polygon points="${P(w, 0, h)} ${P(w, d, h)} ${P(w, d, 0)} ${P(w, 0, 0)}" fill="${r}"/>`;
}
function isoScene() {
  const pin = inner => `<path d="M0 26 C-10 14 -13 8 -13 2 A13 13 0 0 1 13 2 C13 8 10 14 0 26Z" fill="var(--fg)"/>${inner}`;
  return `<svg viewBox="0 -24 350 234" aria-hidden="true">
    <polygon points="175,40 330,129 175,218 20,129" fill="var(--k121211)"/>
    <path id="isoroad" d="M84 150 L175 98 L262 148" fill="none" stroke="var(--s3)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M84 150 L175 98 L262 148" fill="none" stroke="var(--k45433E)" stroke-width="1.2" stroke-dasharray="4 6"/>
    ${isoBlock(120, 112, 18, 18, 12)}${isoBlock(208, 166, 16, 16, 18)}${isoBlock(150, 150, 14, 14, 10)}
    ${isoBlock(60, 118, 30, 26, 22, 'var(--k3A3833)', 'var(--k2A2926)', 'var(--k201F1D)')}
    ${isoBlock(250, 74, 26, 26, 74, 'var(--k3A3833)', 'var(--k2A2926)', 'var(--k201F1D)')}
    <g><animateMotion dur="5s" repeatCount="indefinite" keyPoints="0;1;1;0;0" keyTimes="0;.42;.5;.92;1" calcMode="spline" keySplines=".4 0 .2 1;0 0 1 1;.4 0 .2 1;0 0 1 1" rotate="auto"><mpath href="#isoroad"/></animateMotion><rect x="-7" y="-4" width="14" height="8" rx="3" fill="var(--fg)"/></g>
    <g class="bob"><g transform="translate(78 44)">${pin('<circle cx="0" cy="1" r="5" fill="var(--ink)"/>')}</g></g>
    <g class="bob" style="animation-delay:.6s"><g transform="translate(262 0)">${pin('<rect x="-4" y="-3" width="8" height="8" fill="var(--ink)"/>')}</g></g>
  </svg>`;
}


/* step 2: a signpost per day — your days stand lit, the car stops at each one; tap a sign to toggle */
function weekRoad() {
  const X = i => 34 + i * 57; const sel = WEEK.map((d, i) => S.days.includes(d) ? i : -1).filter(i => i >= 0);
  const dur = 7; const n = sel.length;
  let car;
  if (n) {
    const pts = sel.map(X); const vals = n > 1 ? [...pts, pts[n - 1], pts[0]] : [pts[0], pts[0]];
    const kt = n > 1 ? [...sel.map((_, k) => +(k / (n - 1) * .8).toFixed(3)), .95, 1] : [0, 1];
    car = `<g><animateTransform attributeName="transform" type="translate" values="${vals.map(x => `${x} 104`).join(';')}" keyTimes="${kt.join(';')}" dur="${dur}s" repeatCount="indefinite" calcMode="spline" keySplines="${Array(vals.length - 1).fill('.4 0 .2 1').join(';')}"/><g transform="translate(-22 -6)">${nested(S.mode || 'cab', 44, true)}</g></g>`;
  } else car = `<g transform="translate(-30 98)">${nested(S.mode || 'cab', 44, false)}</g>`;
  return `<svg viewBox="0 0 350 150" role="group" aria-label="Office days">
    <path d="M0 122H350" stroke="var(--s3)" stroke-width="18"/><path d="M0 122H350" stroke="var(--k55524C)" stroke-width="1.2" stroke-dasharray="7 8"/>
    ${WEEK.map((d, i) => { const on = S.days.includes(d); const x = X(i);
      return `<g class="sign ${on ? 'up' : 'dn'}" data-act="day" data-v="${d}" style="--i:${i};transform-origin:${x}px 110px" role="button" aria-pressed="${on}" aria-label="${DOW[d]}">
        <rect x="${x - 26}" y="30" width="52" height="84" fill="transparent"/>
        <rect x="${x - 1.5}" y="58" width="3" height="52" fill="${on ? '#8E887C' : 'var(--k3A3833)'}"/>
        <rect x="${x - 22}" y="36" width="44" height="26" rx="6" fill="${on ? 'var(--fg)' : 'var(--s2)'}" stroke="${on ? 'none' : 'var(--k3A3833)'}"/>
        <text x="${x}" y="54" fill="${on ? 'var(--ink)' : 'var(--faint)'}" font-size="12" font-weight="800" text-anchor="middle" font-family="Inter,sans-serif">${DOW[d].toUpperCase()}</text></g>`; }).join('')}
    ${car}
  </svg>`;
}

/* clocks: leave home / at work, hands sweep when you change the time */
const handDeg = mins => [(Math.floor(norm(mins) / 60) % 12 + (norm(mins) % 60) / 60) * 30, (norm(mins) % 60) * 6];
function clockFace(cx, cy, mins, id, label) {
  const [h, m] = handDeg(mins);
  return `<g><circle cx="${cx}" cy="${cy}" r="30" fill="var(--k0E0E0D)" stroke="var(--k3A3833)" stroke-width="1.5"/>
    ${Array.from({ length: 12 }, (_, k) => { const a = k * Math.PI / 6; return `<line x1="${(cx + Math.sin(a) * 25).toFixed(1)}" y1="${(cy - Math.cos(a) * 25).toFixed(1)}" x2="${(cx + Math.sin(a) * 28).toFixed(1)}" y2="${(cy - Math.cos(a) * 28).toFixed(1)}" stroke="var(--k55524C)" stroke-width="${k % 3 ? 1 : 2}"/>`; }).join('')}
    <line id="${id}h" data-deg="${h}" class="hand" x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 15}" stroke="var(--fg)" stroke-width="3" stroke-linecap="round" style="transform-origin:${cx}px ${cy}px;transform:rotate(${h}deg)"/>
    <line id="${id}m" data-deg="${m}" class="hand" x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 22}" stroke="var(--fg)" stroke-width="2" stroke-linecap="round" style="transform-origin:${cx}px ${cy}px;transform:rotate(${m}deg)"/>
    <circle cx="${cx}" cy="${cy}" r="2.5" fill="var(--fg)"/>
    <text id="${id}t" x="${cx}" y="${cy + 48}" fill="var(--fg)" font-size="13" font-weight="700" text-anchor="middle" font-family="Inter,sans-serif">${label[0]}</text>
    <text x="${cx}" y="${cy + 63}" fill="var(--muted)" font-size="10.5" font-weight="600" text-anchor="middle" font-family="Inter,sans-serif">${label[1]}</text></g>`;
}

/* ================= screens ================= */
function plain(title, body, foot) {
  return `<div class="view plain">
    <div class="bar"><button class="iconbtn" data-act="back" aria-label="Back">${ic.back()}</button><h1>${title || ''}</h1><span></span></div>
    <div class="scroll" id="scroll">${body}</div>
    ${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;
}
function mapped(mapHTML, head, body, foot, mh, backAct = 'back') {
  return `<div class="view" style="--mh:${mh}">
    <div class="mapwrap">${mapHTML}</div>
    <button class="float" data-act="${backAct}" aria-label="Back">${ic.back()}</button>
    <div class="msheet"><div class="grab"></div>${head ? `<div class="mhead">${head}</div>` : ''}
      <div class="scroll" id="scroll">${body}</div>
      ${foot ? `<div class="foot ruled">${foot}</div>` : ''}</div></div>`;
}

/* week schedule rows: the heart of the app once you're subscribed */
const ST_LABEL = { ride: 'Booked', extra: 'Extra day', skip: 'Skipped', done: 'Done', fail: 'Refunded', noshow: 'No-show', off: '' };
function weekRows(m0) {
  const s = S.sub; const today = istMidnight(now());
  const legs = legList2(s);
  return WEEK.map((d, i) => rowHTML(m0 + (d - 1) * DAY, i)).join('');
}
function rowHTML(date, i) {
  const s = S.sub; const today = istMidnight(now()); const d = wdOf(date);
  const legs = legList2(s); const after = s.type !== 'hybrid' && date >= s.end;
  {
    const c = s.cal[date] || { am: 'off', pm: 'off' };
    const off = legs.every(l => c[l] === 'off');
    const isNext = S.trip && S.trip.date === date;
    const chip = l => { const st = c[l]; if (st === 'off') return ''; const tt = tripTimes({ date, leg: l });
      return `<span class="lg ${st}">${l === 'am' ? ic.sun(13) : ic.moon(13)}<b class="num">${st === 'skip' ? 'Skipped' : st === 'fail' ? 'Refunded' : st === 'noshow' ? 'No-show' : shortM(tt.pick)}</b>${st === 'done' ? ic.check(11) : ''}</span>`; };
    const overall = off ? (date < s.start ? 'Before plan' : after ? (s.autopay ? 'Renews' : 'Plan over') : 'No office') : isNext ? 'Next' : legs.map(l => c[l]).every(x => x === 'skip') ? 'Skipped' : legs.map(l => c[l]).some(x => x === 'extra') ? 'Extra day' : legs.map(l => c[l]).every(x => ['done', 'fail', 'noshow', 'off'].includes(x)) ? 'Done' : 'Booked';
    return `<button class="wrow ${off ? 'off' : ''} ${date === today ? 'today' : ''} ${date < today ? 'past' : ''} ${isNext ? 'next' : ''}" style="--i:${i}" data-act="sheetDay" data-v="${date}" aria-label="${fDay(date)}: ${overall}">
      <span class="wd"><small>${DOW[d].toUpperCase()}</small><b class="num">${ist(date).getUTCDate()}</b></span>
      <span class="wt">${off ? `<span class="nr">${date < s.start ? 'Plan starts ' + fDate(s.start) : after ? (s.autopay ? `Plan renews ${fDate(s.end)}` : `Plan ended ${fDate(s.end - DAY)}`) : 'Not an office day · add a ride'}</span>` : legs.map(chip).join('')}</span>
      <span class="ws">${overall}</span></button>`;
  }
}
function maxWk() {
  const s = S.sub; if (s.type === 'hybrid') return 1;
  const first = Math.max(weekMonday(s.start), weekMonday(now()));
  return Math.max(0, Math.round((weekMonday(s.end - DAY) - first) / (7 * DAY)));
}
function weekNo(m0) { const s = S.sub; return Math.round((m0 - weekMonday(s.start)) / (7 * DAY)) + 1; }
const planWeeksN = s => Math.round((weekMonday(s.end - DAY) - weekMonday(s.start)) / (7 * DAY)) + 1;
function shownWeekMon() {
  const s = S.sub; let m0 = Math.max(weekMonday(s.start), weekMonday(now())) + S.wkOff * 7 * DAY;
  return m0;
}
function vHome() {
  const s = S.sub, t = S.trip;
  if (!s) {
    const f = S.from, w = S.to; const both = f && w; const hasDays = S.days.length > 0;
    const slot = (v, ph, cls = '') => v ? `<b class="np-v ${cls}">${esc(v)}</b>` : `<b class="np-ph ${cls}">${ph}</b>`;
    const row = (k, icon, label, v, ph) => `<button class="np-in ${v ? 'set' : ''}" data-act="homeField" data-v="${k}"><span class="np-ic">${icon}</span><span class="np-l"><small>${label}</small><b>${v ? esc(v) : ph}</b></span>${v ? `<span class="np-ok">${ic.check(14)}</span>` : ic.chev(16)}</button>`;
    return `<div class="view plain">
    <div class="scroll" id="scroll" style="padding:12px 20px 110px">
      <div class="nhero">${heroSVG(true)}</div>
      <div class="np-q"><small>${both ? (hasDays ? 'STEP 3 OF 3' : 'STEP 2 OF 3') : 'STEP 1 OF 3'}</small><h2>${both ? (hasDays ? 'Last, pick your plan.' : 'Now, your days and times.') : 'Where do you go every day?'}</h2></div>
      ${row('from', ic.home(18), 'Home', f && f.name, 'Add your home')}
      ${row('to', ic.tower(18), 'Work', w && w.name, 'Add your office')}
      <button class="cta" data-act="${both ? 'homeNext' : 'homeField'}" data-v="${both ? (hasDays ? 'plan' : 'days') : f ? 'to' : 'from'}" style="margin-top:18px">${both ? (hasDays ? 'Next: my plan' : 'Next: my days') : f ? 'Add my office' : 'Add my home'}</button>
    </div>
    ${tabbarHTML('ride')}</div>`;
  }
  const tr = t ? tripTimes(t) : null;
  const m0 = shownWeekMon(); const left = s.rides - s.used;
  const dv = s.mode === 'auto' ? ADRIVER : DRIVER;
  if (t && t.stage === 'arrived') return `<div class="view plain night">
    <div class="scroll" id="scroll" style="padding:24px 20px 110px;text-align:center">
      <div class="out-t num">${fMin(tr.pick)}</div><h2 class="out-h">Your ${s.mode === 'auto' ? 'auto' : 'car'}<br>is outside.</h2>
      <div class="out-plate num">${dv.plate}</div><p class="out-s">${dv.car} · ${dv.name}</p>
      <div class="out-ring"><svg viewBox="0 0 120 120" width="132"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--k2A2926)" stroke-width="6"/><circle cx="60" cy="60" r="52" fill="none" stroke="var(--fg)" stroke-width="6" stroke-linecap="round" pathLength="1" stroke-dasharray="1" class="out-wait" transform="rotate(-90 60 60)"/></svg><div><b class="num">5 min</b><small>free wait, till ${fMin(tr.pick + CFG.freeWait)}</small></div></div>
      <div class="out-btns"><button class="cta" data-act="openTrip">I'm coming · Start PIN</button><button class="textbtn" data-act="call">Call ${dv.name}</button></div>
    </div>${tabbarHTML('ride')}</div>`;
  const liveWay = t && t.stage === 'onway' ? `<button class="way" data-act="openTrip"><div class="way-t"><span class="b-live"></span><small>ON THE WAY</small></div>
      <b class="way-b num">4 min</b><span class="way-s">${dv.name} is coming to ${esc((t.leg === 'am' ? s.from : s.to).name)}</span>
      <span class="way-r"><span class="way-h">${t.leg === 'am' ? ic.home(16) : ic.tower(16)}</span><span class="way-l"><i></i></span></span>
      <span class="way-d"><span class="b-av">${dv.name[0]}</span><span><b>${dv.name}</b><small>${dv.car} · ${dv.plate}</small></span>${ic.chev(16)}</span></button>` : '';
  return `<div class="view">
    <div class="hstage"><div class="lbl">${s.type === 'hybrid' ? `Hybrid · ${s.minDays} days a week` : `${daysLabel(s.days)} · every week`}</div>${heroSVG()}</div>
    <div class="hsheet"><div class="grab"></div><div class="scroll" id="scroll">
      ${liveWay}${t && !liveWay ? `<button class="arc" data-act="go" data-v="trip" aria-label="Open your next ride">${commuteArc(t.leg === 'am' ? 'Pickup · Home' : 'Pickup · Work', t.leg === 'am' ? 'At work' : 'At home', shortM(tr.pick), shortM(tr.drop), `Next · ${relDay(t.date)} · ${tripChip(t)}`)}</button>` : ''}
      <button class="seeall" data-act="tab" data-v="week">All my rides ${ic.chev(14)}</button>
      <div class="planbar"><span>${ic.repeat(16)}<span><b>${planName(s.plan)} · ${modeName(s.mode)}</b><small class="num">${left} rides left · ${s.autopay ? 'renews' : 'ends'} ${fDate(s.end)}</small></span></span><button data-act="sheet" data-v="plan">Manage</button></div>
    </div></div>
    ${tabbarHTML('ride')}</div>`;
}

/* ----- Rides tab: the week, day by day ----- */
function vWeek() {
  const s = S.sub;
  if (!s) return `<div class="view plain">
    <div class="scroll" id="scroll" style="padding:12px 20px 110px">
      <h1 class="title">My rides</h1>
      <div class="empty" style="margin-top:28px"><b>No rides yet</b>Set up your commute once and your rides show up here.<div style="margin-top:14px"><button class="cta" data-act="startSetup">Set up my week</button></div></div>
    </div>${tabbarHTML('week')}</div>`;
  const m0 = shownWeekMon();
  return `<div class="view plain">
    <div class="scroll" id="scroll" style="padding:12px 16px 110px">
      <h1 class="title" style="margin:6px 4px 14px">My rides</h1>
      <div class="wkh"><div><small>${s.type === 'hybrid' ? 'Your week' : `Week ${weekNo(m0)} of ${planWeeksN(s)}`}</small><b class="num">${fDate(m0)} – ${fDate(m0 + 5 * DAY)}</b></div>
        <span class="wkn"><button data-act="wk" data-v="-1" aria-label="Previous week" ${S.wkOff <= 0 ? 'disabled' : ''}>${ic.chevL(14)}</button><button data-act="wk" data-v="1" aria-label="Next week" ${S.wkOff >= maxWk() ? 'disabled' : ''}>${ic.chev(14)}</button></span></div>

      ${s.type === 'hybrid' ? `<button class="pickcard" data-act="sheet" data-v="pickweek"><span><b>${S.pickNext ? `Next week: ${daysLabel(S.pickNext)}` : 'Pick next week\'s days'}</b><small>${S.pickNext ? 'Change until Sunday 11:59 pm' : `By Sunday 11:59 pm · or ${daysLabel(s.days)} repeat`}</small></span><span class="go">${S.pickNext ? 'Change' : 'Pick'}</span></button>` : ''}
      <div class="wlist">${weekRows(m0)}</div>
    </div>${tabbarHTML('week')}</div>`;
}

/* ----- route: home + office ----- */
function vRoute() {
  const f = S.field;
  const short = S.from && S.to && kmBetween(S.from, S.to) < CFG.minKm;
  const same = S.from && S.to && S.from.id === S.to.id;
  if (f === 'none' && S.from && S.to && !short && !same) return plain(stepT(1), `
    <div class="isoart">${isoScene()}</div>
    <h2 class="title" style="margin-top:4px">Where do you go<br>every day?</h2>
    <button class="fld" data-act="editField" data-v="from"><span class="fi">${ic.home(18)}</span><span><small>Home</small><b>${esc(placeLabel(S.from) === 'Home' ? S.from.name : placeLabel(S.from))}</b><em>${esc(S.from.addr)}</em></span><span class="fe">${I('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 15)}</span></button>
    <button class="fld" data-act="editField" data-v="to"><span class="fi">${ic.work(18)}</span><span><small>Work</small><b>${esc(placeLabel(S.to) === 'Work' ? S.to.name : placeLabel(S.to))}</b><em>${esc(S.to.addr)}</em></span><span class="fe">${I('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 15)}</span></button>`,
    `<button class="cta" data-act="next" data-v="route">${S.editing ? 'Save' : 'Next'}</button>`);
  return plain(stepT(1), `
    <h2 class="title">Where do you go every day?</h2>
    <div class="plan" style="margin-top:14px">
      <div class="rail"><i class="c"></i><i class="l"></i><i class="q"></i></div>
      <label class="inp ${f === 'from' ? 'focus' : ''}"><span class="lbl2">HOME</span><input id="qf" type="text" placeholder="Where you live" autocomplete="off" value="${f === 'from' ? esc(S.q) : S.from ? esc(placeLabel(S.from)) : ''}" aria-label="Home address"></label>
      <label class="inp ${f === 'to' ? 'focus' : ''}"><span class="lbl2">WORK</span><input id="qt" type="text" placeholder="Your office" autocomplete="off" value="${f === 'to' ? esc(S.q) : S.to ? esc(placeLabel(S.to)) : ''}" aria-label="Office address"></label>
    </div>
    ${same ? `<p class="err-line">${ic.alert(16)}<span>Home and work can't be the same place.</span></p>` : short ? `<p class="err-line">${ic.alert(16)}<span>This trip is under ${CFG.minKm} km. We don't run trips that short.</span></p>` : ''}
    <div class="divider"></div>
    <div id="results">${resultsHTML()}</div>`,
    S.from && S.to && !short && !same ? `<button class="cta" data-act="next" data-v="route">${S.editing ? 'Save' : 'Next'}</button>` : '');
}
function resultsHTML() {
  const q = S.field === 'none' ? '' : S.q.trim().toLowerCase(); const kind = S.field === 'from' ? 'home' : 'office';
  if (!q) {
    const sug = PLACES.filter(p => p.kind === kind).slice(0, 6);
    return `<div class="list">${SAVED.map(p => placeRow(p, p.id === 'home' ? ic.home() : ic.work(), p.label)).join('')}</div>
      
      `;
  }
  const out = OUTSIDE.find(c => q.includes(c));
  if (out) return `<div class="empty"><b>${esc(out[0].toUpperCase() + out.slice(1))} is outside our area</b>We run inside Bengaluru city for now.<div style="margin-top:12px"><button class="pill" style="height:40px;padding:0 18px;border-radius:999px;background:var(--s2);font-weight:600" data-act="sheet" data-v="waitlist">Join the waitlist</button></div></div>`;
  const hits = ALL().filter(p => (p.name + ' ' + p.addr + ' ' + (p.label || '')).toLowerCase().includes(q)).slice(0, 8);
  if (!hits.length) return `<div class="empty"><b>No results in Bengaluru</b>Try an area like Bellandur, or your tech park's name.<div style="margin-top:12px"><button class="linkbtn" data-act="sheet" data-v="waitlist">Not listed? Join the waitlist</button></div></div>`;
  return `<div class="list">${hits.map(p => placeRow(p, p.label ? (p.id === 'home' ? ic.home() : ic.work()) : p.kind === 'office' ? ic.tower() : ic.pin(), p.label || p.name)).join('')}</div>`;
}
const placeRow = (p, icon, title) => { const other = S.field === 'from' ? S.to : S.from; return `<button class="li" data-act="place" data-v="${p.id}"><span class="icd"><span class="ic">${icon}</span>${other && other.id !== p.id ? kmBetween(p, other) + ' km' : ''}</span><div><div class="t">${esc(title)}</div><div class="s">${esc(p.addr)}</div></div><span></span></button>`; };

/* ----- days ----- */
function vDays() {
  const hy = S.type === 'hybrid';
  const n = S.days.length;
  const rides = S.am.length + S.pm.length;
  const ok = rides > 0 && (hy ? n === S.minDays : n >= 3);
  const msg = !rides ? 'Pick at least one ride.' : hy ? (n !== S.minDays ? `Your plan is ${S.minDays} office days. ${n} picked.` : '') : (n < 3 ? `Going in ${n === 0 ? 'no' : n} day${n === 1 ? '' : 's'}? Pick at least 3, or choose Hybrid.` : '');
  const km = S.from && S.to ? kmBetween(S.from, S.to) : 7;
  return plain(stepT(2), `
    <h2 class="title">Your weekly rides</h2>
    <div class="board" role="group" aria-label="Rides by day">
      <div class="bh"><span>DAY</span><span>${ic.sun(12)} REACH WORK</span><span>${ic.moon(12)} LEAVE WORK</span></div>
      ${WEEK.map((d, i) => { const a = S.am.includes(d), p = S.pm.includes(d);
        return `<div class="br"><span class="dl">${DOW[d].toUpperCase()}</span>
          <button class="flap ${a ? 'on' : ''}" data-act="leg" data-v="${d}|am" aria-pressed="${a}" aria-label="${DOW[d]} to work${a ? ', reach by ' + fMin(arriveFor(d)) : ''}" style="--i:${i}">${a ? `<b class="num">${shortM(arriveFor(d))}<small>${fMin(arriveFor(d)).slice(-2)}</small></b>` : `<b class="add">+</b>`}</button>
          <button class="flap ${p ? 'on' : ''}" data-act="leg" data-v="${d}|pm" aria-pressed="${p}" aria-label="${DOW[d]} back home${p ? ', leave at ' + fMin(leaveFor(d)) : ''}" style="--i:${i + 6}">${p ? `<b class="num">${shortM(leaveFor(d))}<small>${fMin(leaveFor(d)).slice(-2)}</small></b>` : `<b class="add">+</b>`}</button></div>`; }).join('')}
    </div>
    <div class="tot"><b>${rides}</b> rides a week</div>
    ${msg ? `<p class="err-line">${ic.alert(16)}<span>${msg}</span></p>` : ''}
    <div class="toggle" role="group" aria-label="Office pattern" style="margin-top:14px">
      <button data-act="type" data-v="daily" aria-pressed="${!hy}">Daily office</button>
      <button data-act="type" data-v="hybrid" aria-pressed="${hy}">Hybrid</button>
    </div>
    ${hy ? `<div class="qlab">Office days a week</div>
      <div class="toggle t3" role="group" aria-label="Office days a week">${[2, 3, 4].map(k => `<button data-act="minDays" data-v="${k}" aria-pressed="${S.minDays === k}">${k} days</button>`).join('')}</div>
      <p class="note-line">${ic.cal(16)}<span>Change days each Sunday, or these repeat.</span></p>` : ''}`,
    `<button class="cta" data-act="next" data-v="days" ${ok ? '' : 'disabled'}>${S.editing ? 'Save' : 'Next'}</button>`);
}

/* ----- times ----- */
const arriveOpts = () => (S.shift ? [300, 330, 360, 390, 420] : []).concat([450, 480, 510, 540, 570, 600, 630, 660]);
const leaveOpts = () => [1020, 1050, 1080, 1110, 1140, 1170, 1200, 1230].concat(S.shift ? [1290, 1350, 1380, 1410, 30, 60] : []);
function vTimes() {
  const km = kmBetween(S.from, S.to);
  const am = S.legs !== 'pm', pm = S.legs !== 'am';
  const pick = am ? amPick(km, S.arrive) : S.leave;
  const end = am ? S.arrive : S.leave + driveMin(km, S.leave);
  const custom = Object.keys(S.perDay).length;
  return plain(stepT(3), `
    <h2 class="title">${am ? 'When do you need to be at work?' : 'When do you leave work?'}</h2>
    <p class="sub">${esc(placeLabel(S.from))} → ${esc(placeLabel(S.to))} · ${km} km</p>
    <div class="clocks" aria-hidden="true">
      <svg viewBox="0 0 358 206" width="100%" height="100%">
        ${clockFace(64, 50, pick, 'k1', [fMin(pick), am ? 'PICKUP · HOME' : 'PICKUP · WORK'])}${clockFace(294, 50, end, 'k2', [fMin(end), am ? 'AT WORK' : 'AT HOME'])}
        <path d="M0 184H400" stroke="var(--s3)" stroke-width="1.5"/>
        ${am ? `${houseG(28, 136, .74)}${towerG(276, 118, .66, '')}` : `${towerG(30, 118, .66, '')}${houseG(282, 136, .74)}`}
      </svg>
      <div class="carx" ${am ? '' : 'style="animation-direction:normal"'}>${vehSVG(S.mode, 'var(--fg)', 62, true)}</div>
    </div>
    ${am ? `<div class="lrh"><span>PICKUP</span><span></span><span>AT WORK BY</span><span></span></div>
    <div role="radiogroup" aria-label="Arrive at work by">
    ${arriveOpts().map(a => { const pk = amPick(km, a); return `<button class="lr" role="radio" aria-checked="${S.arrive === a}" data-act="arrive" data-v="${a}"><div><b class="num">${fMin(pk)}</b><small>${isNightM(pk) ? 'Night rate' : `${hm(a - pk)} before`}</small></div><span style="color:var(--faint);display:flex">${ic.chev(16)}</span><div><b class="num">${fMin(a)}</b><small>${isPeakM(a - 30) ? 'Peak traffic' : 'Lighter traffic'}</small></div><span class="rad"></span></button>`; }).join('')}
    </div>
    <p class="note-line">${ic.repeat(16)}<span>${custom ? `${custom} day${custom > 1 ? 's have' : ' has'} a different time. ` : ''}<button class="linkbtn" data-act="sheet" data-v="perday">${custom ? 'Change' : 'Different time on some days?'}</button></span></p>` : ''}
    ${pm ? `<div class="qlab">${am ? 'Leaving work at' : 'Pickup from work'}</div>
    <div class="tchips" role="radiogroup" aria-label="Leave work at">${leaveOpts().map(m => `<button role="radio" data-act="leave" data-v="${m}" aria-pressed="${S.leave === m}">${fMin(m)}${isNightM(m) ? ' <small>NIGHT</small>' : ''}</button>`).join('')}</div>` : ''}
    <p class="note-line">${ic.clock(16)}<span>${S.shift ? 'Night rides (11 pm–6 am) cost 15% more. ' : ''}<button class="linkbtn" data-act="shiftToggle">${S.shift ? 'Hide extra times' : 'Early or night shift?'}</button></span></p>`,
    `<button class="cta" data-act="next" data-v="times">${S.editing ? 'Save' : 'Next'}</button>`);
}
function updClocks(prevPick, prevEnd) {
  const km = kmBetween(S.from, S.to); const am = S.legs !== 'pm';
  const pick = am ? amPick(km, S.arrive) : S.leave, end = am ? S.arrive : S.leave + driveMin(km, S.leave);
  const sweep = (id, from, to) => { let d = norm(to) - norm(from); if (d > 720) d -= 1440; if (d < -720) d += 1440;
    const m = document.getElementById(id + 'm'), h = document.getElementById(id + 'h'); if (!m) return;
    const nm = +m.dataset.deg + d * 6, nh = +h.dataset.deg + d * .5; m.dataset.deg = nm; h.dataset.deg = nh;
    m.style.transform = `rotate(${nm}deg)`; h.style.transform = `rotate(${nh}deg)`; document.getElementById(id + 't').textContent = fMin(to); };
  sweep('k1', prevPick, pick); sweep('k2', prevEnd, end);
}
const clockNow = () => { const km = kmBetween(S.from, S.to); const am = S.legs !== 'pm'; return am ? [amPick(km, S.arrive), S.arrive] : [S.leave, S.leave + driveMin(km, S.leave)]; };

/* ----- ride: cab or auto ----- */
function vRide() {
  const ready = S.quoteState === 'ready';
  const q = quote('cab'), qa = quote('auto');
  const am = S.legs !== 'pm';
  let body;
  if (!ready) body = `<div class="prods" aria-busy="true"><div class="skel"></div><div class="skel"></div></div>`;
  else {
    const nc = demo.noCab;
    const longAuto = q.km > 12;
    body = `<div class="tline num" aria-label="Your day">
        ${am ? `<span><b>${shortM(q.pickAm)}</b> pickup</span><i></i><span><b>${shortM(S.arrive)}</b> at work</span>` : ''}${am && S.legs === 'both' ? '<i></i>' : ''}${S.legs !== 'am' ? `<span><b>${shortM(S.leave)}</b> ${am ? 'home' : 'pickup'}</span>` : ''}
      </div>
      <div class="prods" role="radiogroup" aria-label="Ride options">
        <button class="prod" role="radio" aria-checked="${S.mode === 'cab'}" data-act="mode" data-v="cab" ${nc ? 'disabled' : ''}>
          <span class="pimg">${carSVG('var(--car)')}</span>
          <span class="pmain"><span class="pname">Private cab <small>${ic.user(13)} 4</small></span><span class="pline num">${nc ? `No cab free at ${fMin(q.pickAm)}` : am ? `${fMin(q.pickAm)} pickup` : `${fMin(S.leave)} pickup`}</span></span>
          <span class="pprice num">${nc ? '<small class="na">Unavailable</small>' : `${inr(q.perRide)}<small class="na">per ride</small>`}</span>
        </button>
        <button class="prod" role="radio" aria-checked="${S.mode === 'auto'}" data-act="mode" data-v="auto">
          <span class="pimg">${autoSVG('var(--car-auto)')}</span>
          <span class="pmain"><span class="pname">Private auto <small>${ic.user(13)} 3</small></span><span class="pline num">${am ? `${fMin(amPick(qa.km, S.arrive))} pickup` : `${fMin(S.leave)} pickup`}</span></span>
          <span class="pprice num">${inr(qa.perRide)}<small class="na">per ride</small></span>
        </button>
        ${nc ? `<p class="note-line" style="margin-top:6px">${ic.info(16)}<span>Cabs are full for a ${fMin(S.arrive)} arrival. Take an auto, or <button class="linkbtn" data-act="edit2" data-v="days">pick another time</button>.</span></p>` : ''}
        ${S.mode === 'auto' && longAuto ? `<p class="note-line" style="margin:2px 4px 4px">${ic.info(15)}<span>${q.km} km is a long auto ride, about ${hm(driveMin(q.km, S.arrive - 30))} in peak traffic. Open sides, no AC.</span></p>` : ''}
      </div>`;
  }
  const pick = am ? q.pickAm : S.leave;
  const map = mapSVG(am ? S.from : S.to, am ? S.to : S.from, { vh: 330, pickupLabel: ready ? `Pickup ${fMin(pick)}` : null, destLabel: am ? `Work by ${fMin(S.arrive)}` : 'Home' });
  return mapped(map, `<b>Cab or auto, every day?</b><small class="num">${q.km} km · about ${hm(q.drive)} in ${isPeakM(S.arrive - 30) ? 'peak ' : ''}traffic</small>`, body,
    `<button class="cta" data-act="next" data-v="ride" ${ready && !(demo.noCab && S.mode === 'cab') ? '' : 'disabled'}>${S.editing ? 'Save' : `Choose ${S.mode === 'auto' ? 'auto' : 'cab'}`}</button>`, '40%');
}

/* ----- plan: vehicle + length on one page ----- */
function vPlan() {
  const ready = S.quoteState === 'ready'; const hy = S.type === 'hybrid';
  const plans = hy ? ['week'] : ['week', 'month'];
  const starts = startOptions(); const nc = demo.noCab;
  if (S.quoteState === 'error') return plain(stepT(3), `<h2 class="title">Pick your plan</h2>${offlineLine('Getting your price')}`, `<button class="cta" data-act="retryQuote">Try again</button>`);
  if (!ready) return plain(stepT(3), `<h2 class="title">Pick your plan</h2><p class="sub">Working out your price…</p>
    <div class="vsw" aria-busy="true"><div class="skel" style="height:118px"></div><div class="skel" style="height:118px"></div></div><div class="skel" style="height:64px;margin-top:14px"></div><div class="skel" style="height:64px;margin-top:8px"></div>`,
    `<button class="cta" disabled>Review</button>`);
  const qc = quote('cab'), qa = quote('auto'); const q = quote();
  const vcard = (m, qq) => { const off = m === 'cab' && nc;
    return `<button class="vcard" role="radio" aria-checked="${S.mode === m}" data-act="mode" data-v="${m}" ${off ? 'disabled' : ''}>
      <span class="vimg">${m === 'cab' ? carSVG('var(--fg)', 70) : autoSVG('var(--fg)', 70)}</span><b>${m === 'cab' ? 'Cab' : 'Auto'}</b>
      <small>${m === 'cab' ? '4 seats · AC sedan' : '3 seats · e-auto'}</small><span class="vpr num">${off ? 'Full at this time' : `${inr(qq.perRide)} a ride`}</span></button>`; };
  return plain(stepT(3), `
    <h2 class="title">Pick your plan</h2>
    <div class="vsw" role="radiogroup" aria-label="Vehicle">${vcard('cab', qc)}${vcard('auto', qa)}</div>
    ${nc ? `<p class="note-line">${ic.info(16)}<span>Cabs are full for a ${fMin(S.arrive)} arrival. Take an auto, or <button class="linkbtn" data-act="edit2" data-v="days">pick another time</button>.</span></p>` : ''}
    ${S.mode === 'auto' && q.km > 12 ? `<p class="note-line">${ic.info(15)}<span>${q.km} km is a long auto ride, about ${hm(driveMin(q.km, S.arrive - 30))} in peak traffic. Open sides, no AC.</span></p>` : ''}
    <div class="plist" role="radiogroup" aria-label="Plan length">
      ${plans.map(p => { const t = planTotal(p, q); const on = hy || S.plan === p; return `<button class="pl2" role="radio" aria-checked="${on}" data-act="plan" data-v="${p}">
        <span><b>${hy ? 'Weekly' : planName(p)}${p === 'month' ? '<i class="badge">Popular</i>' : ''}</b><small class="num">${t.rides} rides · ${inr(t.per)} each</small></span>
        <span class="pl2r num"><b>${inr(t.total)}</b>${t.disc ? `<small class="sv">Save ${inr(t.gross - t.total)}</small>` : `<small>${hy ? 'every week' : 'no discount'}</small>`}</span></button>`; }).join('')}
    </div>
    <button class="frow" data-act="sheet" data-v="start" ${starts.length ? '' : 'disabled'} aria-label="Change first ride date"><span class="frl">First ride</span><span class="frv">${S.start ? (relDay(S.start) === 'Tomorrow' ? `Tomorrow, ${fDay(S.start)}` : fDay(S.start)) : 'Pick a day'}</span><u>Change</u></button>
    <button class="swrow" role="switch" aria-checked="${S.autopay}" data-act="autopay" style="margin-top:14px"><span class="tl">Renew automatically<small>${hy ? 'Charged Sunday night' : 'Reminder 3 days before'}</small></span><span class="sw" aria-hidden="true"></span></button>`,
    `<button class="cta" data-act="next" data-v="plan" ${S.start && !(nc && S.mode === 'cab') ? '' : 'disabled'}>${S.editing ? 'Save' : 'Review'}</button>`);
}

/* ----- review (ticket) ----- */
function vReview() {
  const q = quote(); const t = planTotal(S.plan, q); const hy = S.type === 'hybrid';
  const am = S.legs !== 'pm';
  const useWallet = Math.min(S.wallet, t.total); const pay = t.total - useWallet;
  return plain('', `
    <h2 class="title">Your ${hy || S.plan === 'week' ? 'weekly' : 'monthly'} commute</h2>
    <p class="sub num">${hy ? 'Week to week' : `${fDate(S.start)} – ${fDate(S.start + t.weeks * 7 * DAY - DAY)}`}</p>
    <div class="tk">
      <div class="tk-top">
        <button class="tkf" data-act="edit" data-v="${am ? 'days' : 'route'}" aria-label="Change pickup"><b class="num">${am ? fMin(q.pickAm) : esc(placeLabel(S.to))}</b><small>${am ? `Pickup · ${esc(placeLabel(S.from))}` : 'Pickup'}</small></button>
        <span class="tk-mid" aria-hidden="true"><i></i>${ic.repeat(14)}<i></i></span>
        <button class="tkf r" data-act="edit" data-v="days" aria-label="Change times"><b class="num">${am ? fMin(S.arrive) : fMin(S.leave)}</b><small>${am ? `At ${esc(placeLabel(S.to))}` : 'Leave work'}</small></button>
      </div>
      <div class="tk-grid">
        <button data-act="edit" data-v="days" aria-label="Change days"><b>${hy ? `${S.minDays} days` : daysLabel(S.days)}</b><small>${S.am.join() === S.pm.join() || !S.am.length || !S.pm.length ? (hy ? 'Hybrid, weekly' : 'Daily office') : `${S.am.length} in · ${S.pm.length} home`}</small></button>
        <button data-act="edit" data-v="plan" aria-label="Change ride"><b>${S.mode === 'auto' ? 'Auto' : 'Cab'}</b><small>${S.legs === 'both' ? `Back ${fMin(S.leave)}` : legsName(S.legs)}</small></button>
        <button data-act="edit" data-v="plan" aria-label="Change plan"><b>${planName(S.plan)}</b><small>From ${fDate(S.start)}</small></button>
      </div>
      <div class="tk-tear"></div>
      <div class="tk-foot num"><span>${t.rides} rides · ${inr(t.per)} each${t.disc ? `<em>Save ${inr(t.gross - t.total)}</em>` : ''}</span><b>${inr(t.total)}</b></div>
    </div>
    ${useWallet ? `<p class="fine" style="text-align:center;margin-top:2px">${inr(useWallet)} from your wallet, ${inr(pay)} to pay.</p>` : ''}`,
    `${S.payError ? `<div class="alert" role="alert">${ic.alert()}<span><b>Payment didn't go through.</b> You haven't been charged. Try again or change the payment method.</span></div>` : ''}
     <button class="payrow" data-act="sheet" data-v="pay"><span class="pi">${payIcon(S.pay)}</span><span class="sp">${payName(S.pay)}${S.autopay ? ' · AutoPay on' : ''}</span><span class="chev">${ic.chev()}</span></button>
     <button class="cta ${S.submitting ? 'busy' : ''}" data-act="book" ${S.submitting ? 'disabled' : ''}>${S.submitting ? '<span class="spin"></span>Setting up' : `Pay ${inr(pay)}`}</button>`);
}

/* ----- done ----- */
function vDone() {
  const s = S.sub; const t = S.trip; const tt = tripTimes(t);
  const steps = [['Paid', 'Done'], ['Driver', `${CFG.remindAt}, ${fDate(t.date - DAY)}`], ['Pickup', `${shortM(tt.pick)}, ${fDate(t.date)}`], ['Every day', s.type === 'hybrid' ? 'Pick days Sun' : daysLabel(s.days)]];
  return `<div class="view plain"><div class="scroll" id="scroll">
    <div class="doneh"><div class="mk">${ic.check(32)}</div><h2>Your ${s.type === 'hybrid' || s.plan === 'week' ? 'week is' : 'month is'} booked</h2><p class="sub num">${planName(s.plan)} · ${modeName(s.mode)}</p></div>
    <div class="dv">
      <div class="dv-r num"><span><b>${fMin(tt.pick)}</b><small>Pickup · ${relDay(t.date)}</small></span><span class="r"><b>${fMin(tt.drop)}</b><small>${t.leg === 'am' ? 'At work' : 'At home'}</small></span></div>
      <div class="dv-road"><i></i><span class="dv-car">${vehSVG(s.mode, 'var(--fg)', 46)}</span><span class="dv-end">${t.leg === 'am' ? ic.tower(15) : ic.home(15)}</span></div>
      <div class="dv-f num">${inr(s.paid)} paid · ${s.rides} rides · ${s.autopay ? 'renews automatically' : 'renew manually'}</div>
    </div>
    <ol class="dtrack" style="--n:${steps.length}">${steps.map(([a, b], i) => `<li class="${i === 0 ? 'done' : i === 1 ? 'now' : ''}" style="--i:${i}"><span class="nd">${i === 0 ? ic.check(11) : ''}</span><b>${a}</b><small class="num">${b}</small></li>`).join('')}</ol>
    <p class="fine" style="text-align:center;margin-top:22px">Skip a day by 8 pm the night before.</p>
  </div><div class="foot"><button class="cta" data-act="tab" data-v="week">See my rides</button></div></div>`;
}

const firstDays = (s, n) => Object.keys(s.cal).map(Number).sort((a, b) => a - b).filter(d => d >= s.start && legList2(s).some(l => s.cal[d][l] !== 'off')).slice(0, n);
/* ================= subscription calendar ================= */
const weekMonday = ms => { const d = istMidnight(ms); return d - ((wdOf(d) + 6) % 7) * DAY; };
function buildCal(sub) {
  const cal = {}; const m0 = weekMonday(sub.start); const hy = sub.type === 'hybrid';
  const nW = hy ? 3 : Math.ceil((sub.end - m0) / (7 * DAY));
  for (let w = 0; w < nW; w++) for (const d of WEEK) {
    const date = m0 + (w * 7 + d - 1) * DAY;
    const active = sub.days.includes(d) && date >= sub.start && (hy || date < sub.end);
    cal[date] = { am: active && (sub.am || sub.days).includes(d) ? 'ride' : 'off', pm: active && (sub.pm || sub.days).includes(d) ? 'ride' : 'off', repeat: sub.type === 'hybrid' && w > 0 && active };
  }
  return cal;
}
function tripTimes(t) {
  const s = S.sub; const c = s.cal[t.date] || {};
  const arrive = c.amArrive != null ? c.amArrive : s.perDay[wdOf(t.date)] != null ? s.perDay[wdOf(t.date)] : s.arrive;
  if (t.leg === 'am') { const pick = amPick(s.km, arrive); return { pick, drop: arrive, from: s.from, to: s.to }; }
  const leave = (c.pmShift || 0) + subLeave(s, wdOf(t.date)) + (c.pmEarly ? -c.pmEarly : 0);
  return { pick: leave, drop: leave + driveMin(s.km, leave), from: s.to, to: s.from };
}
const legAt = (date, leg, minOfDay) => istMidnight(date) + norm(minOfDay) * MIN + (minOfDay < 300 && leg === 'pm' ? DAY : 0);
function pickupMs(date, leg) { const t = tripTimes({ date, leg }); return legAt(date, leg, t.pick); }
function skipCutoff(date, leg) { return leg === 'am' ? istMidnight(date) - DAY + CFG.skipCutoffHour * HR : pickupMs(date, leg) - CFG.eveSkipH * HR; }
function nextLeg(after) {
  const ds = Object.keys(S.sub.cal).map(Number).sort((a, b) => a - b);
  for (const d of ds) for (const leg of ['am', 'pm']) {
    const st = S.sub.cal[d][leg];
    if ((st === 'ride' || st === 'extra') && (!after || d > after.date || (d === after.date && leg === 'pm' && after.leg === 'am'))) return { date: d, leg, stage: 'planned', pin: String(1000 + Math.floor(Math.random() * 9000)), endPin: String(1000 + Math.floor(Math.random() * 9000)) };
  }
  return null;
}
function firstPmDate() { const ds = Object.keys(S.sub.cal).map(Number).sort((a, b) => a - b); return ds.find(d => ['ride', 'extra'].includes(S.sub.cal[d].pm) && pickupMs(d, 'pm') - CFG.shiftCutoffH * HR > now()) || ds[0]; }

/* ----- trip (one ride) ----- */
const DRIVER = { name: 'Ravi', car: 'White Tata Tigor', plate: 'KA 03 AB 4821', rating: '4.92' };
const ADRIVER = { name: 'Manju', car: 'Green e-auto', plate: 'KA 51 C 7720', rating: '4.88' };
const TSTAGES = ['planned', 'assigned', 'onway', 'arrived', 'onboard', 'completed'];
function vTrip() {
  const s = S.sub, t = S.trip; const tt = tripTimes(t); const dv = s.mode === 'auto' ? ADRIVER : DRIVER;
  const si = TSTAGES.indexOf(t.stage); const term = ['completed', 'failed', 'noshow'].includes(t.stage);
  const amLeg = t.leg === 'am'; const dest = amLeg ? 'work' : 'home';
  const map = mapSVG(tt.from, tt.to, { vh: 320, car: ['onway', 'onboard'].includes(t.stage), carAt: t.stage === 'onboard' ? .55 : .12, pickupLabel: term ? null : `Pickup ${fMin(tt.pick)}`, destLabel: amLeg ? `Work by ${fMin(tt.drop)}` : 'Home' });
  const T = {
    planned: [`${legName(t.leg)} pickup ${relDay(t.date).toLowerCase()} at ${fMin(tt.pick)}`, `Driver and car details by ${CFG.remindAt} the night before.`],
    assigned: ['Driver assigned', `${dv.name} picks you up ${relDay(t.date).toLowerCase()} at ${fMin(tt.pick)}.`],
    onway: [`${dv.name} is 4 min away`, `Look for ${dv.plate}.`, '4 min'],
    arrived: ['Your ride is here', `Free wait of ${CFG.freeWait} min. Give ${dv.name} your start PIN.`],
    onboard: [`On the way ${dest}`, `${amLeg ? 'At work' : 'Home'} by about ${fMin(tt.drop)}. Give the end PIN when you're dropped.`],
    completed: [amLeg ? "You're at work" : "You're home", `Dropped at ${fMin(tt.drop - 6)}, ${amLeg ? '6 min early' : 'on time'}. Next ride: ${S.peek ? S.peek : 'see Rides'}.`],
    failed: ["We couldn't send a car", `This ride, ${inr(s.perRide)}, is refunded in cash to ${payName(S.pay)}. Book any cab now; we're sorry.`],
    noshow: ['Marked as no-show', `${dv.name} waited ${CFG.freeWait} min and called. This ride is used.${amLeg && s.legs === 'both' ? ' Your evening ride still runs.' : ''}`]
  }[t.stage];
  const tl = [
    ['assigned', 'Driver assigned', si >= 1 ? `${dv.name} · ${dv.plate}` : `By ${CFG.remindAt}, ${fDate(t.date - (amLeg ? DAY : 0))}`],
    ['onway', 'On the way', `About ${fMin(tt.pick - 15)}`],
    ['arrived', 'Pickup', `${fMin(tt.pick)} · start PIN`],
    ['completed', amLeg ? 'At work' : 'At home', `By ${fMin(tt.drop)} · end PIN`]
  ];
  const canSkip = !term && si < 2 && now() < skipCutoff(t.date, t.leg);
  return mapped(map, '', `
    <div class="status-h">${T[2] ? `<span class="pt">${T[2]}</span>` : ''}<h2>${['onway', 'arrived'].includes(t.stage) ? '<span class="pulse" aria-hidden="true"></span>' : ''}${T[0]}</h2><p>${T[1]}</p></div>
    ${si >= 1 && !term ? `<div class="drv"><div class="who"><span class="ava">${dv.name[0]}</span><span class="rt">★ ${dv.rating}</span><span class="car">${vehSVG(s.mode, 'var(--fg)', 70)}</span></div>
      <div><div style="text-align:right"><span class="plate"><i>IND</i>${dv.plate}</span></div><div class="cm">${dv.car}</div><div class="dn">${dv.name}</div></div></div>
      <div class="acts"><button class="msg" data-act="msg">Send a message</button><button class="call" data-act="call" aria-label="Call ${dv.name}">${ic.phone()}</button></div>` : ''}
    ${!term ? `<div class="pinrow"><div class="k"><b>${t.stage === 'onboard' ? 'End PIN' : 'Start PIN'}</b>${t.stage === 'onboard' ? 'Give it when you get out' : 'The ride starts only with this'}</div><div class="pin num">${(t.stage === 'onboard' ? t.endPin : t.pin).split('').map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</div></div>` : ''}
    ${!term && si < 3 ? `<div class="qa">${!amLeg || s.legs === 'pm' ? `<button data-act="sheetDay" data-v="${t.date}">${ic.moon(15)} Change time</button>` : `<button data-act="sheetDay" data-v="${t.date}">${ic.cal(15)} Manage day</button>`}<button data-act="skipTrip" ${canSkip ? '' : 'disabled'}>${ic.skip(15)} ${canSkip ? 'Skip ride' : 'Skips closed'}</button></div>` : ''}
    ${!term ? `<div class="sect" style="margin-top:18px">This ride</div>
    <ol class="steps">${tl.map(([k, a, b]) => { const i = TSTAGES.indexOf(k); const cls = i <= si ? 'done' : (i === si + 1 || (k === 'arrived' && si === 2)) ? 'now' : 'up'; return `<li class="${cls}"><span class="nd">${cls === 'done' ? ic.check(12) : ''}</span><div><div class="tt">${a}</div><div class="ts num">${esc(b)}</div></div></li>`; }).join('')}</ol>` : ''}
    <div class="rrow" style="border-top:1px solid var(--line)"><span style="color:var(--muted)">${ic.shield(18)}</span><div><div class="k">Safety</div></div><span class="sfb"><button class="e" data-act="share">Share</button><button class="e" data-act="sos">SOS</button></span></div>`,
    term ? `<button class="cta" data-act="tab" data-v="ride">Back to my rides</button>` : '',
    '40%', S.stack.length ? 'back' : 'home');
}

/* ----- Rides tab: this week ----- */
function vRides() {
  const s = S.sub;
  const head = `<h1 class="ttl">History</h1>`;
  if (!s) return `<div class="view">
    <div class="tstage">${head}
      <div class="tnext"><small>No plan yet</small><b style="font-size:22px">No rides yet</b><button class="pchip" data-act="startSetup" style="cursor:pointer">Set up my week ${ic.chev(14)}</button></div>
      ${ridesScene(null)}
    </div>
    <div class="tsheet"><div class="grab"></div><div class="scroll" id="scroll">
      <div class="tlab"><span>How it works</span></div>
      <ol class="steps">${[['Set it once', 'Home, office, days and the time you need to be there'], ['We plan the car', 'Same pickup time every day, one price, no surge'], ['Driver by 9:30 pm', 'Name, car and plate the night before each ride'], ['Skip when you need', 'Before 8 pm the night before; money comes back']].map(([a, b], i) => `<li class="${i === 0 ? 'now' : 'up'}"><span class="nd"></span><div><div class="tt">${a}</div><div class="ts">${b}</div></div></li>`).join('')}</ol>
    </div></div>${tabbarHTML('rides')}</div>`;
  const t = S.trip; const tt = t ? tripTimes(t) : null;
  const rleft = s.rides - s.used;
  const nextWeekMon = weekMonday(now()) + 7 * DAY;
  const showPick = s.type === 'hybrid';
  return `<div class="view">
    <div class="tstage">${head}
      ${t ? `<button class="tnext" data-act="go" data-v="trip" aria-label="Open your next ride"><small>${fDay(t.date)} · ${legName(t.leg).toLowerCase()}</small><b class="num">${fMin(tt.pick)}</b><span class="pchip"><span class="live"></span>${tripChip(t)}</span></button>`
        : `<div class="tnext"><small>Plan finished</small><b style="font-size:22px">No more rides</b><button class="pchip" data-act="sheet" data-v="plan" style="cursor:pointer">Renew ${ic.chev(14)}</button></div>`}
      ${ridesScene(t)}
    </div>
    <div class="tsheet"><div class="grab"></div><div class="scroll" id="scroll">
      <div class="tstats"><div><b class="num" data-c="${rleft}">${rleft}</b><small>Rides left in plan</small></div><div><b class="num" data-c="${S.wallet}" data-r="₹">${inr(S.wallet)}</b><small>Wallet, never expires</small></div><div><b class="num" data-c="${CFG.cashPerMonth - S.cashUsed}">${CFG.cashPerMonth - S.cashUsed}</b><small>Cash refunds left this month</small></div></div>
      <div class="tlab"><span>Completed rides · ${S.past.length}</span>${S.past.length > 1 ? `<span id="fanT">${S.tripsFan ? 'Tap to stack' : 'Tap to spread'}</span>` : ''}</div>
      ${S.past.length ? `<button class="pstack${S.tripsFan ? ' open' : ''}" id="pstack" data-act="fanTrips" aria-expanded="${!!S.tripsFan}" aria-label="Past rides" style="height:${stackH(S.past.length, S.tripsFan)}px">${S.past.map((x, i) => `<div class="ptk" data-i="${i}" style="${ptkStyle(i, S.tripsFan)}"><span><b class="num">${x.d}</b><small>${x.leg} · ${x.pk}</small></span><span class="mid" aria-hidden="true"><i></i>${ic.repeat(12)}<i></i></span><span class="r"><b class="num">${x.note}</b><small>${x.sub}</small></span></div>`).join('')}</button>` : `<p class="fine" style="margin-top:0">Your completed rides show here.</p>`}
      ${S.past.length ? `<button class="seeall" data-act="pastList">See all completed rides ${ic.chev(14)}</button>` : ''}
    </div></div>
    ${tabbarHTML('rides')}</div>`;
}
function tripChip(t) { return { planned: `Driver by ${CFG.remindAt}`, assigned: 'Driver assigned', onway: 'Driver on the way', arrived: 'Driver is here', onboard: 'On the way', completed: 'Done', failed: 'Refunded', noshow: 'No-show' }[t.stage]; }
function ridesScene(t) {
  const amLeg = !t || t.leg === 'am';
  const si = t ? TSTAGES.indexOf(t.stage) : 0;
  const frac = t ? Math.min(.95, [0.04, .1, .22, .3, .65, .95][Math.max(0, si)] || .04) : 0;
  const x0 = 70, x1 = x0 + frac * (262 - 54 - x0);
  const mode = S.sub ? S.sub.mode : 'cab';
  const car = nested(mode, 54, !!t && ['onway', 'onboard'].includes(t.stage));
  return `<svg class="tscene" viewBox="0 150 390 110" aria-hidden="true">
    <path d="M0 236H390" stroke="var(--s3)" stroke-width="1.5"/><path d="M20 248H370" stroke="var(--s3)" stroke-width="1.5" stroke-dasharray="10 12"/>
    ${amLeg ? `${houseG(12, 174, .9)}${towerG(300, 150, .82, '')}` : `${towerG(16, 150, .82, '')}${houseG(304, 174, .9)}`}
    ${t ? `<line x1="${x0}" y1="226" x2="262" y2="226" stroke="var(--fg)" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" opacity=".3"/>` : ''}
    <g transform="translate(${x1} 212.6)">${t ? `<animateTransform attributeName="transform" type="translate" from="${x0} 212.6" to="${x1} 212.6" dur="2.2s" begin=".35s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".4 0 .2 1"/>` : ''}${amLeg ? car : `<g transform="translate(54 0) scale(-1 1)">${car}</g>`}</g>
  </svg>`;
}
const ptkStyle = (i, fan) => fan ? `top:${i * 78}px;z-index:${20 - i}` : `top:${Math.min(i, 2) * 12}px;transform:scale(${1 - Math.min(i, 2) * .05});z-index:${20 - i};opacity:${i > 2 ? 0 : 1 - i * .25}`;
const stackH = (n, fan) => fan ? n * 78 - 8 : 70 + Math.min(n - 1, 2) * 12;
function fanTrips() {
  S.tripsFan = !S.tripsFan; const st = document.getElementById('pstack'); if (!st) return;
  const t = st.querySelectorAll('.ptk'); st.classList.toggle('open', S.tripsFan); st.setAttribute('aria-expanded', S.tripsFan);
  st.style.height = stackH(t.length, S.tripsFan) + 'px'; t.forEach((el, i) => { el.style.cssText = ptkStyle(i, S.tripsFan); });
  const f = document.getElementById('fanT'); if (f) f.textContent = S.tripsFan ? 'Tap to stack' : 'Tap to spread';
}
function countUp() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.tstats [data-c]').forEach(el => { const to = +el.dataset.c, r = el.dataset.r ? '₹' : '', t0 = performance.now() + 250;
    const f = t => { const k = Math.max(0, Math.min(1, (t - t0) / 1000)), e = 1 - Math.pow(1 - k, 3); el.textContent = r + Math.round(to * e).toLocaleString('en-IN'); if (k < 1) requestAnimationFrame(f); };
    el.textContent = r + '0'; requestAnimationFrame(f); });
}

/* ----- account ----- */
const ME = { name: 'Kartar', phone: '+91 98450 21210' };
function vAccount() {
  const k = { n: 0 }; const d = () => `style="animation-delay:${.08 + (k.n++) * .04}s"`;
  const row = (act, v, icon, t, sub, right = ic.chev()) => `<button class="arow" data-act="${act}" data-v="${v}" ${d()}><span class="ai">${icon}</span><span class="at"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="ar">${right}</span></button>`;
  const s = S.sub;
  return `<div class="view">
    <div class="astage">
      <div class="aname"><h1 class="ttl">${esc(S.me.name)}</h1><small>${s ? `${esc(placeLabel(s.from))} → ${esc(placeLabel(s.to))}` : esc(fmtPhone(S.me.phone))}</small></div>
      <button class="aedit" data-act="acct" data-v="profile" aria-label="Edit profile">Edit</button>
      <svg class="ascene" viewBox="0 0 390 220" aria-hidden="true">
        ${[[40, 120], [120, 70], [210, 110], [300, 50], [350, 140], [80, 180], [260, 170], [170, 40]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1" fill="var(--muted)" opacity=".3"><animate attributeName="opacity" values=".15;.6;.15" dur="${4 + i % 3}s" repeatCount="2"/></circle>`).join('')}
        <path id="actr" d="M30 176 C 120 172, 200 120, 330 110" fill="none"/>
        <path d="M30 176 C 120 172, 200 120, 330 110" fill="none" stroke="var(--fg)" stroke-opacity=".4" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 7"/>
        <path d="M30 176 C 120 172, 200 120, 330 110" fill="none" stroke="var(--fg)" stroke-width="2" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" from="1" to="0" dur="3.2s" begin=".3s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".4 0 .6 1"/></path>
        <circle cx="30" cy="176" r="6" fill="var(--fg)"/><circle cx="30" cy="176" r="2.2" fill="var(--ink)"/>
        <rect x="324" y="104" width="12" height="12" fill="var(--fg)"/><rect x="328" y="108" width="4" height="4" fill="var(--ink)"/>
        <g><animateMotion dur="3.2s" begin=".3s" fill="freeze" rotate="auto" calcMode="spline" keyTimes="0;1" keyPoints="0;1" keySplines=".4 0 .6 1"><mpath href="#actr"/></animateMotion><rect x="-8" y="-5" width="16" height="10" rx="3.5" fill="var(--fg)"/><rect x="2" y="-3.5" width="3.5" height="7" rx="1" fill="var(--ink)"/></g>
      </svg>
    </div>
    <div class="tsheet asheet"><div class="grab"></div><div class="scroll" id="scroll">
    <div class="astat num" ${d()}><span><b>${S.past.length}</b> rides</span><i></i><span><b>${inr(S.wallet)}</b> wallet</span><i></i><span>${fmtPhone(S.me.phone)}</span></div>
    <div class="alab">Plan</div>
    <div class="agrp">
      ${s ? row('sheet', 'plan', ic.repeat(20), `${planName(s.plan)} · ${modeName(s.mode)}`, `${s.type === 'hybrid' ? `Hybrid, ${s.minDays} days a week` : daysLabel(s.days)} · ${s.autopay ? `renews ${fDate(s.end)}` : `ends ${fDate(s.end)}`}`) : row('tab', 'ride', ic.repeat(20), 'No plan yet', 'Set up your commute')}
      ${s ? `<button class="arow" role="switch" aria-checked="${s.autopay}" data-act="autopaySub" ${d()}><span class="ai">${ic.clock(18)}</span><span class="at"><b>Renew automatically</b><small>${s.type === 'hybrid' ? 'Sunday night, for the days you pick' : 'Reminder 3 days before'}</small></span><span class="sw" aria-hidden="true"></span></button>` : ''}
    </div>
    <div class="alab">Money</div>
    <div class="agrp">
      ${row('sheet', 'wallet', ic.wallet(20), 'Wallet', inr(S.wallet))}
      ${row('sheet', 'pay', `<span class="pi">${payIcon(S.pay)}</span>`, payName(S.pay), '')}
      ${row('acctGo', 'receipts', ic.tag(20), 'Payments and receipts', S.payments.length ? `${S.payments.length} payment${S.payments.length > 1 ? 's' : ''}` : 'None yet')}
    </div>
    <div class="alab">Places</div>
    <div class="agrp">
      ${SAVED.map(p => row('sheet', 'place', p.id === 'home' ? ic.home() : ic.work(), p.label, esc(p.addr))).join('')}
    </div>
    <div class="alab">Safety</div>
    <div class="agrp">
      ${row('acct', 'emergency', ic.shield(20), 'Emergency contact', S.contact ? `${esc(S.contact.name)}${S.contact.rel ? ` · ${S.contact.rel}` : ''}` : 'Gets your live trip if you press SOS', S.contact ? ic.chev() : '<span class="aadd">Add</span>')}
      ${row('acct', 'night', ic.moon(18), 'Night rides', '')}
    </div>
    <div class="agrp" style="margin-top:22px">
      ${row('acct', 'help', I('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 015 .5c0 1.5-2.5 2-2.5 3.5M12 17h.01"/>', 20), 'Help', '')}
      ${row('acctGo', 'notifs', I('<path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 004 0"/>', 20), 'Notifications', '')}
      ${row('acctGo', 'data', I('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 20), 'Your data', '')}
      ${row('acct', 'legal', I('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>', 20), 'Privacy and terms', '')}
    </div>
    <button class="alog" data-act="acct" data-v="logout">Log out</button>
  </div></div>${tabbarHTML('account')}</div>`;
}

/* ================= sheets ================= */
const refundKind = () => S.cashUsed < CFG.cashPerMonth ? 'cash' : 'wallet';
function openSheet(kind, v) {
  const el = document.getElementById('sheet'); let h = moreSheet(kind, v) || '';
  const s = S.sub;
  if (h) { /* added sheet */ } else if (kind === 'day') {
    const date = +v; const c = s.cal[date] || { am: 'off', pm: 'off' };
    const legs = ['am', 'pm'].filter(l => s.legs === 'both' || s.legs === l);
    const allOff = legs.every(l => c[l] === 'off');
    const stTxt = { ride: 'Booked', skip: 'Skipped', extra: 'Extra day', done: 'Done', fail: 'Not served · refunded in cash', noshow: 'No-show', off: 'Not an office day' };
    h = `<h3>${fDay(date)}</h3><p>${allOff ? (date >= s.start ? 'Not one of your office days.' : 'Before your plan starts.') : c.repeat && !S.pickNext ? 'Your usual days repeat unless you pick others by Sunday.' : 'Change this day. Other days stay as they are.'}</p>
      ${legs.map(l => { const st = c[l]; const live = st === 'ride' || st === 'extra'; const tt = tripTimes({ date, leg: l }); const cut = skipCutoff(date, l); const open = now() < cut; const pk = pickupMs(date, l);
        const extraOk = st === 'off' && date >= istMidnight(now()) && pk - CFG.extraNoticeH * HR > now();
        return `<div class="dayleg"><div class="h"><b>${legName(l)}</b><span class="hr"><small class="num">${st === 'off' ? '' : `${fMin(tt.pick)} pickup${(l === 'pm' && (c.pmShift || c.pmEarly)) || (l === 'am' && c.amArrive != null) ? ' · changed' : ''}`}</small>${live && (l === 'pm' ? (pk - CFG.shiftCutoffH * HR > now() || pk > now() + CFG.earlyNoticeMin * MIN) : now() < skipCutoff(date, 'am')) ? `<button class="tedit" data-act="sheet2" data-v="${l}time|${date}" aria-label="Change ${l === 'am' ? 'morning' : 'evening'} pickup time">${I('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', 15)}</button>` : ''}</span></div>
          <div class="st">${stTxt[st]}${live ? (open ? ` · skip until ${relDay(cut) === 'Today' ? '' : relDay(cut).toLowerCase() + ' '}${fTime(cut)}` : ' · skips closed') : ''}</div>
          <div class="row">
            ${live ? `<button data-act="askSkip" data-v="${date}|${l}" ${open ? '' : 'disabled'}>Skip</button>` : ''}
            ${st === 'skip' && open ? `<button data-act="undoSkip" data-v="${date}|${l}">Undo skip</button>` : ''}
            ${live && pk - CFG.extraNoticeH * HR > now() ? `<button data-act="otherDrop" data-v="${date}|${l}">${l === 'am' ? 'Pick up elsewhere' : 'Drop elsewhere'}</button>` : ''}
            ${st === 'off' ? `<button data-act="doExtra" data-v="${date}|${l}" ${extraOk ? '' : 'disabled'}>${extraOk ? `Add · ${inr(s.perRide)}` : 'Too late to add'}</button>` : ''}
          </div></div>`; }).join('')}
      ${allOff && date >= s.start ? `<p class="note-line">${ic.info(16)}<span>Extra days need 12 hours' notice and a free car. Paid from your wallet first, at your plan price.</span></p>` : ''}
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'skip') {
    const [date, leg] = v.split('|'); const rk = refundKind();
    h = `<h3>Skip ${legName(leg).toLowerCase()} ride?</h3><p>${fDay(+date)}. ${rk === 'cash' ? `${inr(s.perRide)} goes back to ${payName(S.pay)} in 3 to 5 working days. That's cash refund ${S.cashUsed + 1} of ${CFG.cashPerMonth} this month.` : `You've used this month's ${CFG.cashPerMonth} cash refunds, so ${inr(s.perRide)} goes to your wallet. It never expires and pays for your next renewal.`}</p>
      <div class="btns"><button class="cta" data-act="doSkip" data-v="${v}">Skip ride</button><button class="textbtn" data-act="closeSheet">Keep ride</button></div>`;
  } else if (kind === 'amtime') {
    const date = +v; const c = s.cal[date] || {};
    const base = s.perDay[wdOf(date)] != null ? s.perDay[wdOf(date)] : s.arrive; const cur = c.amArrive != null ? c.amArrive : base;
    const chip = a => `<button data-act="doAmTime" data-v="${date}|${a}" aria-pressed="${a === cur}">${fMin(amPick(s.km, a))}</button>`;
    h = `<h3>Morning pickup, ${fDay(date)}</h3><p>Usual pickup ${fMin(amPick(s.km, base))}, at work by ${fMin(base)}. Only this day changes.</p>
      <div class="tchips" style="margin:0 -16px">${[-60, -45, -30, -15, 0, 15, 30, 45, 60].map(d => chip(base + d)).join('')}</div>
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'pmtime') {
    const date = +v; const base = subLeave(s, wdOf(date)); const c = s.cal[date] || {};
    const cur = base + (c.pmShift || 0) - (c.pmEarly || 0); const pk = pickupMs(date, 'pm');
    const lateOk = pk - CFG.shiftCutoffH * HR > now(), earlyOk = pk > now() + CFG.earlyNoticeMin * MIN;
    const chip = (m, act, val) => `<button data-act="${act}" data-v="${date}|${val}" aria-pressed="${m === cur}">${fMin(m)}</button>`;
    h = `<h3>Evening pickup, ${fDay(date)}</h3><p>Usual time ${fMin(base)}. Only this day changes.</p>
      <div class="tchips" style="margin:0 -16px">${earlyOk ? [120, 90, 60, 30].map(m => chip(base - m, 'doEarly', m)).join('') : ''}${chip(base, 'doShift', 0)}${lateOk ? [15, 30, 45, 60].map(m => chip(base + m, 'doShift', m)).join('') : ''}</div>
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'shift') {
    const date = +v; const base = subLeave(s, wdOf(date));
    h = `<h3>Leave later on ${fDay(date)}?</h3><p>Pick a later time. We'll confirm only if a car can make it. Change until 2 hours before.</p>
      <div class="tchips" style="margin:0 -16px">${[15, 30, 45, 60].map(m => `<button data-act="doShift" data-v="${date}|${m}">${fMin(base + m)}</button>`).join('')}</div>
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'early') {
    const date = +v; const base = subLeave(s, wdOf(date));
    h = `<h3>Leave earlier on ${fDay(date)}?</h3><p>Times at least 30 minutes from now. If no car is free, your usual ${fMin(base)} pickup stays.</p>
      <div class="tchips" style="margin:0 -16px">${[30, 60, 90, 120].map(m => `<button data-act="doEarly" data-v="${date}|${m}">${fMin(base - m)}</button>`).join('')}</div>
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'extraPick') {
    const ds = Object.keys(s.cal).map(Number).sort((a, b) => a - b).filter(d => d >= istMidnight(now()) && ['am', 'pm'].some(l => (s.legs === 'both' || s.legs === l) && s.cal[d][l] === 'off' && pickupMs(d, l) - CFG.extraNoticeH * HR > now()) && d >= s.start).slice(0, 6);
    h = `<h3>Book an extra day</h3><p>${inr(s.perRide)} a ride, same as your plan. At least 12 hours ahead, if a car is free.</p>
      ${ds.length ? `<div class="list">${ds.map(d => `<button class="li" data-act="sheetDay" data-v="${d}" style="grid-template-columns:40px 1fr auto"><span class="ic">${ic.cal(18)}</span><div><div class="t">${fDay(d)}</div><div class="s">Not one of your days</div></div><span class="r">${ic.chev()}</span></button>`).join('')}</div>` : `<p>No open days in the next two weeks.</p>`}
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'pickweek') {
    const sel = S.pickDraft || (S.pickNext ? [...S.pickNext] : [...s.days]);
    S.pickDraft = sel;
    const ok = sel.length >= s.minDays; const n = sel.length * legList2(s).length;
    h = `<h3>Next week's office days</h3><p>Pick at least ${s.minDays}. Charged Sunday night at ${inr(s.perRide)} a ride, wallet first.</p>
      <div class="daysel">${WEEK.map(d => `<button data-act="pickDay" data-v="${d}" aria-pressed="${sel.includes(d)}">${DOW[d]}</button>`).join('')}</div>
      <div class="brk num" style="margin-top:14px"><div><span>${sel.length} days × ${legList2(s).length} ride${legList2(s).length > 1 ? 's' : ''}</span><span>${n} rides</span></div><div class="tot"><span>Sunday charge</span><span>${inr(n * s.perRide)}</span></div></div>
      ${!ok ? `<p class="err-line">${ic.alert(16)}<span>Your plan is ${s.minDays} days a week. Pick ${s.minDays - sel.length} more.</span></p>` : ''}
      <div class="btns"><button class="cta" data-act="savePick" ${ok ? '' : 'disabled'}>Confirm days</button><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'slot') {
    const [ds, l] = v.split('|'); const k = +ds; const am = l === 'am'; const km = S.from && S.to ? kmBetween(S.from, S.to) : 7;
    const mine = am ? S.am : S.pm, other = am ? S.pm : S.am; const on = mine.includes(k);
    if (!S.slot || S.slot.key !== v) {
      let days = [k];
      if (!mine.length) { const base = other.length ? other : [1, 2, 3, 4, 5]; days = [...new Set([k, ...base])]; if (S.type === 'hybrid') days = [k, ...base.filter(x => x !== k)].slice(0, S.minDays); }
      const t = on ? (am ? arriveFor(k) : leaveFor(k)) : mine.length ? (am ? S.arrive : S.leave) : (am ? 570 : 1110);
      S.slot = { key: v, t, days };
    }
    const t = S.slot.t; const sel = S.slot.days;
    const H = Array.from({ length: 12 }, (_, i) => i + 1), M = ['00', '15', '30', '45'];
    const hi = (Math.floor(t / 60) % 12 || 12) - 1, mi = Math.floor((t % 60) / 15), ai = t >= 720 ? 1 : 0;
    const colH = (cls, items, idx, lab) => `<div class="whc ${cls}" data-col="${cls}" tabindex="0" role="listbox" aria-label="${lab}">${items.map((x, i) => `<span role="option" data-i="${i}" class="${i === idx ? 'on' : ''}" aria-selected="${i === idx}">${x}</span>`).join('')}</div>`;
    h = `<h3>${FULLDAY[k]} · ${am ? 'to work' : 'back home'}</h3><p>${am ? 'What time do you need to reach office?' : 'What time do you leave office?'}</p>
      <div class="wheel2" data-leg="${l}"><div class="wband"></div>${colH('h', H, hi, 'Hour')}<b class="wcolon">:</b>${colH('m', M, mi, 'Minutes')}${colH('a', ['am', 'pm'], ai, 'am or pm')}</div>
      <p class="tpnote num" id="wInfo">${wheelInfo(t, am, km)}</p>
      <div class="drow"><span>Repeat</span><div class="dcirc">${WEEK.map(x => `<button data-act="slotDay" data-v="${x}" aria-pressed="${sel.includes(x)}" aria-label="${FULLDAY[x]}" class="${x === k ? 'me' : ''}">${DOW[x][0]}</button>`).join('')}</div></div>
      <div class="btns"><button class="cta" id="wSave" data-act="slotSave" ${sel.length && inRange(t, am) ? '' : 'disabled'}>Save</button>${on ? `<button class="textbtn" data-act="slotOff">No ride ${am ? 'to work' : 'home'} on ${FULLDAY[k]}</button>` : '<button class="textbtn" data-act="closeSheet">Cancel</button>'}</div>`;
  } else if (kind === 'start') {
    const ok = startOptions(60, 45); const okSet = new Set(ok);
    const base = ist(ok[0] || now()); const y0 = base.getUTCFullYear(), m0 = base.getUTCMonth();
    const last = ist(ok[ok.length - 1] || now()); const maxOff = (last.getUTCFullYear() - y0) * 12 + last.getUTCMonth() - m0;
    S.calM = Math.max(0, Math.min(maxOff, S.calM || 0));
    const y = y0 + Math.floor((m0 + S.calM) / 12), m = (m0 + S.calM) % 12;
    const first = Date.UTC(y, m, 1) - IST; const lead = (ist(first).getUTCDay() + 6) % 7; const nDays = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const today = istMidnight(now());
    const cells = Array.from({ length: lead }, () => '<span></span>').concat(Array.from({ length: nDays }, (_, i) => { const d = first + i * DAY; const can = okSet.has(d);
      const cls = [can ? 'ok' : 'no', S.start === d ? 'sel' : '', d === today ? 'today' : ''].join(' ');
      return can ? `<button class="${cls}" data-act="start" data-v="${d}" aria-pressed="${S.start === d}" aria-label="${fDay(d)}">${i + 1}</button>` : `<span class="${cls}" aria-hidden="true">${i + 1}</span>`; }));
    h = `<h3>First ride</h3><p>Pick the day your plan starts.</p>
      <div class="calh"><button data-act="calM" data-v="-1" aria-label="Previous month" ${S.calM <= 0 ? 'disabled' : ''}>${I('<path d="M15 18l-6-6 6-6"/>', 20)}</button><b>${FULLMON[m]} ${y}</b><button data-act="calM" data-v="1" aria-label="Next month" ${S.calM >= maxOff ? 'disabled' : ''}>${I('<path d="M9 18l6-6-6-6"/>', 20)}</button></div>
      <div class="calg">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<i>${d}</i>`).join('')}${cells.join('')}</div>
      <p class="calk"><span><i class="k1"></i> Your office days</span><span><i class="k2"></i> Today</span></p>
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'perday') {
    const km = kmBetween(S.from, S.to);
    h = `<h3>Time for each day</h3><p>Only change the days that differ. Pickup moves with it.</p>
      ${usualDays().map(d => { const a = arriveFor(d); return `<div class="pdrow"><div><b>${DOW[d]}</b><small class="num">Pickup ${fMin(amPick(km, a))}</small></div><div class="step"><button data-act="pdStep" data-v="${d}|-30" aria-label="Earlier" ${a <= arriveOpts()[0] ? 'disabled' : ''}>−</button><b class="num" style="min-width:64px">${fMin(a)}</b><button data-act="pdStep" data-v="${d}|30" aria-label="Later" ${a >= 660 ? 'disabled' : ''}>+</button></div></div>`; }).join('')}
      <div class="btns"><button class="cta" data-act="closePerday">Done</button>${Object.keys(S.perDay).length ? '<button class="textbtn" data-act="pdReset">Same time every day</button>' : ''}</div>`;
  } else if (kind === 'price') {
    const q = quote();
    h = `<h3>One price per ride</h3><p>We take the normal app fare for your trip at each of your times, before any surge, and average it across your week. That's your price for every ride.</p>
      <div class="brk num"><div><span>Normal fare, ${q.km} km (${S.mode === 'auto' ? 'auto' : 'cab'})</span><span>${inr(q.base)}</span></div>${q.night ? `<div><span>Night rides, 11 pm–6 am</span><span>+15%</span></div>` : ''}<div><span>Surge at 9 am or 6 pm</span><span>${inr(0)}</span></div><div><span>GST</span><span>Included</span></div><div class="tot"><span>Your price</span><span>${inr(q.perRide)} a ride</span></div></div>
      <p>A month costs less than four single weeks: 3% off.</p>
      <div class="btns"><button class="cta" data-act="closeSheet">Done</button></div>`;
  } else if (kind === 'pay') {
    h = `<h3>Payment method</h3><div role="radiogroup">${[['upi', 'Google Pay UPI', 'UPI AutoPay for renewals'], ['card', 'Visa •••• 4821', 'Debit card']].map(([k2, t, sub]) => `<button class="pm" role="radio" aria-checked="${S.pay === k2}" data-act="setPay" data-v="${k2}"><span class="pi">${payIcon(k2)}</span><span><b style="font-weight:600">${t}</b><small>${sub}</small></span><span class="radio"></span></button>`).join('')}</div>
      <p style="margin-top:12px">Online only. You never pay the driver.</p>
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'wallet') {
    h = `<h3>Wallet</h3><div class="bigbal num">${inr(S.wallet)}</div><p>Never expires. Used first for renewals and extra days.</p>
      ${S.walletLog.length ? S.walletLog.slice().reverse().map(x => `<div class="wl num"><span>${x.t}</span><span class="${x.a > 0 ? 'p' : ''}">${x.a > 0 ? '+' : ''}${inr(x.a)}</span></div>`).join('') : `<p>Skipped rides and holidays add money here, once your 2 cash refunds a month are used.</p>`}
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'plan') {
    const left = s.rides - s.used; const val = left * s.perRide;
    h = `<h3>${planName(s.plan)} plan</h3><p>${modeName(s.mode)} · ${s.type === 'hybrid' ? `Hybrid, ${s.minDays} days a week` : daysLabel(s.days)} · ${legsName(s.legs).toLowerCase()} · ${inr(s.perRide)} a ride.</p>
      <div class="brk num"><div><span>Started</span><span>${fDay(s.start)}</span></div><div><span>${s.autopay ? 'Renews' : 'Ends'}</span><span>${fDay(s.end)}</span></div><div><span>Rides left</span><span>${left} of ${s.rides}</span></div></div>
      <div class="btns"><button class="cta" data-act="changePlan">Change days, times or ride</button><button class="danger" data-act="sheet" data-v="cancelPlan">Cancel plan</button></div>`;
    S._val = val;
  } else if (kind === 'cancelPlan') {
    const left = s.rides - s.used; const val = left * s.perRide;
    h = `<h3>Cancel your plan?</h3><p>Rides stop after tomorrow's cut-off. ${left} unused rides, ${inr(val)}, go to your wallet. Moving out of our area? Tell us and part comes back as cash.</p>
      <div class="btns"><button class="cta" data-act="closeSheet">Keep plan</button><button class="danger" data-act="doCancelPlan">Cancel plan</button></div>`;
  } else if (kind === 'city') {
    h = `<h3>Which city?</h3><p>We're live in Bengaluru. More cities are on the way.</p>
      <div role="radiogroup">${CITIES.map(([c, live]) => `<button class="pm" role="radio" aria-checked="${c === 'Bengaluru'}" ${live ? 'data-act="closeSheet"' : 'disabled'} style="${live ? '' : 'opacity:.45;cursor:not-allowed'}"><span class="pi">${c.slice(0, 3).toUpperCase()}</span><span><b style="font-weight:600">${c}</b><small>${live ? 'Live' : 'Coming soon'}</small></span><span class="radio"></span></button>`).join('')}</div>
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'waitlist') {
    h = `<h3>Join the waitlist</h3><p>We open new areas where enough people are waiting. We'll text you when yours opens.</p>
      <label class="inp"><input id="wl" type="text" placeholder="Area or tech park" value="${esc(S.q)}" autocomplete="off"></label>
      <div class="btns"><button class="cta" data-act="doWaitlist">Join waitlist</button><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  } else if (kind === 'place') {
    h = `<h3>Saved places</h3><p>Moving house or changing office? Change it here; we'll re-price your plan and the difference goes to or from your wallet. Outside our area, the plan ends and unused rides go to your wallet.</p>
      <div class="btns"><button class="cta" data-act="changePlan">Change home or office</button><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  }
  el.innerHTML = `<div class="grab"></div>${h}`;
  document.getElementById('modal').hidden = false;
  if (kind === 'slot') initWheel();
}
const inRange = (t, am) => { const [lo, hi] = am ? AM_RANGE : PM_RANGE; return t >= lo && t <= hi; };
function wheelInfo(t, am, km) {
  if (!inRange(t, am)) return am ? 'Pick a time between 5:00 am and 12:00 pm' : 'Pick a time between 2:00 pm and 11:45 pm';
  const pk = am ? amPick(km, t) : t;
  return (am ? `${ic.home(14)} Pickup around <b>${fMin(pk)}</b>` : `Pickup at office <b>${fMin(t)}</b> · home by about ${fMin(t + driveMin(km, t))}`) + (isNightM(pk) ? ' · night rate' : '');
}
function initWheel() {
  const w = document.querySelector('#sheet .wheel2'); if (!w) return;
  const am = w.dataset.leg === 'am'; const km = S.from && S.to ? kmBetween(S.from, S.to) : 7; const IH = 44;
  const cols = [...w.querySelectorAll('.whc')];
  cols.forEach(c => { const on = c.querySelector('.on'); c.scrollTop = +on.dataset.i * IH; });
  const read = () => { const [h, m, a] = cols.map(c => Math.max(0, Math.min(c.children.length - 1, Math.round(c.scrollTop / IH)))); return ((h + 1) % 12 + (a ? 12 : 0)) * 60 + m * 15; };
  const upd = () => {
    cols.forEach(c => { const i = Math.round(c.scrollTop / IH); [...c.children].forEach((x, j) => { x.classList.toggle('on', j === i); x.setAttribute('aria-selected', j === i); }); });
    if (!S.slot || !document.body.contains(w)) return;
    const t = read(); S.slot.t = t;
    document.getElementById('wInfo').innerHTML = wheelInfo(t, am, km);
    document.getElementById('wSave').disabled = !(S.slot.days.length && inRange(t, am));
  };
  cols.forEach(c => {
    let tm; c.addEventListener('scroll', () => { clearTimeout(tm); tm = setTimeout(upd, 90); }, { passive: true });
    c.addEventListener('click', e => { const it = e.target.closest('span[data-i]'); if (it) c.scrollTo({ top: +it.dataset.i * IH, behavior: 'smooth' }); });
    c.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); c.scrollBy({ top: e.key === 'ArrowDown' ? IH : -IH, behavior: 'smooth' }); } });
  });
}
const legList2 = s => s.legs === 'both' ? ['am', 'pm'] : [s.legs];
const closeSheet = () => { document.getElementById('modal').hidden = true; S.pickDraft = null; };

/* ================= notifications ================= */
let noteTimer;
function notify(title, body, open = true) {
  const w = document.getElementById('noteWrap');
  w.innerHTML = `<button class="note" data-act="${open ? 'openTrip' : 'closeNote'}"><span class="ap">B</span><span><span class="nt">${title}<small>now</small></span><span class="nb">${body}</span></span></button>`;
  clearTimeout(noteTimer); noteTimer = setTimeout(() => { w.innerHTML = ''; }, 5200);
}

/* ================= render ================= */
/* ================= accounts, session (PRD AUTH-01/02/05) ================= */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: session lasts this tab only */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } }
};
const SESSION_DAYS = 30, OTP_TRIES = 3, LOCK_MIN = 15, RESEND_S = 30, OTP_TTL_MIN = 10;
const ACC_KEYS = ['me', 'sub', 'trip', 'wallet', 'walletLog', 'past', 'cashUsed', 'payments', 'tickets', 'contact', 'notifs', 'chat', 'dchat', 'perms'];
const DEFAULT_NOTIFS = { remind: true, weekly: true, offers: false };
let ACCOUNTS = LS.get('bloop.accounts', {});
function saveAccount() {
  if (!S.me) return;
  const snap = {}; ACC_KEYS.forEach(k => snap[k] = S[k]);
  ACCOUNTS[S.me.phone] = snap; LS.set('bloop.accounts', ACCOUNTS);
}
function startSession(phone) { LS.set('bloop.session', { phone, at: Date.now() }); }
function endSession() { LS.del('bloop.session'); }
function restoreAccount(phone) {
  const a = ACCOUNTS[phone]; if (!a) return false;
  ACC_KEYS.forEach(k => { if (a[k] !== undefined) S[k] = a[k]; });
  if (S.sub && !S.sub.cal) S.sub.cal = buildCal(S.sub);
  return true;
}
const fmtPhone = p => `+91 ${p.slice(0, 5)} ${p.slice(5)}`;
const net = () => !demo.offline;
const offlineLine = (what = 'This') => `<p class="err-line">${ic.alert(16)}<span>No internet. ${what} didn't go through. Check your connection and try again.</span></p>`;
const fieldErr = k => S.ferr && S.ferr[k] ? `<p class="ferr">${S.ferr[k]}</p>` : '';
const fld = (label, k, attrs = '', pre = '') => `<label class="fld2 ${S.ferr && S.ferr[k] ? 'bad' : ''}"><span class="flb">${label}</span><span class="inp">${pre}<input data-f="${k}" value="${esc(S.form[k] || '')}" ${attrs}></span></label>${fieldErr(k)}`;
const VALID = {
  phone: () => /^[6-9]\d{9}$/.test(S.form.phone || ''),
  setup: () => (S.form.name || '').trim().length >= 2 && (!S.form.email || /^\S+@\S+\.\S+$/.test(S.form.email)) && !!S.form.agree,
  profile: () => (S.form.name || '').trim().length >= 2 && (!S.form.email || /^\S+@\S+\.\S+$/.test(S.form.email)),
  emergency: () => (S.form.cname || '').trim().length >= 2 && /^[6-9]\d{9}$/.test(S.form.cphone || '') && (S.form.cphone !== (S.me && S.me.phone)),
  issue: () => !!S.form.itype && (S.form.idesc || '').trim().length >= 10,
  deleteAcct: () => (S.form.confirm || '').trim().toUpperCase() === 'DELETE'
};
function formErrors(scr) {
  const f = S.form, e = {};
  if (scr === 'phone' && !VALID.phone()) e.phone = (f.phone || '').length < 10 ? 'Enter all 10 digits of your mobile number.' : 'Indian mobile numbers start with 6, 7, 8 or 9.';
  if (scr === 'setup' || scr === 'profile') {
    if ((f.name || '').trim().length < 2) e.name = 'Enter your name, at least 2 letters.';
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'That email doesn\'t look right.';
    if (scr === 'setup' && !f.agree) e.agree = 'Please agree to continue.';
  }
  if (scr === 'emergency') {
    if ((f.cname || '').trim().length < 2) e.cname = 'Enter their name.';
    if (!/^[6-9]\d{9}$/.test(f.cphone || '')) e.cphone = 'Enter a 10-digit Indian mobile number.';
    else if (S.me && f.cphone === S.me.phone) e.cphone = 'This is your own number. Add someone else.';
  }
  if (scr === 'issue') { if (!f.itype) e.itype = 'Pick what went wrong.'; if ((f.idesc || '').trim().length < 10) e.idesc = 'Tell us a bit more, at least 10 characters.'; }
  return e;
}
function submitCheck(scr) { S.ferr = formErrors(scr); if (Object.keys(S.ferr).length) { render(); return false; } return true; }
function goto(scr, stack = true) { if (stack) S.stack.push(S.screen); S.screen = scr; S.ferr = {}; S.netErr = false; render(true); }

/* ================= splash, welcome ================= */
function vSplash() {
  return `<div class="view plain splash"><div class="sp-c">
    <svg viewBox="0 0 240 90" width="220" aria-hidden="true"><path d="M20 70H220" stroke="var(--k2A2926)" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 9"/>
      <g><animateTransform attributeName="transform" type="translate" values="10 62;198 62" dur="1.3s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".5 0 .2 1"/><rect x="0" y="-7" width="26" height="14" rx="5" fill="var(--fg)"/><rect x="17" y="-5" width="5" height="10" rx="1.5" fill="var(--bg)"/></g></svg>
    <h1 class="sp-w">bloop</h1><p class="sp-s">Your commute, booked for the month.</p></div></div>`;
}

/* ================= intro story (first open, before sign-in) ================= */
const INTRO = [
  ['Set your commute once', 'Home, office, days and time. One pass for the month.'],
  ['Your cab comes to you', 'Same time every morning. No booking, no waiting.'],
  ['No haggling. No chik-chik.', 'One fixed price. No surge, no cancellations.'],
  ['Reach work relaxed', 'And back home in the evening. Every day.']
];
const person = (x, y, s = 1, c = 'var(--fg)') => `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-54" r="8.5" fill="${c}"/><path d="M-11 -41Q0 -46 11 -41L13 -15H-13Z" fill="${c}"/><rect x="-10" y="-16" width="8" height="16" rx="3.5" fill="${c}"/><rect x="2" y="-16" width="8" height="16" rx="3.5" fill="${c}"/></g>`;
function introScene(i) {
  const road = `<path d="M0 270H390" stroke="var(--s3)" stroke-width="2"/>`;
  const lane = (move) => `<path d="M-40 284H430" stroke="var(--s3)" stroke-width="2" stroke-dasharray="14 14">${move ? '<animate attributeName="stroke-dashoffset" from="0" to="56" dur=".6s" repeatCount="indefinite"/>' : ''}</path>`;
  const car = (from, to, dur = '1.6s', begin = '0s') => `<g transform="translate(${to} 222)"><animateTransform attributeName="transform" type="translate" values="${from} 222;${to} 222" dur="${dur}" begin="${begin}" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".25 .1 .25 1"/>${nested('cab', 110, true)}</g>`;
  if (i === 0) return `
    ${person(120, 270, 1.35)}
    <g><rect x="134" y="214" width="16" height="26" rx="3" fill="var(--s3)" stroke="var(--fg)" stroke-width="2"/><rect x="137" y="218" width="10" height="16" rx="1.5" fill="var(--fg)" opacity=".35"><animate attributeName="opacity" values=".15;.6;.15" dur="1.6s" repeatCount="indefinite"/></rect></g>
    <g class="ip-card"><rect x="186" y="110" width="168" height="112" rx="16" fill="var(--s2)" stroke="var(--k34322E)"/>
      <text x="202" y="136" fill="var(--muted)" font-size="10" font-weight="800" letter-spacing="1.6" font-family="Inter,sans-serif">BLOOP PASS</text>
      <text x="202" y="160" fill="var(--fg)" font-size="14" font-weight="700" font-family="Inter,sans-serif">Home → Work</text>
      ${['M', 'T', 'W', 'T', 'F'].map((d, k) => `<g transform="translate(${212 + k * 29} 192)"><circle r="11" fill="var(--s3)"/><circle r="11" fill="var(--fg)" opacity="0"><animate attributeName="opacity" from="0" to="1" begin="${.6 + k * .22}s" dur=".2s" fill="freeze"/></circle><text y="4" text-anchor="middle" font-size="10" font-weight="700" font-family="Inter,sans-serif" fill="var(--bg)">${d}</text></g>`).join('')}
    </g>
    <g transform="translate(346 112)" opacity="0"><animate attributeName="opacity" from="0" to="1" begin="1.9s" dur=".25s" fill="freeze"/><circle r="15" fill="var(--good)"/><path d="M-6 0l4 4 8-8" fill="none" stroke="var(--bg)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>
    ${road}`;
  if (i === 1) return `
    <circle cx="300" cy="150" r="16" fill="var(--fg)" opacity=".9"><animate attributeName="cy" values="200;110" dur="2.4s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".3 0 .3 1"/></circle>
    ${houseG(26, 178, 1.45)}
    ${person(140, 270, 1.15)}
    ${car(-140, 190, '1.8s', '.3s')}
    ${road}${lane(false)}`;
  if (i === 2) return `
    ${road}${lane(true)}
    <g transform="translate(140 222)"><animateTransform attributeName="transform" type="translate" values="140 222;140 219;140 222" dur=".5s" repeatCount="indefinite"/>${nested('cab', 110, true)}</g>
    ${[['₹ Same price', 52, 118, '.3s'], ['No surge', 214, 98, '.7s'], ['No cancellations', 120, 162, '1.1s']].map(([t, x, y, b]) => `<g transform="translate(${x} ${y})" opacity="0"><animate attributeName="opacity" from="0" to="1" begin="${b}" dur=".3s" fill="freeze"/><rect width="${t.length * 8.2 + 34}" height="32" rx="16" fill="var(--s2)"/><circle cx="16" cy="16" r="7" fill="var(--good)"/><path d="M13 16l2 2 4-4" fill="none" stroke="var(--bg)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><text x="30" y="21" fill="var(--fg)" font-size="13" font-weight="600" font-family="Inter,sans-serif">${t}</text></g>`).join('')}`;
  return `
    ${towerG(272, 150, 1.2, 'OFFICE')}
    ${car(-140, 120, '1.6s', '0s')}
    <g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="1.7s" dur=".3s" fill="freeze"/><g><animateTransform attributeName="transform" type="translate" values="0 0;64 0" begin="1.9s" dur="1.4s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".3 0 .3 1"/>${person(226, 270, 1.05)}</g></g>
    ${road}${lane(false)}`;
}
function vIntro() {
  const i = Math.min(S.introI || 0, INTRO.length - 1); const last = i === INTRO.length - 1;
  return `<div class="view plain intro">
    <div class="in-top"><button class="textbtn" data-act="introSkip" style="width:auto;padding:0 16px">Skip</button></div>
    <div class="in-art"><svg viewBox="0 60 390 260" width="100%" height="100%" aria-hidden="true">${introScene(i)}</svg></div>
    <div class="in-txt"><h2>${INTRO[i][0]}</h2><p>${INTRO[i][1]}</p></div>
    <div class="foot"><div class="in-dots" role="tablist" aria-label="Intro">${INTRO.map((_, k) => `<button role="tab" aria-selected="${k === i}" aria-label="Step ${k + 1} of ${INTRO.length}" data-act="introGo" data-v="${k}"><i></i></button>`).join('')}</div>
      <button class="cta" data-act="${last ? 'introSkip' : 'introNext'}">${last ? 'Get started' : 'Next'}</button></div></div>`;
}
function introTick() {
  clearTimeout(window.__introT);
  if (S.screen !== 'intro' || (S.introI || 0) >= INTRO.length - 1) return;
  window.__introT = setTimeout(() => { if (S.screen === 'intro') { S.introI = (S.introI || 0) + 1; render(); } }, 4800);
}
function vWelcome() {
  return `<div class="view plain welc">
    <div class="wl-art">${heroSVG()}</div>
    <div class="scroll" id="scroll" style="padding:0 20px 20px">
      <h2 class="title wl-t">Your whole month<br>of commutes, booked<br>in one go.</h2>
      <div class="factrow"><span>${ic.tag(15)} One price, no surge</span><span>${ic.clock(14)} Same pickup daily</span></div>
    </div>
    <div class="foot"><button class="cta" data-act="authStart">Continue with phone</button>
      <p class="wl-legal">By continuing you agree to our <button class="linkbtn" data-act="legal" data-v="terms">Terms</button> and <button class="linkbtn" data-act="legal" data-v="privacy">Privacy policy</button>.</p></div></div>`;
}

/* ================= phone + OTP ================= */
function vPhone() {
  const chg = S.auth.mode === 'change';
  return plain('', `
    <h2 class="title">${chg ? 'Your new number' : 'Your mobile number'}</h2>
    <p class="sub">We'll text you a 6-digit code to ${chg ? 'confirm it' : 'sign you in'}.</p>
    <div style="margin-top:22px">${fld('Mobile number', 'phone', 'id="fPhone" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="98450 21210"', '<span class="pre">+91</span>')}</div>
    ${S.netErr ? offlineLine('The code') : ''}
    ${chg ? `<p class="note-line">${ic.info(16)}<span>Your plan, wallet and rides move to the new number.</span></p>` : `<p class="note-line">${ic.shield(16)}<span>Your number is never shown to drivers. Calls go through a masked line.</span></p>`}`,
    `<button class="cta" id="fcta" data-act="sendOtp" ${VALID.phone() && !S.busy ? '' : 'disabled'}>${S.busy ? 'Sending…' : 'Send code'}</button>`);
}
function vOtp() {
  const a = S.auth; const locked = a.lockUntil && Date.now() < a.lockUntil;
  if (locked) return plain('', `
    <div class="lockc"><span class="lk-i">${I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>', 28)}</span>
    <h2 class="title" style="text-align:center">Too many wrong codes</h2>
    <p class="sub" style="text-align:center">For your safety, sign-in for ${fmtPhone(a.phone)} is paused.</p>
    <p class="lk-t num" data-until="${a.lockUntil}" data-fmt="mmss">15:00</p><p class="sub" style="text-align:center">Try again after this</p></div>`,
    `<button class="cta" data-act="otpChange">Use a different number</button>`);
  const expired = a.sentAt && Date.now() > a.sentAt + OTP_TTL_MIN * 60000;
  const left = OTP_TRIES - a.tries;
  const canResend = Date.now() >= a.sentAt + RESEND_S * 1000;
  return plain('', `
    <h2 class="title">Enter the code</h2>
    <p class="sub num">Sent to ${fmtPhone(a.phone)} · <button class="linkbtn" data-act="otpChange">Change</button></p>
    <label class="otpw ${a.err ? 'bad' : ''}" aria-label="6-digit code">${Array.from({ length: 6 }, (_, i) => `<span class="ob ${i === (S.form.otp || '').length ? 'cur' : ''}">${(S.form.otp || '')[i] || ''}</span>`).join('')}
      <input id="otpIn" data-f="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="${esc(S.form.otp || '')}" aria-label="Code"></label>
    ${a.err === 'wrong' ? `<p class="err-line">${ic.alert(16)}<span>That code isn't right. ${left} ${left === 1 ? 'try' : 'tries'} left.</span></p>` : ''}
    ${expired ? `<p class="err-line">${ic.alert(16)}<span>This code has expired. Get a new one.</span></p>` : ''}
    ${S.netErr ? offlineLine('Checking the code') : ''}
    ${S.busy ? `<p class="note-line">${ic.clock(16)}<span>Checking…</span></p>` : ''}
    <div class="rsend">${canResend ? `<button class="linkbtn" data-act="resendOtp">Resend code</button>` : `<span>Resend code in <b class="num" data-until="${a.sentAt + RESEND_S * 1000}">30</b>s</span>`}</div>`, '');
}

/* ================= first-time profile + permissions ================= */
function vSetup() {
  return plain('', `
    <h2 class="title">What should we call you?</h2>
    <p class="sub">Your driver sees your first name. Nothing else.</p>
    <div style="margin-top:20px;display:flex;flex-direction:column;gap:4px">
      ${fld('Name', 'name', 'type="text" autocomplete="name" maxlength="40" placeholder="Your name"')}
      ${fld('Email (optional)', 'email', 'type="email" autocomplete="email" placeholder="For receipts"')}
    </div>
    <button class="ckrow ${S.ferr && S.ferr.agree ? 'bad' : ''}" role="checkbox" aria-checked="${!!S.form.agree}" data-act="agree"><span class="ck">${S.form.agree ? ic.check(13) : ''}</span><span>I agree to the <span class="linkbtn" data-act="legal" data-v="terms">Terms</span> and <span class="linkbtn" data-act="legal" data-v="privacy">Privacy policy</span>, including sharing my pickup location with my driver.</span></button>
    ${fieldErr('agree')}${S.netErr ? offlineLine('Saving') : ''}`,
    `<button class="cta" id="fcta" data-act="saveSetup" ${VALID.setup() && !S.busy ? '' : 'disabled'}>${S.busy ? 'Saving…' : 'Continue'}</button>`);
}
function vPerms() {
  const p = S.perms || {};
  const st = k => p[k] === 'granted' ? `<span class="pm-ok">${ic.check(13)} On</span>` : p[k] === 'denied' ? `<span class="pm-no">Off</span>` : `<button class="pchip pm-b" data-act="perm" data-v="${k}">Allow</button>`;
  return plain('', `
    <h2 class="title">Two things, then you're in</h2>
    <p class="sub">Both help your car find you on time.</p>
    <div class="agrp" style="margin-top:22px">
      <div class="arow" style="animation:none"><span class="ai">${I('<path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 004 0"/>', 20)}</span><span class="at"><b>Notifications</b><small>Driver details at 9:30 pm, and when your car is outside</small></span><span class="ar">${st('notif')}</span></div>
      <div class="arow" style="animation:none"><span class="ai">${ic.pin(20)}</span><span class="at"><b>Location</b><small>Only to set your pickup point</small></span><span class="ar">${st('loc')}</span></div>
    </div>
    ${p.notif === 'denied' ? `<p class="note-line">${ic.info(16)}<span>Notifications are off. You'll still get ride alerts by SMS. Turn them on in your phone's settings any time.</span></p>` : ''}
    ${p.loc === 'denied' ? `<p class="note-line">${ic.info(16)}<span>Location is off. You can type your address instead.</span></p>` : ''}`,
    `<button class="cta" data-act="permsDone">${p.notif && p.loc ? 'Continue' : 'Not now'}</button>`);
}

/* ================= account subpages ================= */
function vProfile() {
  return plain('Profile', `
    <div style="display:flex;flex-direction:column;gap:4px;margin-top:8px">
      ${fld('Name', 'name', 'type="text" autocomplete="name" maxlength="40"')}
      ${fld('Email (optional)', 'email', 'type="email" autocomplete="email" placeholder="For receipts"')}
    </div>
    <div class="agrp" style="margin-top:18px">${arow2('changePhone', '', ic.phone(18), 'Mobile number', fmtPhone(S.me.phone), '<span class="aadd">Change</span>')}</div>
    ${S.netErr ? offlineLine('Saving') : ''}${S.saved ? `<p class="note-line ok">${ic.check(16)}<span>Saved.</span></p>` : ''}`,
    `<button class="cta" id="fcta" data-act="saveProfile" ${VALID.profile() && !S.busy ? '' : 'disabled'}>${S.busy ? 'Saving…' : 'Save'}</button>`);
}
function arow2(act, v, icon, t, sub, right = ic.chev()) { return `<button class="arow" data-act="${act}" data-v="${v}" style="animation:none"><span class="ai">${icon}</span><span class="at"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="ar">${right}</span></button>`; }
function vEmergency() {
  const c = S.contact; const REL = ['Parent', 'Partner', 'Sibling', 'Friend', 'Other'];
  return plain('Emergency contact', `
    <p class="sub" style="margin-top:4px">If you press SOS during a ride, we send them your live trip and call them. They don't get anything else.</p>
    <div style="display:flex;flex-direction:column;gap:4px;margin-top:18px">
      ${fld('Their name', 'cname', 'type="text" maxlength="40" placeholder="Name"')}
      ${fld('Their mobile number', 'cphone', 'type="tel" inputmode="numeric" maxlength="10" placeholder="10 digits"', '<span class="pre">+91</span>')}
    </div>
    <div class="qlab" style="margin-top:16px">Relation</div>
    <div class="chips2">${REL.map(r => `<button class="chip2" aria-pressed="${S.form.rel === r}" data-act="relPick" data-v="${r}">${r}</button>`).join('')}</div>
    ${S.netErr ? offlineLine('Saving') : ''}
    ${c ? `<button class="alog" data-act="removeContact" style="margin-top:22px">Remove ${esc(c.name)}</button>` : ''}`,
    `<button class="cta" id="fcta" data-act="saveContact" ${VALID.emergency() && !S.busy ? '' : 'disabled'}>${S.busy ? 'Saving…' : c ? 'Save changes' : 'Add contact'}</button>`);
}
function vNotifs() {
  const n = S.notifs; const lock = `<span class="lockt">${I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>', 13)} Always on</span>`;
  const sw = (k, t, sub) => `<button class="swrow" role="switch" aria-checked="${!!n[k]}" data-act="notif" data-v="${k}"><span class="tl">${t}<small>${sub}</small></span><span class="sw" aria-hidden="true"></span></button>`;
  return plain('Notifications', `
    <div class="qlab" style="margin-top:6px">Ride alerts</div>
    ${[['Driver and car for tomorrow', 'By 9:30 pm the night before'], ['Driver on the way, car outside', 'With the start PIN'], ['Changes to a ride', 'Driver swapped, delays, cancellations'], ['Payments and renewals', 'Receipts and 3-day renewal reminder']].map(([t, s]) => `<div class="swrow lk"><span class="tl">${t}<small>${s}</small></span>${lock}</div>`).join('')}
    <p class="note-line">${ic.info(16)}<span>These can't be turned off: they're how you know a car is coming. If push is off, they come by SMS.</span></p>
    <div class="qlab">Optional</div>
    ${sw('remind', 'Evening reminder', 'Your pickup time, at 8 pm the day before')}
    ${sw('weekly', 'Weekly summary', 'Rides taken, wallet, next week')}
    ${sw('offers', 'News and offers', 'New areas and plans. Rarely.')}`, '');
}
function vReceipts() {
  const P = S.payments || [];
  return plain('Payments and receipts', P.length ? `<div class="agrp" style="margin-top:6px">${P.slice().reverse().map((p, i) => arow2('receipt', P.length - 1 - i, ic.tag(18), inr(p.amount), `${p.desc} · ${fDate(p.at)}`)).join('')}</div>
    <p class="note-line">${ic.info(16)}<span>Wallet credits and refunds show in your wallet, not here.</span></p>` :
    `<div class="empty2">${ic.tag(28)}<b>No payments yet</b><small>Receipts for plans and extra days show up here.</small></div>`, '');
}
function vReceipt() {
  const p = S.payments[S.sel];
  return plain('Receipt', `<div class="rcpt">
    <div class="rc-h"><b class="num">${inr(p.amount)}</b><small>Paid ${fDay(p.at)} · ${payName(p.method)}</small></div>
    ${[['For', p.desc], ['Receipt no.', p.id], ['Plan', p.plan || '—'], ['Paid from wallet', inr(p.wallet || 0)], ['Charged', inr(p.amount)]].map(([k, v]) => `<div class="rc-r"><span>${k}</span><b class="num">${esc(String(v))}</b></div>`).join('')}
    <p class="rc-n">Bloop Commute · Bengaluru. Tax details will appear here once GST registration is confirmed.</p></div>
    ${S.dlMsg ? `<p class="note-line">${ic.info(16)}<span>${S.dlMsg}</span></p>` : ''}`,
    `<button class="cta" data-act="download" data-v="receipt">Download receipt</button>`);
}
const FAQ = [
  ['Can I skip a day?', 'Yes. Skip a morning ride until 8 pm the day before, an evening ride until 3 hours before. The ride goes back to you: 2 a month as cash, the rest to your wallet.'],
  ['What if I\'m late?', 'The driver waits 5 minutes free. After that the ride counts as taken and the car leaves.'],
  ['What if you can\'t send a car?', 'We try a cab if no auto is free. If we can\'t send anything, you get that ride back in cash.'],
  ['Can I change my time?', 'Yes, from the next day. Change it from My rides or edit your plan.'],
  ['Does the wallet expire?', 'No. It\'s used first for your next plan or extra days.'],
  ['How do night rides work?', 'Between 11 pm and 6 am the driver drops you at your door and waits until you\'re inside. We\'re alerted if the car leaves the route.'],
  ['How do I cancel my plan?', 'Account → your plan → Cancel plan. Unused rides go to your wallet.']
];
function vHelp() {
  const T = S.tickets || []; const h = new Date(Date.now() + IST).getUTCHours(); const open = h >= 5 && h < 23;
  return plain('Help', `
    <div class="agrp" style="margin-top:6px">
      ${arow2('newIssue', '', ic.alert(18), 'Report a problem', 'With a ride, a payment or your plan')}
      ${arow2('openChat', 'support', I('<path d="M4 5h16v11H8l-4 4z"/>', 18), 'Chat with us', S.chat.length ? `${S.chat.length} messages` : 'Replies in this chat')}
      ${arow2('callSupport', '', ic.phone(18), 'Call us', open ? 'Open now · 5 am to 11 pm' : 'Closed · opens 5 am. Chat is open.', open ? ic.chev() : '')}
    </div>
    ${T.length ? `<div class="qlab">Your requests</div><div class="agrp">${T.slice().reverse().map(t => arow2('openTicket', t.id, ic.info(18), t.type, `${t.id} · ${t.status} · ${fDate(t.at)}`)).join('')}</div>` : ''}
    <div class="qlab">Common questions</div>
    <div class="faq">${FAQ.map(([q, a], i) => `<button class="fq" aria-expanded="${S.faq === i}" data-act="faq" data-v="${i}"><span>${q}</span>${ic.down ? ic.down(16) : ''}</button>${S.faq === i ? `<p class="fa">${a}</p>` : ''}`).join('')}</div>`, '');
}
const ITYPES = ['Driver was late', 'Driver didn\'t come', 'Driver behaviour', 'Car condition', 'Charged wrongly', 'Lost an item', 'App problem', 'Something else'];
function vIssue() {
  const P = S.past || [];
  return plain('Report a problem', `
    <div class="qlab" style="margin-top:4px">Which ride?</div>
    <div class="selw"><select data-f="iride" aria-label="Ride">${['', ...P.map((x, i) => String(i))].map(v => `<option value="${v}" ${S.form.iride === v ? 'selected' : ''}>${v === '' ? 'Not about a ride' : `${P[+v].d} · ${P[+v].leg} · ${P[+v].pk}`}</option>`).join('')}</select>${ic.down ? ic.down(16) : ''}</div>
    ${!P.length ? `<p class="note-line">${ic.info(16)}<span>No completed rides yet. You can still tell us about your plan or payments.</span></p>` : ''}
    <div class="qlab">What happened?</div>
    <div class="chips2">${ITYPES.map(t => `<button class="chip2" aria-pressed="${S.form.itype === t}" data-act="itype" data-v="${t}">${t}</button>`).join('')}</div>${fieldErr('itype')}
    <div class="qlab">Tell us more</div>
    <label class="fld2 ${S.ferr && S.ferr.idesc ? 'bad' : ''}"><span class="inp ta"><textarea data-f="idesc" rows="4" maxlength="600" placeholder="What happened, and when?">${esc(S.form.idesc || '')}</textarea></span></label>${fieldErr('idesc')}
    ${S.netErr ? offlineLine('Your report') : ''}`,
    `<button class="cta" id="fcta" data-act="sendIssue" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Sending…' : 'Send'}</button>`);
}
function vTicket() {
  const t = (S.tickets || []).find(x => x.id === S.sel);
  return plain(t.id, `<div class="rcpt"><div class="rc-h"><b style="font-size:22px">${esc(t.type)}</b><small>${t.status} · sent ${fDay(t.at)}</small></div>
    ${t.ride ? `<div class="rc-r"><span>Ride</span><b>${esc(t.ride)}</b></div>` : ''}<p class="rc-n" style="color:var(--fg);font-size:14px">${esc(t.desc)}</p></div>
    <p class="note-line">${ic.info(16)}<span>We'll reply in your chat with us and by SMS. Ride problems that cost you a ride are credited back.</span></p>`,
    `<button class="cta" data-act="openChat" data-v="support">Open chat</button>`);
}
function vChat() {
  const who = S.chatWith; const sup = who === 'support'; const dv = S.sub && S.sub.mode === 'auto' ? ADRIVER : DRIVER;
  const log = sup ? S.chat : S.dchat; const quick = sup ? ['My driver is late', 'Change my pickup point', 'Refund question'] : ['I\'m coming', '2 minutes', 'At the main gate', 'Please wait'];
  return plain(sup ? 'Bloop support' : dv.name, `
    <div class="chat" id="chatLog">${log.length ? log.map(m => `<div class="msgb ${m.me ? 'me' : ''} ${m.failed ? 'fail' : ''}">${esc(m.t)}${m.failed ? `<button class="linkbtn" data-act="retryMsg" data-v="${m.id}">Not sent · Retry</button>` : ''}</div>`).join('') : `<p class="sub" style="text-align:center;margin-top:30px">${sup ? 'Ask us anything about your rides, plan or payments.' : `Messages go to ${dv.name} through Bloop. Your number stays private.`}</p>`}
    ${S.typing ? `<div class="msgb typ"><i></i><i></i><i></i></div>` : ''}</div>
    <div class="chips2">${quick.map(q => `<button class="chip2" data-act="sendMsg" data-v="${esc(q)}">${q}</button>`).join('')}</div>`,
    `<div class="chatin"><span class="inp"><input id="chatIn" data-f="msg" placeholder="Type a message" value="${esc(S.form.msg || '')}" maxlength="300"></span><button class="sendb" data-act="sendMsg" aria-label="Send">${I('<path d="M4 12l16-8-6 16-2-7z"/>', 18)}</button></div>`);
}
function vLegal() {
  const terms = S.legalTab !== 'privacy';
  const T = terms ? [['The service', 'Bloop Commute runs scheduled rides between your home and office on the days and times you set, with our own drivers and vehicles.'], ['Plans and payment', 'Plans are paid in advance online. There is no surge pricing. Plans renew automatically if you leave renewal on; we remind you 3 days before.'], ['Skips and refunds', 'Skipped rides before the cut-off come back as 2 cash refunds a month and the rest as wallet credit. Wallet credit doesn\'t expire.'], ['Waiting and no-shows', 'Drivers wait 5 minutes free. A ride you miss after that counts as taken.'], ['Conduct and safety', 'Rides start only with your PIN. SOS alerts our team and your emergency contact.']]
    : [['What we collect', 'Your name, mobile number, optional email, home and office addresses, ride times, payments, and your location during a ride.'], ['Why', 'To plan cars, send your driver to the right place, keep you safe and send receipts.'], ['Who sees it', 'Your driver sees your first name and pickup point. Your number is masked. Your emergency contact gets your live trip only if you press SOS.'], ['Payments', 'Card and UPI details are handled by our payment partner. We never store card numbers.'], ['Your choices', 'Download your data or delete your account from Account → Your data.']];
  return plain('Terms and privacy', `<div class="toggle" role="tablist" style="margin-top:4px"><button role="tab" data-act="legalTab" data-v="terms" aria-pressed="${terms}">Terms</button><button role="tab" data-act="legalTab" data-v="privacy" aria-pressed="${!terms}">Privacy</button></div>
    <p class="note-line">${ic.info(16)}<span>Draft for review. Final text comes from legal.</span></p>
    ${T.map(([h, p]) => `<h3 class="lg-h">${h}</h3><p class="lg-p">${p}</p>`).join('')}`, '');
}
function vNight() {
  return plain('Night rides', `<p class="sub" style="margin-top:4px">For rides between 11 pm and 6 am.</p>
    ${[['Door drop', 'The car drops you at your door, not a nearby point.'], ['Driver waits', 'Until you\'re inside. Tap “I’m in” to let them go.'], ['Route watch', 'We\'re alerted if the car leaves the route or stops for more than 5 minutes.'], ['Night rate', '15% more for rides in this window, already in your plan price.']].map(([t, s]) => `<div class="swrow"><span class="tl">${t}<small>${s}</small></span><span></span></div>`).join('')}
    ${S.contact ? '' : `<p class="note-line">${ic.shield(16)}<span>Add an emergency contact so SOS can reach someone you trust. <button class="linkbtn" data-act="acctGo" data-v="emergency">Add one</button></span></p>`}`, '');
}
function vData() {
  return plain('Your data', `<div class="agrp" style="margin-top:6px">
      ${arow2('download', 'data', I('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 18), 'Download my data', 'Profile, places, plan, rides and payments')}
      ${arow2('acctGo', 'deleteAcct', ic.x ? ic.x(18) : '', 'Delete my account', 'Permanent')}
    </div>${S.dlMsg ? `<p class="note-line">${ic.info(16)}<span>${S.dlMsg}</span></p>` : ''}`, '');
}
function vDelete() {
  const s = S.sub; const active = s && (s.rides - s.used) > 0 && s.end > now();
  if (active) return plain('Delete account', `<h2 class="title" style="margin-top:4px">End your plan first</h2>
    <p class="sub">You have ${s.rides - s.used} rides left on your plan until ${fDate(s.end - DAY)}. Cancel the plan (unused rides go to your wallet), then come back here.</p>`,
    `<button class="cta" data-act="sheet" data-v="cancelPlan">Cancel my plan</button>`);
  return plain('Delete account', `<h2 class="title" style="margin-top:4px">This can't be undone</h2>
    <p class="sub">We delete your profile, places and saved settings. Ride and payment records are kept as the law requires.</p>
    ${S.wallet > 0 ? `<p class="err-line">${ic.alert(16)}<span>You have ${inr(S.wallet)} in your wallet. Use it first, or contact us before deleting. <button class="linkbtn" data-act="openChat" data-v="support">Chat with us</button></span></p>` : ''}
    <div style="margin-top:18px">${fld('Type DELETE to confirm', 'confirm', 'type="text" autocomplete="off" autocapitalize="characters"')}</div>
    ${S.netErr ? offlineLine('Deleting') : ''}`,
    `<button class="cta danger" id="fcta" data-act="doDelete" ${VALID.deleteAcct() && !S.busy ? '' : 'disabled'}>${S.busy ? 'Deleting…' : 'Delete my account'}</button>`);
}
function vPast() {
  const P = S.past || [];
  return plain('Completed rides', P.length ? `<div class="agrp" style="margin-top:6px">${P.map((x, i) => arow2('pastRide', i, ic.repeat(18), `${x.d} · ${esc(x.leg)}`, `${x.pk} pickup · ${esc(x.note)}`)).join('')}</div>` :
    `<div class="empty2">${ic.repeat(28)}<b>No rides yet</b><small>Your completed rides show here.</small></div>`, '');
}
function vPastRide() {
  const x = S.past[S.sel]; const dv = S.sub && S.sub.mode === 'auto' ? ADRIVER : DRIVER;
  return plain('Ride', `<div class="rcpt"><div class="rc-h"><b style="font-size:22px">${esc(x.d)}</b><small>${esc(x.leg)} · ${esc(x.note)}</small></div>
    ${[['Pickup', x.pk], ['Driver', `${dv.name} · ${dv.plate}`], ['Paid by', x.sub || 'Your plan']].map(([k, v]) => `<div class="rc-r"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>`,
    `<button class="cta" data-act="issueFor" data-v="${S.sel}">Report a problem with this ride</button>`);
}

/* ================= sheets added ================= */
function moreSheet(kind, v) {
  const dv = S.sub && S.sub.mode === 'auto' ? ADRIVER : DRIVER;
  if (kind === 'logout') return `<h3>Log out?</h3><p>Your plan keeps running and cars still come. You'll get ride alerts by SMS until you log back in.</p>
    <div class="btns"><button class="cta" data-act="doLogout">Log out</button><button class="textbtn" data-act="closeSheet">Stay</button></div>`;
  if (kind === 'sos') {
    if (S.sosSent) return `<h3>Help is on the way</h3><p>Our safety team has your live location and is calling you now.${S.contact ? ` ${esc(S.contact.name)} got your live trip by SMS.` : ''}</p>
      <div class="btns"><button class="cta" data-act="callSupport">Call safety team</button><button class="textbtn" data-act="closeSheet">Close</button></div>`;
    return `<h3>SOS</h3><p>Hold the button for 2 seconds. We alert our safety team${S.contact ? ` and ${esc(S.contact.name)}` : ''} with your live location.</p>
      <button class="sosb" id="sosHold"><span class="sos-f"></span><b>Hold for SOS</b></button>
      ${S.contact ? '' : `<p class="note-line">${ic.info(16)}<span>No emergency contact yet. <button class="linkbtn" data-act="acctGo" data-v="emergency">Add one</button></span></p>`}
      <p class="note-line">${ic.phone(16)}<span>In immediate danger, call 112.</span></p>
      <div class="btns"><button class="textbtn" data-act="closeSheet">Cancel</button></div>`;
  }
  if (kind === 'share') {
    const link = `https://bloop.app/t/${(S.sub && S.sub.id || 'BLC').toLowerCase()}-${(S.trip && S.trip.date % 1000) || 0}`;
    return `<h3>Share this trip</h3><p>Anyone with the link sees your car, driver and live location until the ride ends.</p>
      <div class="inp" style="margin-top:12px"><input readonly value="${link}" id="shareLink" aria-label="Trip link"></div>
      ${S.copied ? `<p class="note-line ok">${ic.check(16)}<span>${S.copied}</span></p>` : ''}
      <div class="btns"><button class="cta" data-act="shareTrip" data-v="${link}">Share</button><button class="textbtn" data-act="copyLink" data-v="${link}">Copy link</button></div>`;
  }
  if (kind === 'call') {
    const sup = v === 'support';
    return `<h3>${sup ? 'Calling Bloop support' : `Calling ${dv.name}`}</h3><p>${sup ? 'Commute-hours line, 5 am to 11 pm.' : 'Through a masked line. Neither of you sees the other\'s number.'}</p>
      <div class="callw"><span class="call-av">${sup ? 'B' : dv.name[0]}</span><span class="call-t num" data-since="${Date.now()}">Connecting…</span></div>
      <p class="note-line">${ic.info(16)}<span>Prototype: the call itself is simulated here.</span></p>
      <div class="btns"><button class="cta danger" data-act="closeSheet">End call</button></div>`;
  }
  return null;
}

/* ================= actions added ================= */
function sim(ms, fn) { S.busy = true; S.netErr = false; render(); setTimeout(() => { S.busy = false; if (!net()) { S.netErr = true; render(); return; } fn(); }, ms); }
function sendOtp() {
  S.auth.phone = S.form.phone; S.auth.code = String(Math.floor(100000 + Math.random() * 900000));
  S.auth.sentAt = Date.now(); S.auth.err = null; S.form.otp = '';
  const lock = LS.get('bloop.lock', {}); if (lock[S.auth.phone] && Date.now() < lock[S.auth.phone]) S.auth.lockUntil = lock[S.auth.phone]; else { S.auth.lockUntil = 0; S.auth.tries = 0; }
  if (S.screen !== 'otp') goto('otp'); else render();
  if (!S.auth.lockUntil) setTimeout(() => { notify('Messages · BLOOPC', `${S.auth.code} is your Bloop code. It expires in ${OTP_TTL_MIN} minutes. Don't share it.`, false); clearTimeout(noteTimer); noteTimer = setTimeout(() => { document.getElementById('noteWrap').innerHTML = ''; }, 15000); }, 900);
}
function verifyOtp() {
  const a = S.auth; const code = S.form.otp;
  if (Date.now() > a.sentAt + OTP_TTL_MIN * 60000) { a.err = 'expired'; render(); return; }
  sim(700, () => {
    if (code !== a.code) {
      a.tries++; a.err = 'wrong'; S.form.otp = '';
      if (a.tries >= OTP_TRIES) { a.lockUntil = Date.now() + LOCK_MIN * 60000; const lock = LS.get('bloop.lock', {}); lock[a.phone] = a.lockUntil; LS.set('bloop.lock', lock); }
      render(); setTimeout(() => { const i = document.getElementById('otpIn'); i && i.focus(); }, 50); return;
    }
    if (a.mode === 'change') {
      if (ACCOUNTS[a.phone] && a.phone !== S.me.phone) { a.err = null; S.stack = ['home', 'account', 'profile']; S.screen = 'profile'; render(true); return notify('Number already in use', `${fmtPhone(a.phone)} has its own Bloop account. Use a different number.`, false); }
      delete ACCOUNTS[S.me.phone]; S.me.phone = a.phone; startSession(a.phone); saveAccount();
      S.stack = ['home', 'account']; S.screen = 'profile'; S.form = { name: S.me.name, email: S.me.email || '' }; render(true);
      return notify('Number changed', `You'll sign in with ${fmtPhone(a.phone)} from now on.`, false);
    }
    document.getElementById('noteWrap').innerHTML = ''; startSession(a.phone);
    if (restoreAccount(a.phone)) { S.stack = []; S.screen = 'home'; render(true); return notify(`Welcome back, ${S.me.name}`, S.sub ? 'Your plan and rides are as you left them.' : 'Pick up where you left off.', false); }
    S.me = { name: '', phone: a.phone, email: '' }; S.form = { name: '', email: '', agree: false }; S.stack = []; S.screen = 'setup'; render(true);
  });
}
function doLogout() {
  saveAccount(); endSession(); closeSheet();
  const keepDemo = S.form; S = fresh(); S.screen = 'welcome'; S.form = {}; render(true);
}
function download(kind) {
  let name, body, type;
  if (kind === 'receipt') { const p = S.payments[S.sel]; name = `bloop-receipt-${p.id}.txt`; type = 'text/plain'; body = `BLOOP COMMUTE - RECEIPT\nReceipt no: ${p.id}\nDate: ${fDay(p.at)}\nFor: ${p.desc}\nPlan: ${p.plan || '-'}\nFrom wallet: Rs ${p.wallet || 0}\nCharged: Rs ${p.amount} (${payName(p.method)})\nName: ${S.me.name}\nPhone: ${fmtPhone(S.me.phone)}\n`; }
  else { name = 'bloop-my-data.json'; type = 'application/json'; const snap = {}; ACC_KEYS.forEach(k => snap[k] = S[k]); body = JSON.stringify(snap, null, 2); }
  (async () => {
    let dl = null; try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) { dl = null; }
    if (!dl) { S.dlMsg = 'Saving files isn\'t available in this view. Open the app in a browser to save it.'; render(); return; }
    try { await dl.save({ filename: name, data: body }); S.dlMsg = `Saved ${name}.`; }
    catch (e) { S.dlMsg = e && e.code === 'declined' ? 'Not saved.' : e && e.code === 'rate_limited' ? 'Another save is open. Try again in a moment.' : 'Couldn\'t save the file here.'; }
    render();
  })();

}
function pushMsg(text) {
  const log = S.chatWith === 'support' ? S.chat : S.dchat; const id = Date.now();
  if (!net()) { log.push({ id, t: text, me: true, failed: true }); S.form.msg = ''; render(); return; }
  log.push({ id, t: text, me: true }); S.form.msg = ''; S.typing = true; render(); scrollChat();
  const sup = S.chatWith === 'support';
  setTimeout(() => {
    S.typing = false;
    const reply = sup ? (/late/i.test(text) ? 'Sorry about that. I can see your ride and I\'m checking with the driver now. If it costs you the ride, we\'ll credit it back.' : /pickup/i.test(text) ? 'Sure. Tell me the new pickup point and from which day. Changes apply from the next day.' : /refund/i.test(text) ? 'Skipped rides before the cut-off come back as 2 cash refunds a month, then wallet credit. What would you like to check?' : 'Thanks, I\'m on it. I\'ll reply here in a few minutes.')
      : (/wait/i.test(text) ? 'Okay, waiting.' : 'Okay 👍');
    log.push({ id: Date.now(), t: reply, me: false }); if (S.screen === 'chat') { render(); scrollChat(); }
  }, 1500);
}
function scrollChat() { setTimeout(() => { const sc = document.getElementById('scroll'); if (sc) sc.scrollTop = sc.scrollHeight; }, 20); }
function moreAct(a, v) {
  switch (a) {
    case 'authStart': S.auth = { mode: 'login', tries: 0 }; S.form = { phone: '' }; return goto('phone');
    case 'sendOtp': if (!submitCheck('phone')) return; S.ferr = {}; return sim(800, sendOtp);
    case 'resendOtp': return sim(600, sendOtp);
    case 'otpChange': S.auth.mode = S.auth.mode === 'change' ? 'change' : 'login'; S.form = { phone: '' }; S.screen = 'phone'; S.ferr = {}; render(true); return;
    case 'agree': S.form.agree = !S.form.agree; if (S.ferr) delete S.ferr.agree; return render();
    case 'saveSetup': if (!submitCheck('setup')) return; return sim(700, () => { S.me = { name: S.form.name.trim(), phone: S.auth.phone, email: (S.form.email || '').trim() }; S.notifs = { ...DEFAULT_NOTIFS }; S.perms = S.perms || {}; saveAccount(); goto('perms', false); S.stack = []; });
    case 'perm': {
      const done = r => { S.perms = { ...(S.perms || {}), [v]: r }; render(); };
      try {
        if (v === 'notif') { if (!('Notification' in window)) return done('denied'); Notification.requestPermission().then(r => done(r === 'granted' ? 'granted' : 'denied')).catch(() => done('denied')); }
        else { if (!navigator.geolocation) return done('denied'); navigator.geolocation.getCurrentPosition(() => done('granted'), () => done('denied'), { timeout: 8000 }); }
      } catch (e) { done('denied'); }
      return;
    }
    case 'permsDone': S.perms = { notif: 'skipped', loc: 'skipped', ...(S.perms || {}) }; S.stack = []; S.screen = 'home'; render(true); return notify(`You're in, ${S.me.name}`, 'Set up your commute once and you won\'t book again.', false);
    case 'acctGo': {
      closeSheet(); if (v === 'profile') S.form = { name: S.me.name, email: S.me.email || '' };
      if (v === 'emergency') S.form = S.contact ? { cname: S.contact.name, cphone: S.contact.phone, rel: S.contact.rel } : { cname: '', cphone: '', rel: '' };
      if (v === 'deleteAcct') S.form = { confirm: '' };
      S.saved = false; S.dlMsg = ''; return goto(v);
    }
    case 'saveProfile': if (!submitCheck('profile')) return; return sim(700, () => { S.me.name = S.form.name.trim(); S.me.email = (S.form.email || '').trim(); S.saved = true; saveAccount(); render(); });
    case 'changePhone': S.auth = { mode: 'change', tries: 0 }; S.form = { phone: '' }; return goto('phone');
    case 'relPick': S.form.rel = v; return render();
    case 'saveContact': if (!submitCheck('emergency')) return; return sim(700, () => { const had = !!S.contact; S.contact = { name: S.form.cname.trim(), phone: S.form.cphone, rel: S.form.rel || '' }; saveAccount(); back(); notify(had ? 'Contact updated' : 'Emergency contact added', `${S.contact.name} gets your live trip only if you press SOS.`, false); });
    case 'removeContact': S.contact = null; saveAccount(); back(); return notify('Contact removed', 'SOS will alert our safety team only.', false);
    case 'notif': S.notifs[v] = !S.notifs[v]; saveAccount(); return render();
    case 'receipt': S.sel = +v; S.dlMsg = ''; return goto('receipt');
    case 'download': return download(v);
    case 'faq': S.faq = S.faq === +v ? null : +v; return render();
    case 'newIssue': S.form = { iride: '', itype: '', idesc: '' }; return goto('issue');
    case 'issueFor': S.form = { iride: String(v), itype: '', idesc: '' }; return goto('issue');
    case 'itype': S.form.itype = v; if (S.ferr) delete S.ferr.itype; return render();
    case 'sendIssue': if (!submitCheck('issue')) return; return sim(900, () => {
      const P = S.past || []; const id = 'SUP-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      S.tickets = [...(S.tickets || []), { id, type: S.form.itype, desc: S.form.idesc.trim(), ride: S.form.iride !== '' && P[+S.form.iride] ? `${P[+S.form.iride].d} · ${P[+S.form.iride].leg} · ${P[+S.form.iride].pk}` : '', status: 'Open', at: now() }];
      S.chat.push({ id: Date.now(), t: `We got your report ${id} (${S.form.itype}). Someone from the team will reply here.`, me: false });
      saveAccount(); S.stack = S.stack.filter(x => x !== 'issue'); S.screen = 'help'; render(true); notify('Report sent', `${id}. We'll reply in chat and by SMS.`, false);
    });
    case 'openTicket': S.sel = v; return goto('ticket');
    case 'openChat': closeSheet(); S.chatWith = v; S.form = { msg: '' }; goto('chat'); return scrollChat();
    case 'sendMsg': { const text = (v || S.form.msg || '').trim(); if (!text) return; return pushMsg(text); }
    case 'retryMsg': { const log = S.chatWith === 'support' ? S.chat : S.dchat; const m = log.find(x => String(x.id) === String(v)); if (!m) return; if (!net()) return notify('Still offline', 'The message will send when you\'re back online.', false); m.failed = false; render(); return; }
    case 'callSupport': { const h = new Date(Date.now() + IST).getUTCHours(); if (h < 5 || h >= 23) return notify('Line closed', 'The call line runs 5 am to 11 pm. Chat is open now.', false); return openSheet('call', 'support'); }
    case 'legal': closeSheet(); S.legalTab = v; return goto('legal');
    case 'legalTab': S.legalTab = v; return render();
    case 'logout': return openSheet('logout');
    case 'doLogout': return doLogout();
    case 'doDelete': return sim(1000, () => { delete ACCOUNTS[S.me.phone]; LS.set('bloop.accounts', ACCOUNTS); endSession(); S = fresh(); S.screen = 'welcome'; S.form = {}; render(true); notify('Account deleted', 'Your profile and saved details are gone. Thanks for riding with Bloop.', false); });
    case 'pastList': return goto('past');
    case 'pastRide': S.sel = +v; return goto('pastRide');
    case 'shareTrip': if (navigator.share) { navigator.share({ title: 'My Bloop ride', url: v }).catch(() => { }); return; } return moreAct('copyLink', v);
    case 'copyLink': { const ok = () => { S.copied = 'Link copied.'; openSheet('share'); }; try { navigator.clipboard.writeText(v).then(ok, () => { const i = document.getElementById('shareLink'); i && i.select(); S.copied = 'Select the link above and copy it.'; openSheet('share'); }); } catch (e) { S.copied = 'Select the link above and copy it.'; openSheet('share'); } return; }
    case 'retryQuote': S.quoteKey = ''; onEnter(); return render();
  }
  return undefined;
}
const MORE_ACTS = new Set(['authStart', 'sendOtp', 'resendOtp', 'otpChange', 'agree', 'saveSetup', 'perm', 'permsDone', 'acctGo', 'saveProfile', 'changePhone', 'relPick', 'saveContact', 'removeContact', 'notif', 'receipt', 'download', 'faq', 'newIssue', 'issueFor', 'itype', 'sendIssue', 'openTicket', 'openChat', 'sendMsg', 'retryMsg', 'callSupport', 'legal', 'legalTab', 'logout', 'doLogout', 'doDelete', 'pastList', 'pastRide', 'shareTrip', 'copyLink', 'retryQuote']);

/* ================= form input, timers, SOS hold ================= */
function onFormInput(e) {
  const el = e.target; const k = el.dataset && el.dataset.f; if (!k) return;
  let val = el.type === 'checkbox' ? el.checked : el.value;
  if (['phone', 'cphone', 'otp'].includes(k)) { val = val.replace(/\D/g, '').slice(0, k === 'otp' ? 6 : 10); if (el.value !== val) el.value = val; }
  S.form[k] = val; if (S.ferr && S.ferr[k]) { delete S.ferr[k]; const fe = el.closest('.fld2'); fe && fe.classList.remove('bad'); const nx = fe && fe.nextElementSibling; if (nx && nx.classList.contains('ferr')) nx.remove(); }
  if (k === 'otp') {
    document.querySelectorAll('.otpw .ob').forEach((b, i) => { b.textContent = val[i] || ''; b.classList.toggle('cur', i === val.length); });
    if (S.auth.err) { S.auth.err = null; }
    if (val.length === 6) verifyOtp();
    return;
  }
  const c = document.getElementById('fcta'); const vf = VALID[S.screen];
  if (c && vf && !S.busy) c.disabled = !vf();
}
setInterval(() => {
  document.querySelectorAll('[data-until]').forEach(el => {
    const s = Math.max(0, Math.ceil((+el.dataset.until - Date.now()) / 1000));
    el.textContent = el.dataset.fmt === 'mmss' ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : s;
    if (s === 0 && !el.dataset.fired) { el.dataset.fired = '1'; if (S.screen === 'otp' && S.auth.lockUntil && Date.now() >= S.auth.lockUntil) { S.auth.lockUntil = 0; S.auth.tries = 0; } render(); }
  });
  document.querySelectorAll('[data-since]').forEach(el => { const s = Math.floor((Date.now() - +el.dataset.since) / 1000); el.textContent = s < 2 ? 'Connecting…' : s < 4 ? 'Ringing…' : `${Math.floor((s - 4) / 60)}:${String((s - 4) % 60).padStart(2, '0')}`; });
}, 1000);
let sosT = null;
function sosDown(e) { const b = e.target.closest('#sosHold'); if (!b) return; e.preventDefault(); b.classList.add('hold'); sosT = setTimeout(() => { b.classList.remove('hold'); S.sosSent = true; openSheet('sos'); }, 2000); }
function sosUp() { const b = document.getElementById('sosHold'); if (b) b.classList.remove('hold'); clearTimeout(sosT); }
document.addEventListener('pointerdown', sosDown); document.addEventListener('pointerup', sosUp); document.addEventListener('pointerleave', sosUp, true);

const VIEWS = { home: vHome, route: vRoute, days: vDays, times: vTimes, ride: vRide, plan: vPlan, review: vReview, done: vDone, trip: vTrip, week: vWeek, rides: vRides, account: vAccount,
  splash: vSplash, intro: vIntro, welcome: vWelcome, phone: vPhone, otp: vOtp, setup: vSetup, perms: vPerms, profile: vProfile, emergency: vEmergency, notifs: vNotifs, receipts: vReceipts, receipt: vReceipt,
  help: vHelp, issue: vIssue, ticket: vTicket, chat: vChat, legal: vLegal, night: vNight, data: vData, deleteAcct: vDelete, past: vPast, pastRide: vPastRide };
let lastScreen = null;
function render(animate) {
  const sc0 = document.getElementById('scroll'); const keep = !animate && sc0 ? sc0.scrollTop : 0;
  const changed = S.screen !== lastScreen; lastScreen = S.screen;
  if (!S.me && !['splash', 'intro', 'welcome', 'phone', 'otp', 'setup', 'legal'].includes(S.screen)) { S.screen = 'welcome'; S.stack = []; }
  const host = document.getElementById('view');
  host.outerHTML = VIEWS[S.screen]().replace('<div class="view', `<div id="view" class="view${changed && animate ? ' enter' : ''}`);
  const sc = document.getElementById('scroll'); if (sc) sc.scrollTop = keep;
  if (S.screen === 'route' && changed && (S.field === 'from' || S.field === 'to')) { const q = document.getElementById(S.field === 'from' ? 'qf' : 'qt'); q && q.focus({ preventScroll: true }); }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) document.querySelectorAll('#view svg').forEach(v => v.pauseAnimations && v.pauseAnimations());
  document.getElementById('d-next').disabled = !S.sub || !S.trip;
  document.getElementById('d-sun').disabled = !S.sub || S.sub.type !== 'hybrid';
  if (demo.offline && S.screen !== 'splash') document.getElementById('view').insertAdjacentHTML('afterbegin', `<div class="offbar" role="status">${ic.alert(14)} You're offline. Showing saved info.</div>`);
  if (S.screen === 'intro') introTick();
  saveAccount();
}

/* ================= actions ================= */
function book() {
  S.submitting = true; S.payError = false; render();
  setTimeout(() => {
    S.submitting = false;
    if (!net()) { S.payError = true; render(); return; }
    if (demo.payFail && !S.payFailedOnce) { S.payFailedOnce = true; S.payError = true; render(); return; }
    const q = quote(); const t = planTotal(S.plan, q);
    const useWallet = Math.min(S.wallet, t.total);
    if (useWallet) { S.wallet -= useWallet; S.walletLog.push({ t: 'Used for plan', a: -useWallet }); }
    const weeks = t.weeks;
    S.sub = { id: 'BLC-' + Math.random().toString(36).slice(2, 7).toUpperCase(), from: S.from, to: S.to, km: q.km, mode: S.mode, type: S.type, days: usualDays(), am: [...S.am], pm: [...S.pm], minDays: S.minDays, legs: S.legs, arrive: S.arrive, leave: S.leave, perDay: { ...S.perDay }, perPm: { ...S.perPm },
      plan: S.type === 'hybrid' ? 'week' : S.plan, start: S.start, end: S.start + weeks * 7 * DAY, perRide: q.perRide, rides: t.rides, used: 0, total: t.total, paid: t.total - useWallet, autopay: S.autopay };
    S.sub.cal = buildCal(S.sub);
    S.payments.push({ id: 'RCP-' + Math.random().toString(36).slice(2, 8).toUpperCase(), at: now(), amount: S.sub.paid, wallet: useWallet, desc: `${planName(S.sub.plan)} plan · ${modeName(S.sub.mode)}`, plan: `${planName(S.sub.plan)}, ${S.sub.rides} rides`, method: S.pay });
    S.trip = nextLeg(null); S.pickNext = null; S.wkOff = 0;
    S.stack = []; S.screen = 'done'; render(true);
  }, 1400);
}
function peekAfter(t) { const n = nextLeg(t); return n ? `${relDay(n.date).toLowerCase()}, ${fMin(tripTimes(n).pick)}` : 'none left'; }
function advanceTrip() {
  const s = S.sub; let t = S.trip; if (!s || !t) return;
  const dv = s.mode === 'auto' ? ADRIVER : DRIVER;
  if (['completed', 'failed', 'noshow'].includes(t.stage)) {
    S.trip = nextLeg(t); t = S.trip;
    if (!t) { render(); return notify('Plan finished', 'All rides used. Renew to keep your car coming.', false); }
    render(); return notify(`Next: ${legName(t.leg).toLowerCase()} ride`, `${fDay(t.date)}, pickup ${fMin(tripTimes(t).pick)}. Driver by ${CFG.remindAt} the night before.`);
  }
  const i = TSTAGES.indexOf(t.stage); const nx = TSTAGES[i + 1]; const tt = tripTimes(t);
  if (nx === 'assigned' && demo.noCar) {
    t.stage = 'failed'; s.cal[t.date][t.leg] = 'fail'; s.used++;
    render(); return notify("We couldn't send a car", `${legName(t.leg)} ride on ${fDay(t.date)}: ${inr(s.perRide)} refunded in cash to ${payName(S.pay)}. Book any cab; we're sorry.`);
  }
  if (nx === 'onboard' && demo.noShow) {
    t.stage = 'noshow'; s.cal[t.date][t.leg] = 'noshow'; s.used++;
    S.past.unshift({ d: fDate(t.date), leg: legName(t.leg), pk: fMin(tt.pick), note: 'No-show', sub: 'Ride used' });
    render(); return notify('Marked as no-show', `${dv.name} waited ${CFG.freeWait} min. This ride is used.${t.leg === 'am' && s.legs === 'both' ? ' Your evening ride still runs.' : ''}`);
  }
  t.stage = nx;
  if (nx === 'completed') { s.cal[t.date][t.leg] = 'done'; s.used++; S.peek = peekAfter(t); S.past.unshift({ d: fDate(t.date), leg: legName(t.leg), pk: fMin(tt.pick), note: t.leg === 'am' ? '6 min early' : 'On time', sub: `${inr(s.perRide)} · ${s.mode === 'auto' ? 'Auto' : 'Cab'}` }); }
  const n = {
    assigned: ['Driver for tomorrow', `${dv.name} · ${dv.car} · ${dv.plate}. Pickup ${fMin(tt.pick)}. Start PIN ${t.pin}.`],
    onway: [`${dv.name} is 4 min away`, `Look for ${dv.plate}. Start PIN ${t.pin}.`],
    arrived: ['Your ride is here', `${dv.name} waits ${CFG.freeWait} min free. Start PIN ${t.pin}.`],
    onboard: ['Ride started', `${t.leg === 'am' ? 'At work' : 'Home'} by about ${fMin(tt.drop)}. End PIN ${t.endPin}.`],
    completed: [t.leg === 'am' ? "You're at work" : "You're home", t.leg === 'am' ? `6 min early. ${s.legs === 'both' ? `Evening pickup ${fMin(s.leave)}.` : ''}` : 'See you tomorrow.']
  }[nx];
  render(); notify(n[0], n[1]);
}
function setPlace(id) {
  const p = ALL().find(x => x.id === id); if (!p) return;
  if (S.field === 'from') { S.from = p; S.q = ''; S.field = S.to ? 'none' : 'to'; }
  else { S.to = p; S.q = ''; S.field = S.from ? 'none' : 'from'; }
  render();
}
function act(a, v) {
  if (MORE_ACTS.has(a)) return moreAct(a, v);
  switch (a) {
    case 'back': return back();
    case 'closeNote': document.getElementById('noteWrap').innerHTML = ''; return;
    case 'fanTrips': return fanTrips();
    case 'acct': return v === 'logout' ? openSheet('logout') : v === 'legal' ? moreAct('legal', 'terms') : moreAct('acctGo', v);
    case 'go': if (v === 'trip' && !S.trip) return; return go(v);
    case 'openTrip': document.getElementById('noteWrap').innerHTML = ''; if (S.trip && S.screen !== 'trip') { S.stack = [S.screen]; S.screen = 'trip'; render(true); } return;
    case 'editField': S.field = v; S.q = ''; return render();
    case 'homeField': S.field = v; S.q = ''; return go('route');
    case 'homeNext': S.field = 'none'; S.stack = v === 'plan' ? ['home', 'days'] : ['home']; S.screen = v; onEnter(); return render(true);
    case 'startSetup': { S.from = S.from || SAVED[0]; S.to = S.to || SAVED[1]; S.field = 'none'; S.q = ''; return go('route'); }
    case 'quick': { S.from = SAVED[0]; S.to = ALL().find(x => x.id === v); S.field = 'to'; S.stack = ['home', 'route']; S.screen = 'days'; return render(true); }
    case 'savedPick': { if (v === 'home') { S.from = SAVED[0]; S.field = 'to'; } else { S.to = SAVED[1]; S.field = 'from'; } return go('route'); }
    case 'place': return setPlace(v);
    case 'type': S.type = v; if (v === 'hybrid' && S.days.length > S.minDays) { const keep = usualDays().slice(0, S.minDays); S.am = S.am.filter(d => keep.includes(d)); S.pm = S.pm.filter(d => keep.includes(d)); } syncDays(); normTimes(); return render();
    case 'minDays': S.minDays = +v; if (S.days.length > S.minDays) { const keep = usualDays().slice(0, S.minDays); S.am = S.am.filter(d => keep.includes(d)); S.pm = S.pm.filter(d => keep.includes(d)); syncDays(); } return render();
    case 'leg': S.slot = null; return openSheet('slot', v);
    case 'slotT': { const am = S.slot.key.endsWith('am'); const [lo, hi] = am ? AM_RANGE : PM_RANGE; S.slot.t = Math.max(lo, Math.min(hi, S.slot.t + +v)); return openSheet('slot', S.slot.key); }
    case 'slotSet': S.slot.t = +v; return openSheet('slot', S.slot.key);
    case 'slotDay': { const x = +v; S.slot.days = S.slot.days.includes(x) ? S.slot.days.filter(y => y !== x) : [...S.slot.days, x]; return openSheet('slot', S.slot.key); }
    case 'slotSave': { const [d, l] = S.slot.key.split('|'); const am = l === 'am'; S.slot.days.forEach(x => { if (!S[l].includes(x)) S[l].push(x); (am ? S.perDay : S.perPm)[x] = S.slot.t; });
      syncDays(); normTimes(); S.slot = null; closeSheet(); return render(); }
    case 'slotOff': { const [d, l] = S.slot.key.split('|'); S[l] = S[l].filter(x => x !== +d); delete (l === 'am' ? S.perDay : S.perPm)[d]; syncDays(); normTimes(); S.slot = null; closeSheet(); return render(); }
    case 'day': { const d = +v; S.days = S.days.includes(d) ? S.days.filter(x => x !== d) : [...S.days, d]; Object.keys(S.perDay).forEach(k => { if (!S.days.includes(+k)) delete S.perDay[k]; }); return render(); }
    case 'legs': S.legs = v; return render();
    case 'arrive': { const [p0, e0] = clockNow(); S.arrive = +v; document.querySelectorAll('.lr').forEach(x => x.setAttribute('aria-checked', +x.dataset.v === S.arrive)); return updClocks(p0, e0); }
    case 'leave': { const [p0, e0] = clockNow(); S.leave = +v; document.querySelectorAll('.tchips [data-act="leave"]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.v === S.leave)); if (S.legs === 'pm') updClocks(p0, e0); return; }
    case 'shiftToggle': S.shift = !S.shift; return render();
    case 'mode': if (demo.noCab && v === 'cab') return; S.mode = v; return render();
    case 'plan': if (S.type === 'hybrid') return; S.plan = v; return render();
    case 'start': S.start = +v; closeSheet(); return render();
    case 'calM': S.calM = (S.calM || 0) + +v; return openSheet('start');
    case 'autopay': S.autopay = !S.autopay; return render();
    case 'autopaySub': S.sub.autopay = !S.sub.autopay; render(); return notify(S.sub.autopay ? 'Auto-renew on' : 'Auto-renew off', S.sub.autopay ? 'We\'ll remind you 3 days before.' : `Your plan ends ${fDay(S.sub.end)}.`, false);
    case 'next': return next(v);
    case 'edit': closeSheet(); S.editing = true; return go(v);
    case 'edit2': S.editing = false; return go(v);
    case 'sheet': return openSheet(v);
    case 'introNext': S.introI = Math.min((S.introI || 0) + 1, INTRO.length - 1); return render();
    case 'introGo': S.introI = +v; return render();
    case 'introSkip': clearTimeout(window.__introT); S.stack = []; S.screen = 'welcome'; return render(true);
    case 'sheet2': { const [k, d] = v.split('|'); return openSheet(k, d); }
    case 'sheetDay': return openSheet('day', v);
    case 'closeSheet': return closeSheet();
    case 'setPay': S.pay = v; S.payError = false; closeSheet(); return render();
    case 'book': return book();
    case 'tab':
      closeSheet();
      if (v === 'rides') { S.stack = []; S.screen = 'rides'; S.tripsFan = false; render(true); return countUp(); }
      if (v === 'week') { if (S.screen === 'week') return; S.stack = []; S.screen = 'week'; return render(true); }
      if (v === 'ride') { if (S.screen === 'home') return; S.stack = []; S.screen = 'home'; return render(true); }
      if (v === 'account') { if (S.screen === 'account') return; S.stack = []; S.screen = 'account'; return render(true); }
      return;
    case 'wk': S.wkOff = Math.max(0, Math.min(maxWk(), S.wkOff + +v)); return render();
    case 'askSkip': return openSheet('skip', v);
    case 'skipTrip': return openSheet('skip', `${S.trip.date}|${S.trip.leg}`);
    case 'doSkip': {
      const [d, l] = v.split('|'); const s = S.sub; const date = +d; if (now() >= skipCutoff(date, l)) return closeSheet();
      const wasExtra = s.cal[date][l] === 'extra';
      s.cal[date][l] = wasExtra ? 'off' : 'skip';
      const rk = refundKind();
      if (rk === 'cash') S.cashUsed++; else { S.wallet += s.perRide; S.walletLog.push({ t: `Skipped ${fDate(date)} ${legName(l).toLowerCase()}`, a: s.perRide }); }
      if (!wasExtra) s.used++;
      if (S.trip && S.trip.date === date && S.trip.leg === l) S.trip = nextLeg({ date, leg: l });
      closeSheet(); render();
      return notify('Ride skipped', rk === 'cash' ? `${inr(s.perRide)} back to ${payName(S.pay)} in 3 to 5 working days.` : `${inr(s.perRide)} added to your wallet.`, false);
    }
    case 'undoSkip': {
      const [d, l] = v.split('|'); const s = S.sub; const date = +d; s.cal[date][l] = 'ride'; s.used--;
      if (S.walletLog.length && S.walletLog[S.walletLog.length - 1].t.startsWith(`Skipped ${fDate(date)}`)) { S.wallet -= s.perRide; S.walletLog.pop(); } else if (S.cashUsed > 0) S.cashUsed--;
      if (!S.trip || date < S.trip.date || (date === S.trip.date && l === 'am' && S.trip.leg === 'pm')) S.trip = nextLeg(null);
      openSheet('day', date); return render();
    }
    case 'doExtra': {
      const [d, l] = v.split('|'); const s = S.sub; const date = +d;
      if (demo.noCab) { closeSheet(); return notify('No car free that day', `We can't add ${fDay(date)} ${legName(l).toLowerCase()}. Nothing was charged.`, false); }
      s.cal[date][l] = 'extra';
      const fromW = Math.min(S.wallet, s.perRide); if (fromW) { S.wallet -= fromW; S.walletLog.push({ t: `Extra day ${fDate(date)}`, a: -fromW }); }
      if (!S.trip || date < S.trip.date || (date === S.trip.date && l === 'am')) S.trip = nextLeg(null);
      if (s.perRide - fromW > 0) S.payments.push({ id: 'RCP-' + Math.random().toString(36).slice(2, 8).toUpperCase(), at: now(), amount: s.perRide - fromW, wallet: fromW, desc: `Extra day · ${fDate(date)}`, plan: planName(s.plan), method: S.pay });
      closeSheet(); render();
      return notify('Extra day added', `${fDay(date)}, ${legName(l).toLowerCase()} pickup ${fMin(tripTimes({ date, leg: l }).pick)}. ${fromW ? `${inr(fromW)} from wallet` : ''}${s.perRide - fromW > 0 ? `${fromW ? ', ' : ''}${inr(s.perRide - fromW)} charged to ${payName(S.pay)}` : ''}.`, false);
    }
    case 'doShift': {
      const [d, m] = v.split('|'); const s = S.sub; const date = +d; const c = s.cal[date];
      if (demo.noCab) { closeSheet(); return notify('No car free later', `Your ${fMin(s.leave)} pickup stays.`, false); }
      c.pmShift = +m; c.pmEarly = 0; closeSheet(); render(); if (!+m) return notify('Usual time is back', `${fDay(date)}: pickup ${fMin(s.leave)}.`, false); return notify('Evening pickup moved', `${fDay(date)}: pickup ${fMin(s.leave + +m)} instead of ${fMin(s.leave)}. Same price.`, false);
    }
    case 'doAmTime': {
      const [d, a] = v.split('|'); const s = S.sub; const date = +d; const c = s.cal[date]; const arr = +a;
      const base = s.perDay[wdOf(date)] != null ? s.perDay[wdOf(date)] : s.arrive;
      if (now() >= skipCutoff(date, 'am')) return closeSheet();
      if (arr !== base && demo.noCab) { closeSheet(); return notify('No car free then', `Your ${fMin(amPick(s.km, base))} pickup stays.`, false); }
      if (arr === base) delete c.amArrive; else c.amArrive = arr;
      if (S.trip && S.trip.date === date && S.trip.leg === 'am') S.trip = { ...S.trip };
      closeSheet(); render();
      return arr === base ? notify('Usual time is back', `${fDay(date)}: pickup ${fMin(amPick(s.km, base))}.`, false) : notify('Morning pickup moved', `${fDay(date)}: pickup ${fMin(amPick(s.km, arr))}, at work by ${fMin(arr)}. Same price.`, false);
    }
    case 'doEarly': {
      const [d, m] = v.split('|'); const s = S.sub; const date = +d; const c = s.cal[date];
      if (demo.noCab) { closeSheet(); return notify('No car free earlier', `Your ${fMin(s.leave)} pickup stays.`, false); }
      c.pmEarly = +m; c.pmShift = 0; closeSheet(); render(); return notify('Evening pickup moved', `${fDay(date)}: pickup ${fMin(s.leave - +m)}. Same price.`, false);
    }
    case 'otherDrop': closeSheet(); return notify('Change the address for one ride', 'Search the address; any price difference comes from your wallet. Needs 12 hours\' notice.', false);
    case 'pickDay': { const d = +v; const sel = S.pickDraft; S.pickDraft = sel.includes(d) ? sel.filter(x => x !== d) : [...sel, d].sort((a, b) => a - b); return openSheet('pickweek'); }
    case 'savePick': {
      const s = S.sub; S.pickNext = [...S.pickDraft].sort((a, b) => a - b);
      const nm = weekMonday(s.start) + 7 * DAY;
      WEEK.forEach(d => { const date = nm + (d - 1) * DAY; const c = s.cal[date]; const on = S.pickNext.includes(d); c.am = on && s.legs !== 'pm' ? 'ride' : 'off'; c.pm = on && s.legs !== 'am' ? 'ride' : 'off'; c.repeat = false; });
      const n = S.pickNext.length * legList2(s).length; closeSheet(); S.wkOff = 1; render();
      return notify('Next week set', `${daysLabel(S.pickNext)} · ${n} rides · ${inr(n * s.perRide)} charged Sunday night.`, false);
    }
    case 'pdStep': { const [d, st] = v.split('|'); const cur = arriveFor(+d); const nv = Math.max(arriveOpts()[0], Math.min(660, cur + +st)); if (nv === S.arrive) delete S.perDay[d]; else S.perDay[d] = nv; return openSheet('perday'); }
    case 'pdReset': S.perDay = {}; openSheet('perday'); return render();
    case 'closePerday': closeSheet(); return render();
    case 'changePlan': { closeSheet(); const s = S.sub; Object.assign(S, { from: s.from, to: s.to, type: s.type, days: [...s.days], am: [...(s.am || s.days)], pm: [...(s.pm || s.days)], minDays: s.minDays, legs: s.legs, arrive: s.arrive, leave: s.leave, perDay: { ...s.perDay }, perPm: { ...(s.perPm || {}) }, mode: s.mode, plan: s.plan, start: null }); S.stack = [S.screen]; S.editing = false; S.screen = 'route'; render(true); return notify('Changes start from the next day a car fits', 'The price difference goes to or from your wallet.', false); }
    case 'doCancelPlan': { const s = S.sub; const left = s.rides - s.used; const val = left * s.perRide; S.wallet += val; S.walletLog.push({ t: 'Plan cancelled, unused rides', a: val }); S.sub = null; S.trip = null; closeSheet(); S.stack = []; S.screen = 'account'; render(true); return notify('Plan cancelled', `${inr(val)} added to your wallet for ${left} unused rides.`, false); }
    case 'doWaitlist': closeSheet(); return notify("You're on the waitlist", 'We\'ll text you when we open near you.', false);
    case 'call': return openSheet('call', 'driver');
    case 'msg': return moreAct('openChat', 'driver');
    case 'sos': S.sosSent = false; return openSheet('sos');
    case 'share': S.copied = ''; return openSheet('share');
  }
}

const screenEl = document.getElementById('screen');
screenEl.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t || t.disabled) return; e.preventDefault(); act(t.dataset.act, t.dataset.v); });
screenEl.addEventListener('focusin', e => {
  const id = e.target.id; if (id !== 'qf' && id !== 'qt') return;
  const f = id === 'qf' ? 'from' : 'to'; if (S.field === f) return;
  S.field = f; S.q = ''; e.target.value = '';
  document.querySelectorAll('.plan .inp').forEach((x, i) => x.classList.toggle('focus', (i === 0) === (f === 'from')));
  document.getElementById('results').innerHTML = resultsHTML();
});
screenEl.addEventListener('input', e => { if (e.target.id === 'qf' || e.target.id === 'qt') { S.q = e.target.value; document.getElementById('results').innerHTML = resultsHTML(); return; } onFormInput(e); });
screenEl.addEventListener('change', e => { if (e.target.tagName === 'SELECT') onFormInput(e); });
screenEl.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (e.target.id === 'chatIn') { e.preventDefault(); act('sendMsg'); } else if (e.target.id === 'fPhone') { e.preventDefault(); if (VALID.phone()) act('sendOtp'); } });
screenEl.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.getElementById('modal').hidden) closeSheet(); });

/* ================= review controls ================= */
['noCab', 'payFail', 'noCar', 'noShow', 'offline'].forEach(k => {
  document.getElementById('d-' + k).addEventListener('change', e => {
    demo[k] = e.target.checked;
    if (k === 'payFail') S.payFailedOnce = false;
    if (k === 'noCab' && demo.noCab && S.mode === 'cab' && S.screen === 'plan') S.mode = 'auto';
    if (k === 'offline' && !demo.offline && S.quoteState === 'error') S.quoteKey = '';
    render();
  });
});
document.getElementById('d-next').addEventListener('click', advanceTrip);
document.getElementById('d-demo').addEventListener('click', () => {
  closeSheet(); const me = S.me || { name: 'Kartar', phone: '9845021210', email: '' }; const keep = {}; ACC_KEYS.forEach(k => keep[k] = S[k]);
  S = fresh(); if (S.me === null) { Object.assign(S, keep); S.me = me; S.sub = null; S.trip = null; } startSession(me.phone); S.from = SAVED[0]; S.to = SAVED[1]; S.am = [1, 2, 3, 4, 5]; S.pm = [1, 2, 3, 4, 5]; syncDays(); S.start = startOptions()[0];
  S.stack = ['home', 'route', 'days', 'plan']; S.screen = 'review'; render(true);
});
document.getElementById('d-sun').addEventListener('click', () => { if (!S.sub || S.sub.type !== 'hybrid') return; closeSheet(); S.stack = []; S.screen = 'home'; S.wkOff = 0; render(true); notify('Pick next week\'s office days', `By 11:59 pm tonight. If you don't, ${daysLabel(S.sub.days)} repeat.`, false); setTimeout(() => openSheet('pickweek'), 600); });
document.getElementById('d-reset').addEventListener('click', () => {
  Object.keys(demo).forEach(k => { demo[k] = false; document.getElementById('d-' + k).checked = false; });
  closeSheet(); document.getElementById('noteWrap').innerHTML = ''; ['bloop.accounts', 'bloop.session', 'bloop.lock'].forEach(k => LS.del(k)); ACCOUNTS = {}; boot();
});

/* ================= frame scaling + clock ================= */
function fit() {
  const slot = document.getElementById('slot'), phone = document.getElementById('phone');
  if (window.innerWidth <= 540) { slot.style.width = slot.style.height = ''; phone.style.transform = ''; return; }
  const s = Math.min(1, (window.innerHeight - 48) / 844);
  phone.style.transform = `scale(${s})`; slot.style.width = 390 * s + 'px'; slot.style.height = 844 * s + 'px';
}
function tick() { const d = ist(now()); document.getElementById('clock').textContent = `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`; }
window.addEventListener('resize', fit); fit(); tick(); setInterval(tick, 30000);
function boot() {
  S = fresh(); S.screen = 'splash'; render(true);
  setTimeout(() => {
    const ses = LS.get('bloop.session', null);
    if (ses && Date.now() - ses.at < SESSION_DAYS * DAY && ACCOUNTS[ses.phone] && ACCOUNTS[ses.phone].me) { restoreAccount(ses.phone); S.screen = 'home'; }
    else { if (ses) endSession(); S.screen = 'intro'; S.introI = 0; }
    S.stack = []; render(true);
  }, 1700);
}
boot();
