const I = (p, s = 22, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ic = {
  home: s => I('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>', s || 20),
  work: s => I('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2"/>', s || 20),
  repeat: s => I('<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 01-3 3H3"/>', s || 18),
  cal: s => I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', s || 20),
  clock: s => I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', s || 20),
  tag: s => I('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>', s || 20),
  chev: s => I('<path d="M9 18l6-6-6-6"/>', s || 18),
  sun: s => I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', s || 16),
  moon: s => I('<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>', s || 16),
  phone: s => I('<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>', s || 18)
};
function carSVG(body, w = 76, spin = false) {
  return `<svg width="${w}" viewBox="0 0 120 52" aria-hidden="true"><ellipse cx="60" cy="46" rx="52" ry="3.5" fill="#000" opacity=".55"/><path d="M8 36c0-6 4-8.5 12-9.5l13-2.5c6-7 14-11 26-11h15c10 0 17 4 24 11l8 1.5c6 1 9 4 9 9.5v3c0 2-1.5 3-3.5 3H11.5C9.5 41 8 40 8 38z" fill="${body}"/><path d="M38 24c5-6 10-8 19-8v8z M61 16h11c8 0 13 3 18 8H61z" fill="#15171A"/><rect x="102" y="29" width="7" height="3" rx="1.5" fill="#fff" opacity=".75"/><g ${spin ? 'class="wheel"' : ''}><circle cx="31" cy="41" r="8.5" fill="#0E0E0E"/><circle cx="31" cy="41" r="5.6" fill="none" stroke="#3B3B3B" stroke-width="1.2"/><path d="M26 41h10M31 36v10" stroke="#3B3B3B"/></g><g ${spin ? 'class="wheel"' : ''}><circle cx="91" cy="41" r="8.5" fill="#0E0E0E"/><circle cx="91" cy="41" r="5.6" fill="none" stroke="#3B3B3B" stroke-width="1.2"/><path d="M86 41h10M91 36v10" stroke="#3B3B3B"/></g></svg>`;
}
const nested = (w, spin) => `<svg width="${w}" height="${(w * 52 / 120).toFixed(1)}" viewBox="0 0 120 52" overflow="visible">${carSVG('#F4F1EA', w, spin).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`;
const houseG = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><g fill="#1F1E1C"><rect x="6" y="24" width="52" height="38" rx="2"/><path d="M0 28L32 2L64 28Z"/></g><rect x="26" y="40" width="12" height="22" fill="#2C2B28"/><rect x="12" y="32" width="9" height="8" rx="1" fill="#33312D"/><rect x="43" y="32" width="9" height="8" rx="1" fill="#33312D"/></g>`;
const towerG = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect width="70" height="96" rx="2" fill="#1F1E1C"/><rect x="18" y="-12" width="34" height="12" rx="2" fill="#1F1E1C"/><g fill="#33312D">${Array.from({ length: 24 }, (_, i) => `<rect x="${8 + (i % 4) * 15}" y="${10 + Math.floor(i / 4) * 12}" width="9" height="7" rx="1"/>`).join('')}</g><rect x="26" y="80" width="18" height="16" fill="#2C2B28"/></g>`;
const topCar = `<rect x="-9" y="-5.5" width="18" height="11" rx="4" fill="var(--fg)"/><rect x="2.5" y="-4" width="4" height="8" rx="1" fill="#000"/>`;
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];

const sbar = `<div class="psb"><span>22:18</span><i></i><span class="pss"><svg width="18" height="12" viewBox="0 0 18 12"><rect y="8" width="3" height="4" rx="1" fill="currentColor"/><rect x="5" y="5.5" width="3" height="6.5" rx="1" fill="currentColor"/><rect x="10" y="3" width="3" height="9" rx="1" fill="currentColor"/><rect x="15" width="3" height="12" rx="1" fill="currentColor"/></svg><svg width="24" height="12" viewBox="0 0 26 12"><rect x=".5" y=".5" width="22" height="11" rx="3" fill="none" stroke="currentColor" opacity=".45"/><rect x="2.5" y="2.5" width="15" height="7" rx="1.5" fill="currentColor"/></svg></span></div>`;
const tabs = `<nav class="tabbar"><button aria-current="page">${I('<path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v3H3z"/>', 22)}My week</button><button>${I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', 22)}History</button><button>${I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>', 22)}Account</button></nav>`;
const phone = inner => `<div class="pw"><div class="ph"><div class="scr">${sbar}${inner}${tabs}</div></div></div>`;
const facts = `<div class="factrow"><span>${ic.tag(15)} One price, no surge</span><span>${ic.clock(14)} Same pickup daily</span></div>`;

