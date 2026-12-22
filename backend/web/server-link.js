/* ================= server link =================
   Only in the build served by the Bloop API (bloop-backend/public/index.html). It turns every action that
   used to change local state into a real API call, then redraws from what the server returns.
   Screens and styles are untouched: this layer only swaps where the data comes from. */
const SRV = { on: false, token: null, rideIds: {}, catalog: null, quote: null, poll: null, sosDone: false, shareUrl: null, bookKey: null, pending: null };
const SRV_TOKEN = 'bloop.token';
let SRV_CASH_REFUNDS = 2; // replaced by the server's rule at boot (GET /config)
const rs = p => Math.round(p) / 100;
const d2ms = d => Date.parse(d + 'T00:00:00+05:30');
const ms2d = ms => ist(ms).toISOString().slice(0, 10);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);

async function srv(method, path, body, headers = {}) {
  if (!net()) throw Object.assign(new Error('offline'), { code: 'OFFLINE' });
  const h = { ...headers };
  if (SRV.token) h.authorization = 'Bearer ' + SRV.token;
  if (body !== undefined) h['content-type'] = 'application/json';
  let res;
  try { res = await fetch('/api/v1' + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch (e) { throw Object.assign(new Error('network'), { code: 'NETWORK' }); }
  const text = await res.text(); let j = null; try { j = JSON.parse(text); } catch (e) { /* text body, e.g. a receipt */ }
  if (!res.ok) {
    const err = Object.assign(new Error((j && j.error && j.error.message) || 'Something went wrong. Try again.'), { status: res.status, code: j && j.error && j.error.code, details: j && j.error && j.error.details });
    if ((res.status === 401 || err.code === 'ACCOUNT_SUSPENDED') && SRV.token && !path.startsWith('/auth/')) srvSignedOut(err.code === 'ACCOUNT_SUSPENDED' ? err.message : 'Please sign in again.');
    throw err;
  }
  return j ? j.data : text;
}
const isNet = e => e && (e.code === 'OFFLINE' || e.code === 'NETWORK');
/* Show a failure the way the app already does: offline line for network trouble, a note for everything else. */
function srvFail(e, title = 'That didn\'t go through') {
  if (isNet(e)) { S.netErr = true; render(); return; }
  if (e && e.status === 401) return;
  render(); notify(title, e && e.message ? e.message : 'Try again.', false);
}
async function busy(fn, title) {
  S.busy = true; S.netErr = false; render();
  try { return await fn(); } catch (e) { srvFail(e, title); return undefined; } finally { S.busy = false; }
}
function srvSignedOut(msg) {
  SRV.token = null; LS.del(SRV_TOKEN); closeSheet();
  S = fresh(); S.screen = 'welcome'; S.form = {}; render(true);
  if (msg) notify('Signed out', msg, false);
}

/* ---------- server → app state ---------- */
const placeIn = p => p && ({ id: p.catalogPlaceId || p.id || p.name, name: p.name, addr: p.address, lat: +p.lat, lng: +p.lng });
const CAL_ST = { scheduled: 'ride', assigned: 'ride', on_the_way: 'ride', arrived: 'ride', in_progress: 'ride', skipped: 'skip', completed: 'done', failed: 'fail', no_show: 'noshow', holiday: 'off', cancelled: 'off' };
const STAGE = { scheduled: 'planned', assigned: 'assigned', on_the_way: 'onway', arrived: 'arrived', in_progress: 'onboard' };
const LIVE = ['scheduled', 'assigned', 'on_the_way', 'arrived', 'in_progress'];
function usual(map) { const v = Object.values(map); if (!v.length) return null; const c = {}; v.forEach(t => c[t] = (c[t] || 0) + 1); return +Object.keys(c).sort((a, b) => c[b] - c[a] || a - b)[0]; }
function subIn(c, rides) {
  const amT = {}, pmT = {};
  c.slots.forEach(x => ((x.direction === 'am' ? amT : pmT)[x.weekday] = x.timeMin));
  const am = Object.keys(amT).map(Number).sort((a, b) => a - b), pm = Object.keys(pmT).map(Number).sort((a, b) => a - b);
  const arrive = usual(amT) ?? 570, leave = usual(pmT) ?? 1110;
  const perDay = {}, perPm = {};
  am.forEach(d => { if (amT[d] !== arrive) perDay[d] = amT[d]; }); pm.forEach(d => { if (pmT[d] !== leave) perPm[d] = pmT[d]; });
  const days = [...new Set([...am, ...pm])].sort((a, b) => a - b);
  const sub = { id: c.code, _id: c.id, from: placeIn(c.from), to: placeIn(c.to), km: +c.km, mode: c.mode, type: c.pattern, days, am, pm, minDays: c.minDays || 3,
    legs: !pm.length ? 'am' : !am.length ? 'pm' : 'both', arrive, leave, perDay, perPm, plan: c.planLength, start: d2ms(c.startDate), end: d2ms(c.endDate),
    perRide: rs(c.perRidePaise), rides: c.ridesTotal, used: Math.max(0, c.ridesTotal - c.ridesLeft), total: rs(c.totalPaise), paid: rs(c.totalPaise), autopay: c.autoRenew };
  // Skeleton from the plan's days (keeps hybrid "repeat" weeks), then every date the server has rides for is taken from the server.
  sub.cal = buildCal(sub);
  const byDate = {}; rides.forEach(r => { (byDate[r.date] = byDate[r.date] || []).push(r); });
  const last = rides.length ? d2ms(rides.map(r => r.date).sort().pop()) : sub.start - DAY;
  Object.keys(sub.cal).forEach(k => { if (+k <= last) { sub.cal[k].am = 'off'; sub.cal[k].pm = 'off'; sub.cal[k].repeat = false; } });
  SRV.rideIds = {};
  Object.entries(byDate).forEach(([d, list]) => {
    const ms = d2ms(d); const c0 = sub.cal[ms] = sub.cal[ms] || { am: 'off', pm: 'off', repeat: false };
    list.forEach(r => {
      let st = CAL_ST[r.status] || 'off'; if (st === 'ride' && r.origin === 'extra') st = 'extra';
      c0[r.direction] = st; SRV.rideIds[`${ms}|${r.direction}`] = r.id;
      if (r.direction === 'pm') { c0.pmShift = r.shiftMin > 0 ? r.shiftMin : 0; c0.pmEarly = r.shiftMin < 0 ? -r.shiftMin : 0; }
    });
  });
  return sub;
}
function tripIn(rides) {
  const live = rides.filter(r => LIVE.includes(r.status)).sort((a, b) => Date.parse(a.pickupAt) - Date.parse(b.pickupAt));
  const r = live[0]; if (!r) return null;
  if (r.driver) Object.assign(r.mode === 'auto' ? ADRIVER : DRIVER, { name: r.driver.name, car: r.driver.vehicle, plate: r.driver.plate, rating: r.driver.rating != null ? Number(r.driver.rating).toFixed(2) : '–' });
  return { date: d2ms(r.date), leg: r.direction, stage: STAGE[r.status], pin: r.startPin || '····', endPin: r.endPin || '····', _id: r.id };
}
const pastIn = r => ({ _id: r.id, d: fDate(d2ms(r.date)), leg: legName(r.direction), pk: fTime(Date.parse(r.pickupAt)),
  note: r.status === 'completed' ? 'Done' : r.status === 'no_show' ? 'No-show' : 'Refunded', sub: r.status === 'no_show' ? 'Ride used' : r.status === 'failed' ? 'Couldn\'t send a car' : `${inr(rs(r.pricePaise))} · ${r.mode === 'auto' ? 'Auto' : 'Cab'}` });
const payIn = p => ({ _id: p.id, id: p.receiptNo, at: Date.parse(p.paidAt || p.createdAt), amount: rs(p.amountPaise), wallet: rs(p.walletPaise), desc: p.description, plan: p.planCode || '', method: p.method === 'card' ? 'card' : 'upi' });
const TK_ST = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' };
const tkIn = t => ({ _id: t.id, id: t.ticketNo, type: t.type, desc: t.description, ride: '', status: TK_ST[t.status] || t.status, at: Date.parse(t.createdAt) });
const msgIn = m => ({ id: m.id, t: m.body, me: m.sender === 'rider' });
const permIn = v => v === 'unknown' ? undefined : v;
const permOut = v => ['granted', 'denied', 'skipped'].includes(v) ? v : 'unknown';

async function loadCatalog() {
  if (SRV.catalog) return;
  const rows = await srv('GET', '/places/catalog');
  SRV.catalog = rows;
  PLACES.splice(0, PLACES.length, ...rows.filter(p => p.id !== 'home' && p.id !== 'work').map(p => ({ id: p.id, name: p.name, addr: p.address, lat: +p.lat, lng: +p.lng, kind: p.kind })));
}
/* Pull everything the screens read. */
async function pull() {
  const me = await srv('GET', '/me');
  S.me = { name: me.name || '', phone: me.phone, email: me.email || '' };
  S.contact = me.emergencyContact ? { name: me.emergencyContact.name, phone: me.emergencyContact.phone, rel: me.emergencyContact.relation || '' } : null;
  const pr = me.preferences || {};
  S.notifs = { remind: pr.notifyReminder !== false, weekly: pr.notifyWeekly !== false, offers: !!pr.notifyOffers };
  S.perms = { notif: permIn(pr.pushPermission), loc: permIn(pr.locationPermission) };
  const home = me.places.find(p => p.kind === 'home'), work = me.places.find(p => p.kind === 'work');
  if (home) { const h = placeIn(home); Object.assign(SAVED[0], { name: h.name, addr: h.addr, lat: h.lat, lng: h.lng }); }
  if (work) { const w = placeIn(work); Object.assign(SAVED[1], { name: w.name, addr: w.addr, lat: w.lat, lng: w.lng }); }
  const [cur, wal, pays, hist, tix, chat] = await Promise.all([srv('GET', '/subscriptions/current'), srv('GET', '/wallet?limit=50'), srv('GET', '/payments?limit=50'),
    srv('GET', '/rides/history?limit=50'), srv('GET', '/support/tickets'), srv('GET', '/messages?channel=support&limit=100')]);
  SRV.pending = cur && cur.status === 'pending_payment' ? cur.pendingPayment : null;
  if (cur && cur.status === 'active') {
    const rides = await srv('GET', `/rides?from=${cur.startDate}&to=${T_addDays(cur.endDate, 21)}&limit=500`);
    S.sub = subIn(cur, rides); S.trip = tripIn(rides);
  } else { S.sub = null; S.trip = null; }
  S.wallet = rs(wal.balancePaise); S.cashUsed = Math.max(0, SRV_CASH_REFUNDS - wal.cashRefundsLeftThisMonth);
  S.walletLog = wal.transactions.slice().reverse().map(t => ({ t: t.description, a: rs(t.amountPaise) }));
  S.payments = pays.slice().reverse().map(payIn);
  S.past = hist.map(pastIn);
  S.tickets = tix.slice().reverse().map(tkIn);
  S.chat = chat.map(msgIn);
  return me;
}
const T_addDays = (d, n) => ms2d(d2ms(d) + n * DAY);
async function pullQuiet() { try { await pull(); render(); } catch (e) { if (!isNet(e)) console.warn(e.message); } }

/* ---------- checkout ---------- */
let rzpLoad = null;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  return rzpLoad = rzpLoad || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = () => { rzpLoad = null; no(Object.assign(new Error('Couldn\'t open the payment window. Check your connection.'), { code: 'NETWORK' })); }; document.head.appendChild(s); });
}
/* Completes a payment the server created. Dev provider: the "Payment fails" review toggle decides the outcome. */
async function checkout(payment, co) {
  if (!co) return { status: 'paid' };
  if (co.provider === 'dev') return srv('POST', `/payments/${payment.id}/confirm`, { outcome: demo.payFail ? 'failed' : 'success' });
  if (co.provider === 'razorpay') {
    await loadRazorpay();
    const resp = await new Promise((ok, no) => {
      const r = new window.Razorpay({ key: co.keyId, order_id: co.orderId, amount: co.amountPaise, currency: co.currency, name: 'Bloop Commute', prefill: { contact: '+91' + S.me.phone, email: S.me.email || undefined },
        handler: ok, modal: { ondismiss: () => no(Object.assign(new Error('Payment cancelled. Nothing was charged.'), { code: 'CANCELLED' })) } });
      r.on('payment.failed', () => ok(null)); r.open();
    });
    if (!resp) return { status: 'failed' };
    return srv('POST', `/payments/${payment.id}/confirm`, { providerPaymentId: resp.razorpay_payment_id, signature: resp.razorpay_signature });
  }
  throw new Error('This payment method isn\'t available.');
}

