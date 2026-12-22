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