/* 1 — the week fills up */
const i1 = (() => {
  const slots = DAYS.map((d, i) => { const x = 22 + i * 70; const b = (i * .5).toFixed(1);
    return `<g><rect x="${x}" y="56" width="60" height="148" rx="16" fill="#151513" stroke="#262522"/>
      <text x="${x + 30}" y="82" fill="var(--muted)" font-size="11" font-weight="700" letter-spacing="1.2" text-anchor="middle">${d}</text>
      <g opacity="0"><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.12;.9;1" dur="7s" begin="${b}s" repeatCount="indefinite"/>
        <animateTransform attributeName="transform" type="translate" values="0 -30;0 0;0 0" keyTimes="0;.12;1" dur="7s" begin="${b}s" repeatCount="indefinite" calcMode="spline" keySplines=".2 .8 .2 1;0 0 1 1"/>
        <g transform="translate(${x + 8} 104)">${nested(44)}</g>
        <text x="${x + 30}" y="160" fill="var(--fg)" font-size="13" font-weight="700" text-anchor="middle">8:15</text>
        <text x="${x + 30}" y="180" fill="var(--muted)" font-size="12" font-weight="600" text-anchor="middle">6:30</text></g></g>`; }).join('');
  return phone(`<div class="hero" style="height:300px"><svg viewBox="0 30 390 190">${slots}</svg></div>
    <div class="sh"><h2 class="title">One booking.<br>Five days of rides.</h2>
    <button class="cta">Plan my week</button>${facts}</div>`);
})();

/* 2 — a commute pass, not a ride */
const i2 = phone(`<div class="sh" style="top:76px;border-radius:0;box-shadow:none;background:transparent">
  <div class="lblx">Your commute pass</div>
  <div class="pass"><div class="shine"></div>
    <div class="pt"><span>BLOOP PASS</span><span>MONTHLY</span></div>
    <div class="pr"><div><small>Home</small><b>HSR Layout</b></div><span>${ic.repeat(20)}</span><div style="text-align:right"><small>Work</small><b>Embassy TechVillage</b></div></div>
    <div class="pd">${['M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => `<i class="${i < 5 ? 'on' : ''}" style="--i:${i}">${d}</i>`).join('')}</div>
    <div class="pt2"><span>${ic.sun(14)} 8:15 am</span><span>${ic.moon(14)} 6:30 pm</span><span>40 rides</span></div>
    <div class="bars">${Array.from({ length: 38 }, (_, i) => `<i style="width:${[2, 1, 3, 1, 2, 4, 1, 2][i % 8]}px"></i>`).join('')}</div>
  </div>
  <h2 class="title" style="margin-top:26px">Get a pass,<br>not a ride.</h2>
  <button class="cta">Make my pass</button>${facts}</div>`);