/* ---------- places + quote ---------- */
const placeBody = p => (SRV.catalog && SRV.catalog.some(c => c.id === p.id)) ? { catalogPlaceId: p.id } : { name: p.name, address: p.addr || p.name, lat: p.lat, lng: p.lng };
async function pushPlaces() {
  await srv('PUT', '/me/places/home', placeBody(S.from));
  await srv('PUT', '/me/places/work', placeBody(S.to));
}
function slotsOut() {
  const out = [];
  S.am.forEach(d => out.push({ weekday: d, direction: 'am', timeMin: arriveFor(d) }));
  S.pm.forEach(d => out.push({ weekday: d, direction: 'pm', timeMin: leaveFor(d) }));
  return out;
}
const schedOut = () => ({ pattern: S.type, minDays: S.type === 'hybrid' ? S.minDays : undefined, slots: slotsOut() });
async function fetchQuote() {
  const key = qKey(); S.quoteState = 'loading'; render();
  try {
    await pushPlaces();
    const q = await srv('POST', '/quotes', schedOut());
    if (qKey() !== key) return;
    SRV.quote = { key, data: q }; S.quoteKey = key; S.quoteState = 'ready';
    if (!q.modes[S.mode]) S.mode = Object.keys(q.modes)[0];
  } catch (e) {
    if (qKey() !== key) return;
    S.quoteState = 'error'; if (!isNet(e)) notify('Couldn\'t price this commute', e.message, false);
  }
  render();
}
const _quote = quote, _planTotal = planTotal;
quote = function (mode = S.mode) {
  const q = _quote(mode);
  const sq = SRV.on && SRV.quote && SRV.quote.key === qKey() && SRV.quote.data.modes[mode];
  if (sq) { q.km = SRV.quote.data.km; q.perRide = rs(sq.perRidePaise); q.perWeek = sq.perWeek; }
  return q;
};
planTotal = function (plan, q = quote()) {
  const t = _planTotal(plan, q);
  const m = SRV.on && SRV.quote && SRV.quote.key === qKey() && SRV.quote.data.modes[S.mode];
  const sp = m && m.plans.find(p => p.planLength === (S.type === 'hybrid' ? 'week' : plan));
  if (sp) { t.rides = sp.rides; t.gross = rs(sp.grossPaise); t.total = rs(sp.totalPaise); t.per = Math.round(t.total / Math.max(1, t.rides)); }
  return t;
};
const _onEnter = onEnter;
onEnter = function () {
  if (!SRV.on) return _onEnter();
  if (S.screen === 'plan' && qKey() !== S.quoteKey && S.quoteState !== 'loading') { if (!net()) S.quoteState = 'error'; else fetchQuote(); }
  if (S.screen === 'plan' && !S.start) S.start = startOptions()[0];
  if (S.plan === 'quarter') S.plan = 'month';
  if (S.screen === 'plan' && S.start && !usualDays().includes(wdOf(S.start))) S.start = startOptions()[0];
  if (S.screen === 'review') S.payError = false;
};

/* ---------- auth ---------- */
async function srvSendOtp() {
  const a = S.auth; const phone = S.form.phone;
  S.busy = true; S.netErr = false; render();
  try {
    const r = await srv('POST', '/auth/otp', { phone, purpose: a.mode === 'change' ? 'change_phone' : 'login' });
    Object.assign(a, { phone, challengeId: r.challengeId, sentAt: Date.now(), err: null, tries: 0, lockUntil: 0 }); S.form.otp = '';
    S.busy = false;
    if (S.screen !== 'otp') goto('otp'); else render();
    if (r.devCode) setTimeout(() => { notify('Development code', `${r.devCode} is your Bloop code. Shown here only because SMS is in console mode on this server.`, false); }, 400);
  } catch (e) {
    S.busy = false;
    if (e.code === 'PHONE_LOCKED') { Object.assign(a, { phone, lockUntil: Date.parse(e.details && e.details.lockedUntil) || Date.now() + LOCK_MIN * MIN, sentAt: Date.now() }); if (S.screen !== 'otp') goto('otp'); else render(); return; }
    if (e.code === 'RATE_LIMITED') { render(); return notify('Wait a moment', `You can ask for another code in ${e.details && e.details.retryAfterSec || 30} seconds.`, false); }
    srvFail(e, 'Couldn\'t send the code');
  }
}
async function srvVerify() {
  const a = S.auth; const code = S.form.otp;
  S.busy = true; S.netErr = false; render();
  try {
    const r = await srv('POST', '/auth/verify', { challengeId: a.challengeId, code });
    S.busy = false; document.getElementById('noteWrap').innerHTML = '';
    if (a.mode === 'change') {
      S.me.phone = r.phone; S.stack = ['home', 'account']; S.screen = 'profile'; S.form = { name: S.me.name, email: S.me.email || '' }; render(true);
      return notify('Number changed', `You'll sign in with ${fmtPhone(r.phone)} from now on.`, false);
    }
    SRV.token = r.token; LS.set(SRV_TOKEN, r.token);
    await pull();
    if (r.needsProfile) { S.form = { name: S.me.name || '', email: S.me.email || '', agree: false }; S.stack = []; S.screen = 'setup'; return render(true); }
    S.stack = []; S.screen = 'home'; render(true);
    return notify(`Welcome back, ${S.me.name}`, S.sub ? 'Your plan and rides are as you left them.' : 'Pick up where you left off.', false);
  } catch (e) {
    S.busy = false; S.form.otp = '';
    if (e.code === 'OTP_INVALID') { a.err = 'wrong'; a.tries = OTP_TRIES - ((e.details && e.details.triesLeft) ?? 0); render(); setTimeout(() => { const i = document.getElementById('otpIn'); i && i.focus(); }, 50); return; }
    if (e.code === 'PHONE_LOCKED') { a.lockUntil = Date.parse(e.details && e.details.lockedUntil) || Date.now() + LOCK_MIN * MIN; render(); return; }
    if (e.code === 'OTP_EXPIRED') { a.err = null; a.sentAt = Date.now() - OTP_TTL_MIN * MIN - 1000; render(); return; }
    if (e.code === 'PHONE_IN_USE') { S.stack = ['home', 'account', 'profile']; S.screen = 'profile'; render(true); return notify('Number already in use', `${fmtPhone(a.phone)} has its own Bloop account. Use a different number.`, false); }
    srvFail(e, 'Couldn\'t check the code');
  }
}
verifyOtp = function () { if (SRV.on) return srvVerify(); };