/* 3 — the month, booked in one go (Nov 2026 starts on a Sunday) */
const i3 = (() => {
  let cells = '', n = 0;
  for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) { const day = r * 7 + c - 5; if (day < 1 || day > 30) continue; const wk = c < 5; const x = 34 + c * 54, y = 104 + r * 30;
    cells += `<text x="${x}" y="${y}" fill="${wk ? 'var(--fg)' : 'var(--faint)'}" font-size="12" font-weight="600" text-anchor="middle">${day}</text>`;
    if (wk) { cells += `<circle cx="${x}" cy="${y + 9}" r="3" fill="var(--fg)" opacity="0"><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.06;.92;1" dur="8s" begin="${(n * .16).toFixed(2)}s" repeatCount="indefinite"/></circle>`; n++; } }
  return phone(`<div class="hero" style="height:330px"><svg viewBox="0 30 390 260">
    <text x="18" y="52" fill="var(--muted)" font-size="11" font-weight="700" letter-spacing="1.2">NOVEMBER</text>
    ${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, c) => `<text x="${34 + c * 54}" y="80" fill="var(--faint)" font-size="10" font-weight="700" text-anchor="middle">${d}</text>`).join('')}
    ${cells}</svg><div class="cnt"><b>${n * 2}</b><small>rides, booked once</small></div></div>
    <div class="sh"><h2 class="title">Your whole month,<br>booked in one go.</h2><button class="cta">Set up my month</button>${facts}</div>`);
})();

/* 4 — same loop, every day */
const i4 = phone(`<div class="hero" style="height:320px"><svg viewBox="0 30 390 250">
  <path id="loop" d="M95 210 C 95 120, 295 120, 295 160 C 295 250, 95 250, 95 210 Z" fill="none"/>
  <path d="M95 210 C 95 120, 295 120, 295 160 C 295 250, 95 250, 95 210 Z" fill="none" stroke="var(--s3)" stroke-width="2" stroke-dasharray="3 8" stroke-linecap="round"/>
  ${houseG(40, 160, .9)}${towerG(276, 96, .8)}
  <g><animateMotion dur="5s" repeatCount="indefinite" rotate="auto"><mpath href="#loop"/></animateMotion>${topCar}</g>
  <g font-size="12" font-weight="700" letter-spacing="1.4" text-anchor="middle" fill="var(--fg)">${DAYS.map((d, i) => `<text x="195" y="214" opacity="0">${d}<animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.02;.18;.2;1" dur="25s" begin="${i * 5}s" repeatCount="indefinite"/></text>`).join('')}</g>
  <text x="195" y="232" fill="var(--muted)" font-size="11" text-anchor="middle">8:15 am · 6:30 pm</text>
  </svg></div>
  <div class="sh"><h2 class="title">Same ride.<br>Every workday.</h2><button class="cta">Set it once</button>${facts}</div>`);

/* 5 — two pickups a day, on a 24-hour dial */
const i5 = (() => {
  const cx = 195, cy = 158, R = 92; const pt = (h, r = R) => { const a = (h / 24) * 2 * Math.PI - Math.PI / 2; return [(cx + Math.cos(a) * r).toFixed(1), (cy + Math.sin(a) * r).toFixed(1)]; };
  const arc = (h1, h2, r) => { const [x1, y1] = pt(h1, r), [x2, y2] = pt(h2, r); return `M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}`; };
  const ticks = Array.from({ length: 24 }, (_, h) => { const [a, b] = pt(h, R - 6), [c, d] = pt(h, R); return `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#3A3833" stroke-width="${h % 6 ? 1 : 2}"/>`; }).join('');
  const [sx, sy] = pt(8.25, R + 18), [mx, my] = pt(18.5, R + 18);
  return phone(`<div class="hero" style="height:330px"><svg viewBox="0 40 390 250">
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="#0E0E0D" stroke="#262522"/>${ticks}
    <path d="${arc(8.25, 9, R - 16)}" stroke="var(--fg)" stroke-width="8" fill="none" stroke-linecap="round"/>
    <path d="${arc(18.5, 19.25, R - 16)}" stroke="var(--fg)" stroke-width="8" fill="none" stroke-linecap="round" opacity=".55"/>
    <g transform="translate(${sx} ${sy})" color="var(--fg)"><g transform="translate(-8 -8)">${ic.sun(16)}</g></g>
    <g transform="translate(${mx} ${my})" color="var(--fg)"><g transform="translate(-8 -8)">${ic.moon(16)}</g></g>
    <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - R + 22}" stroke="var(--fg)" stroke-width="2" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="12s" repeatCount="indefinite"/></line>
    <circle cx="${cx}" cy="${cy}" r="4" fill="var(--fg)"/>
    <text x="${cx}" y="${cy + 30}" fill="var(--muted)" font-size="10.5" font-weight="700" letter-spacing="1.2" text-anchor="middle">MON–FRI</text>
    </svg></div>
    <div class="sh"><div class="two"><span>${ic.sun(15)}<b>8:15 am</b><small>Home → Work</small></span><span>${ic.moon(15)}<b>6:30 pm</b><small>Work → Home</small></span></div>
    <h2 class="title" style="margin-top:16px">Two pickups a day.<br>Set once.</h2><button class="cta">Set my times</button></div>`);
})();