/* ---------- plan purchase ---------- */
const _book = book;
book = async function () {
  if (!SRV.on) return _book();
  S.submitting = true; S.payError = false; render();
  try {
    if (!SRV.bookKey) SRV.bookKey = 'buy-' + uid();
    await pushPlaces();
    const body = { ...schedOut(), mode: S.mode, planLength: S.type === 'hybrid' ? 'week' : S.plan, startDate: ms2d(S.start), autoRenew: S.autopay, paymentMethod: S.pay, useWallet: true, replaceCurrent: !!S.sub };
    const r = await srv('POST', '/subscriptions', body, { 'Idempotency-Key': SRV.bookKey });
    const paid = await checkout(r.payment, r.checkout);
    SRV.bookKey = null; // a new attempt after this gets a new order
    if (paid.status !== 'paid') { S.submitting = false; S.payError = true; render(); return; }
    await pull(); S.pickNext = null; S.wkOff = 0;
    S.submitting = false; S.stack = []; S.screen = 'done'; render(true);
  } catch (e) {
    S.submitting = false;
    if (e.code === 'CANCELLED') { SRV.bookKey = null; render(); return notify('Payment cancelled', e.message, false); }
    if (isNet(e)) { S.payError = true; render(); return; }
    if (e.code !== 'IDEMPOTENCY_IN_PROGRESS') SRV.bookKey = null;
    render(); notify(e.code === 'NO_CAPACITY' ? 'No car free for some rides' : 'Couldn\'t book this plan', e.message, false);
  }
};

/* ---------- day changes ---------- */
const rideOf = (date, leg) => SRV.rideIds[`${+date}|${leg}`];
async function dayChange(fn, title) {
  closeSheet();
  try { const out = await fn(); await pull(); render(); return out; }
  catch (e) { await pullQuiet(); srvFail(e, title); return undefined; }
}
const SRV_ACTS = {
  doSkip: v => { const [d, l] = v.split('|'); const id = rideOf(d, l); if (!id) return closeSheet();
    return dayChange(async () => { const r = await srv('POST', `/rides/${id}/skip`);
      notify('Ride skipped', r.refund === 'cash' ? `${inr(rs(r.amountPaise))} back to ${payName(S.pay)} in 3 to 5 working days.` : `${inr(rs(r.amountPaise))} added to your wallet.`, false); }, 'Couldn\'t skip this ride'); },
  undoSkip: v => { const [d, l] = v.split('|'); const id = rideOf(d, l);
    return dayChange(async () => { await srv('POST', `/rides/${id}/unskip`); setTimeout(() => openSheet('day', +d), 0); }, 'Couldn\'t bring this ride back'); },
  doExtra: v => { const [d, l] = v.split('|'); const date = +d;
    return dayChange(async () => {
      const r = await srv('POST', '/rides/extra', { date: ms2d(date), direction: l, paymentMethod: S.pay }, { 'Idempotency-Key': 'extra-' + uid() });
      const p = await checkout(r.payment, r.checkout);
      if (p.status !== 'paid') return notify('Payment didn\'t go through', 'The extra day wasn\'t added. Nothing was charged.', false);
      const w = rs(r.payment.walletPaise), c = rs(r.payment.amountPaise);
      notify('Extra day added', `${fDay(date)}, ${legName(l).toLowerCase()} ride. ${w ? `${inr(w)} from wallet` : ''}${c ? `${w ? ', ' : ''}${inr(c)} charged to ${payName(S.pay)}` : ''}.`, false);
    }, 'Couldn\'t add this day'); },
  doAmTime: () => closeSheet(), // not supported by the API yet: never change it only on screen
  doShift: v => shiftBy(v, 1), doEarly: v => shiftBy(v, -1),
  doCancelPlan: () => dayChange(async () => { const r = await srv('POST', '/subscriptions/current/cancel'); S.stack = []; S.screen = 'account';
    notify('Plan cancelled', `${inr(rs(r.creditedPaise))} added to your wallet for ${r.ridesCancelled} unused rides.`, false); }, 'Couldn\'t cancel the plan'),
  autopaySub: async () => { const want = !S.sub.autopay;
    try { await srv('PATCH', '/subscriptions/current', { autoRenew: want }); S.sub.autopay = want; render();
      notify(want ? 'Auto-renew on' : 'Auto-renew off', want ? 'We\'ll remind you 3 days before.' : `Your plan ends ${fDay(S.sub.end)}.`, false); } catch (e) { srvFail(e); } },
  savePick: () => { const s = S.sub; const nm = weekMonday(s.start) + 7 * DAY; const days = [...S.pickDraft].sort((a, b) => a - b);
    return dayChange(async () => { const r = await srv('PUT', `/subscriptions/current/weeks/${ms2d(nm)}`, { weekdays: days }); S.pickNext = days; S.wkOff = 1;
      notify('Next week set', `${daysLabel(days)}${r && r.amountPaise ? ` · ${inr(rs(r.amountPaise))} charged Sunday night` : ''}.`, false); }, 'Couldn\'t save next week'); },
  doWaitlist: async () => { const el = document.getElementById('wl'); const area = ((el && el.value) || S.q || '').trim();
    if (area.length < 2) return notify('Add your area', 'Type the area or tech park you want us in.', false);
    try { await srv('POST', '/waitlist', { area }); closeSheet(); notify('You\'re on the waitlist', 'We\'ll text you when we open near you.', false); } catch (e) { srvFail(e); } },
  call: async () => { if (!S.trip) return;
    try { await srv('POST', `/rides/${S.trip._id}/call`); openSheet('call', 'driver'); } catch (e) { srvFail(e, 'Couldn\'t start the call'); } },
  callSupport: async () => { try { await srv('POST', '/support/call'); openSheet('call', 'support'); } catch (e) { srvFail(e, 'Couldn\'t start the call'); } },
  sos: () => { S.sosSent = false; SRV.sosDone = false; return openSheet('sos'); },
  share: async () => { if (!S.trip) return; S.copied = '';
    try { const r = await srv('POST', `/rides/${S.trip._id}/share`); SRV.shareUrl = location.origin + '/t/' + r.token; openSheet('share'); } catch (e) { srvFail(e, 'Couldn\'t make a link'); } },
  /* account */
  sendOtp: () => { if (!submitCheck('phone')) return; S.ferr = {}; return srvSendOtp(); },
  resendOtp: () => { S.form.phone = S.auth.phone; return srvSendOtp(); },
  saveSetup: () => { if (!submitCheck('setup')) return;
    return busy(async () => { await srv('PATCH', '/me', { name: S.form.name.trim(), email: (S.form.email || '').trim() || null, acceptTerms: true }); await pull(); S.busy = false; goto('perms', false); S.stack = []; }, 'Couldn\'t save your details'); },
  permsDone: async () => { S.perms = { notif: 'skipped', loc: 'skipped', ...(S.perms || {}) };
    srv('PUT', '/me/preferences', { pushPermission: permOut(S.perms.notif), locationPermission: permOut(S.perms.loc) }).catch(() => { });
    S.stack = []; S.screen = 'home'; render(true); notify(`You're in, ${S.me.name}`, 'Set up your commute once and you won\'t book again.', false); },
  saveProfile: () => { if (!submitCheck('profile')) return;
    return busy(async () => { const u = await srv('PATCH', '/me', { name: S.form.name.trim(), email: (S.form.email || '').trim() || null }); S.me.name = u.name || S.form.name.trim(); S.me.email = u.email || ''; S.saved = true; S.busy = false; render(); }, 'Couldn\'t save'); },
  saveContact: () => { if (!submitCheck('emergency')) return;
    return busy(async () => { const had = !!S.contact; const rel = ['Parent', 'Partner', 'Sibling', 'Friend', 'Other'].includes(S.form.rel) ? S.form.rel : undefined;
      const c = await srv('PUT', '/me/emergency-contact', { name: S.form.cname.trim(), phone: S.form.cphone, relation: rel });
      S.contact = { name: c.name, phone: c.phone, rel: c.relation || '' }; S.busy = false; back();
      notify(had ? 'Contact updated' : 'Emergency contact added', `${S.contact.name} gets your live trip only if you press SOS.`, false); }, 'Couldn\'t save the contact'); },
  removeContact: () => busy(async () => { await srv('DELETE', '/me/emergency-contact'); S.contact = null; S.busy = false; back(); notify('Contact removed', 'SOS will alert our safety team only.', false); }),
  notif: async v => { const prev = S.notifs[v]; S.notifs[v] = !prev; render();
    try { await srv('PUT', '/me/preferences', { notifyReminder: S.notifs.remind, notifyWeekly: S.notifs.weekly, notifyOffers: S.notifs.offers }); }
    catch (e) { S.notifs[v] = prev; srvFail(e, 'Couldn\'t save'); } },
  download: v => srvDownload(v),
  sendIssue: () => { if (!submitCheck('issue')) return;
    return busy(async () => { const past = S.past[+S.form.iride]; const rideId = S.form.iride !== '' && past ? past._id : undefined;
      const t = await srv('POST', '/support/tickets', { type: S.form.itype, description: S.form.idesc.trim(), rideId });
      await pull(); S.busy = false; S.stack = S.stack.filter(x => x !== 'issue'); S.screen = 'help'; render(true); notify('Report sent', `${t.ticketNo}. We'll reply in chat and by SMS.`, false); }, 'Couldn\'t send the report'); },
  openChat: async v => { closeSheet(); S.chatWith = v; S.form = { msg: '' }; await loadChat(); goto('chat'); scrollChat(); },
  sendMsg: v => { const text = (v || S.form.msg || '').trim(); if (text) return srvSend({ id: 'c-' + uid(), t: text, me: true }); },
  retryMsg: v => { const log = chatLog(); const m = log.find(x => String(x.id) === String(v)); if (m) return srvSend(m, true); },
  doLogout: async () => { closeSheet(); try { await srv('POST', '/auth/logout'); } catch (e) { /* token dropped locally either way */ } srvSignedOut(); },
  doDelete: () => busy(async () => { await srv('DELETE', '/me', { confirm: 'DELETE' }); S.busy = false; srvSignedOut(); notify('Account deleted', 'Your profile and saved details are gone. Payment records are kept as the law requires.', false); }, 'Couldn\'t delete the account'),
  retryQuote: () => { S.quoteKey = ''; onEnter(); render(); }
};
function shiftBy(v, sign) {
  const [d, m] = v.split('|'); const id = rideOf(d, 'pm'); if (!id) return closeSheet();
  return dayChange(async () => { const r = await srv('POST', `/rides/${id}/shift`, { minutes: sign * +m });
    notify(+m ? 'Evening pickup moved' : 'Usual time is back', `${fDay(+d)}: pickup ${fTime(Date.parse(r.pickupAt))}. Same price.`, false); }, sign > 0 ? 'No car free later' : 'No car free earlier');
}