/* 6 — the setup is the home page */
const i6 = phone(`<div class="sh" style="top:76px;border-radius:0;box-shadow:none">
  <div class="wordm">bloop</div>
  <h2 class="title" style="margin-top:22px">Set up your week</h2>
  <div class="form">
    ${[[ic.home(18), 'Home', 'HSR Layout'], [ic.work(18), 'Work', 'Embassy TechVillage'], [ic.cal(18), 'Days', 'Mon–Fri'], [ic.clock(18), 'Times', 'In by 9:00 · out 6:30']].map(([i, k, v], n) => `<div class="fr" style="--i:${n}"><span class="si">${i}</span><span><small>${k}</small><b>${v}</b></span><span class="fc">${ic.chev(16)}</span></div>`).join('')}
  </div>
  <button class="cta" style="margin-top:18px">Book my week</button>
  <p class="once">${ic.repeat(14)} You do this once. It repeats every week.</p></div>`);

/* 7 — zero bookings */
const i7 = (() => {
  const chips = Array.from({ length: 10 }, (_, i) => `<g transform="translate(${30 + (i % 5) * 68} ${i < 5 ? 70 : 128})"><rect width="58" height="46" rx="12" fill="#1F1E1C"/><g transform="translate(19 11)" color="var(--muted)">${ic.phone(20)}</g>
    <line x1="8" y1="38" x2="50" y2="8" stroke="var(--bad)" stroke-width="2.5" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" values="1;1;0;0;1" keyTimes="0;${(.05 + i * .06).toFixed(2)};${(.09 + i * .06).toFixed(2)};.92;1" dur="7s" repeatCount="indefinite"/></line></g>`).join('');
  return phone(`<div class="hero" style="height:330px"><svg viewBox="0 30 390 210">
    <text x="30" y="56" fill="var(--muted)" font-size="11" font-weight="700" letter-spacing="1.2">BOOKINGS NEXT WEEK</text>${chips}</svg>
    <div class="zero"><b><span class="n10">10</span><span class="n0">0</span></b><small>times you open the app to book</small></div></div>
    <div class="sh"><h2 class="title">Stop booking<br>every morning.</h2><button class="cta">Book the whole week</button>${facts}</div>`);
})();

const IDEAS = [
  ['The week fills up', 'Five day slots, each one gets its car. You see a week of rides, not one ride.', i1],
  ['Commute pass', 'A season pass, like a metro card: route, days and times on one card. Feels like a membership.', i2],
  ['Month calendar', 'Every workday fills with a dot and the month adds up to 42 rides. What you buy is a month, not a trip.', i3],
  ['Same loop, every day', 'One car circles home and office while the day changes. Repetition is the point.', i4],
  ['Two-pickup dial', 'A 24-hour dial with your morning and evening slots marked. About time, not destinations.', i5],
  ['Setup is home', 'No hero. The home page is the one-time form, filled with your details. Honest and fast.', i6],
  ['Zero bookings', '10 bookings a week get crossed out, the counter lands on 0. Sells the relief.', i7]
];
document.getElementById('grid').innerHTML = IDEAS.map(([t, d, h], i) => `<figure class="idea"><figcaption><span class="no">${String(i + 1).padStart(2, '0')}</span><b>${t}</b><p>${d}</p></figcaption>${h}</figure>`).join('');
if (matchMedia('(prefers-reduced-motion: reduce)').matches) document.querySelectorAll('svg').forEach(s => s.pauseAnimations && s.pauseAnimations());