/* ---------- chat ---------- */
const chatLog = () => S.chatWith === 'support' ? S.chat : S.dchat;
async function loadChat() {
  try {
    if (S.chatWith === 'support') S.chat = (await srv('GET', '/messages?channel=support&limit=100')).map(msgIn);
    else if (S.trip) S.dchat = (await srv('GET', `/messages?channel=driver&rideId=${S.trip._id}&limit=100`)).map(msgIn);
  } catch (e) { if (!isNet(e)) console.warn(e.message); }
}
async function srvSend(m, retry) {
  const log = chatLog(); if (!retry) log.push(m); m.failed = false; S.form.msg = ''; render(); scrollChat();
  try {
    const body = { channel: S.chatWith === 'support' ? 'support' : 'driver', body: m.t, clientMsgId: String(m.id) };
    if (body.channel === 'driver') body.rideId = S.trip && S.trip._id;
    const saved = await srv('POST', '/messages', body); m.id = saved.id; m._sent = true;
  } catch (e) { m.failed = true; if (!isNet(e)) notify('Message not sent', e.message, false); }
  render(); scrollChat();
}

/* ---------- files ---------- */
async function saveFile(name, body, type) {
  try { const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; if (dl) { await dl.save({ filename: name, data: body }); return true; } } catch (e) { /* fall through to a normal browser download */ }
  const url = URL.createObjectURL(new Blob([body], { type })); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); return true;
}
async function srvDownload(kind) {
  try {
    if (kind === 'receipt') { const p = S.payments[S.sel]; const text = await srv('GET', `/payments/${p._id}/receipt`); await saveFile(`bloop-receipt-${p.id}.txt`, text, 'text/plain'); S.dlMsg = `Saved bloop-receipt-${p.id}.txt.`; }
    else { const data = await srv('GET', '/me/export'); await saveFile('bloop-my-data.json', JSON.stringify(data, null, 2), 'application/json'); S.dlMsg = 'Saved bloop-my-data.json.'; }
  } catch (e) { S.dlMsg = isNet(e) ? 'No internet. Try again when you\'re back online.' : e.message; }
  render();
}

/* ---------- sheets: real share link, real calls, SOS ---------- */
const _moreSheet = moreSheet;
moreSheet = function (kind, v) {
  /* The API can't move a single morning pickup yet, so don't offer times it won't honour. */
  if (SRV.on && kind === 'amtime') return `<h3>Morning pickup, ${fDay(+v)}</h3><p>Changing the morning time for just one day isn't available yet. Your usual pickup stays. You can still skip this ride.</p>
      <div class="btns"><button class="textbtn" data-act="closeSheet">Close</button></div>`;
  let h = _moreSheet(kind, v);
  if (!SRV.on || !h) return h;
  if (kind === 'share' && SRV.shareUrl) h = h.replace(/https:\/\/bloop\.app\/t\/[a-z0-9-]+/gi, SRV.shareUrl);
  if (kind === 'call') h = h.replace('Prototype: the call itself is simulated here.', 'We\'re ringing your phone now. Pick up to be connected.');
  if (kind === 'sos' && S.sosSent && !SRV.sosDone) {
    SRV.sosDone = true;
    const send = pos => srv('POST', '/sos', { rideId: S.trip ? S.trip._id : undefined, lat: pos && pos.coords.latitude, lng: pos && pos.coords.longitude })
      .catch(e => notify('SOS didn\'t reach us', isNet(e) ? 'No internet. Call 112 now.' : e.message + ' Call 112 now.', false));
    try { navigator.geolocation.getCurrentPosition(send, () => send(null), { timeout: 4000, maximumAge: 30000 }); } catch (e) { send(null); }
  }
  return h;
};

/* ---------- wiring ---------- */
const _act = act;
act = function (a, v) {
  if (SRV.on && SRV_ACTS[a]) return SRV_ACTS[a](v);
  return _act(a, v);
};
const _saveAccount = saveAccount;
saveAccount = function () { if (!SRV.on) _saveAccount(); }; // the server is the record; nothing rider-specific is kept in the browser beyond the session token
const _boot = boot;
boot = function () {
  if (!SRV.on) return _boot();
  S = fresh(); S.screen = 'splash'; render(true);
  const t0 = Date.now();
  (async () => {
    SRV.token = LS.get(SRV_TOKEN, null);
    try { await loadCatalog(); const cfg = await srv('GET', '/config'); SRV_CASH_REFUNDS = cfg.rules.cashRefundsPerMonth; } catch (e) { /* search falls back to the built-in list until the next load */ }
    let me = null;
    if (SRV.token) { try { me = await pull(); } catch (e) { if (e.status === 401) { SRV.token = null; LS.del(SRV_TOKEN); } } }
    await new Promise(r => setTimeout(r, Math.max(0, 1200 - (Date.now() - t0))));
    S.stack = [];
    if (me && me.needsProfile) { S.form = { name: me.name || '', email: me.email || '', agree: false }; S.screen = 'setup'; }
    else S.screen = me ? 'home' : SRV.token ? 'welcome' : 'intro';
    render(true);
  })();
};
/* Live updates: the ops desk moves rides along (driver assigned, on the way…). Poll while the app is open. */
function startPolling() {
  clearInterval(SRV.poll);
  SRV.poll = setInterval(async () => {
    if (!SRV.token || document.hidden || !net() || S.busy || S.submitting || !document.getElementById('modal').hidden) return;
    if (S.screen === 'chat') { const before = chatLog().length; await loadChat(); if (chatLog().length !== before && S.screen === 'chat') { render(); scrollChat(); } return; }
    if (['home', 'trip', 'week', 'rides', 'account'].includes(S.screen)) {
      const prev = S.trip && S.trip.stage + S.trip._id; await pullQuiet();
      const nowT = S.trip && S.trip.stage + S.trip._id;
      if (prev && nowT !== prev && S.trip) notify({ assigned: 'Driver assigned', onway: 'Driver on the way', arrived: 'Your ride is here', onboard: 'Ride started' }[S.trip.stage] || 'Ride updated', `${legName(S.trip.leg)} ride, ${fDay(S.trip.date)}.`);
    }
  }, 15000);
}
/* Review panel: the simulations that the ops desk now drives are switched off; "Next step" refreshes from the server. */
function wireReviewPanel() {
  ['noCab', 'noCar', 'noShow'].forEach(k => { const el = document.getElementById('d-' + k); if (el) { el.checked = false; el.disabled = true; el.title = 'On a live server this comes from the ops desk.'; } });
  const nx = document.getElementById('d-next'); if (nx) { const c = nx.cloneNode(true); nx.replaceWith(c); c.addEventListener('click', () => { pullQuiet(); }); }
  const dm = document.getElementById('d-demo'); if (dm) dm.disabled = true;
  const rs0 = document.getElementById('d-reset'); if (rs0) { const c = rs0.cloneNode(true); rs0.replaceWith(c); c.addEventListener('click', () => { SRV_ACTS.doLogout(); }); }
}
/* Server mode is on only when this page is served by a Bloop API that answers its health check. */
async function detectServer() {
  if (!/^https?:$/.test(location.protocol)) return false;
  try { const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500); const r = await fetch('/api/v1/health', { signal: ctl.signal, cache: 'no-store' }); clearTimeout(t); const j = await r.json(); return !!(j && j.data && j.data.status === 'ok'); }
  catch (e) { return false; }
}
