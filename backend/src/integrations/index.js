'use strict';
/* External services. Each adapter reads credentials from env, never from the client.
   A provider that is not configured throws INTEGRATION_NOT_CONFIGURED; nothing pretends to succeed.
   The 'console' SMS and 'dev' payment providers exist for local development only and are refused in production. */
const crypto = require('node:crypto');
const { config } = require('../config');
const { E } = require('../lib/errors');
const { safeEqual } = require('../lib/ids');

async function httpJson(url, { method = 'GET', headers = {}, body, timeoutMs = 8000 } = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    const text = await res.text(); let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) { json = { raw: text }; }
    if (res.status === 429) throw Object.assign(new Error('rate limited'), { retryable: true, status: 429 });
    if (res.status >= 500) throw Object.assign(new Error(`upstream ${res.status}`), { retryable: true, status: res.status });
    if (res.status === 401 || res.status === 403) throw Object.assign(new Error('credentials rejected'), { retryable: false, status: res.status, json });
    if (!res.ok) throw Object.assign(new Error(`upstream ${res.status}`), { retryable: false, status: res.status, json });
    return json;
  } catch (e) { if (e.name === 'AbortError') throw Object.assign(new Error('timeout'), { retryable: true }); throw e; }
  finally { clearTimeout(t); }
}
async function withRetry(fn, tries = 3) {
  let last; for (let i = 0; i < tries; i++) { try { return await fn(); } catch (e) { last = e; if (!e.retryable) break; await new Promise(r => setTimeout(r, 300 * 2 ** i)); } }
  throw last;
}

/* ---------------- SMS (OTP + critical alerts) ---------------- */
const devOutbox = []; // console provider keeps the last messages for local inspection/tests
const sms = {
  async send(phone, text, { templateVars } = {}) {
    const p = config.sms.provider;
    if (p === 'console') {
      if (config.env === 'production') throw E.notConfigured('SMS');
      devOutbox.push({ phone, text, at: new Date().toISOString() }); if (devOutbox.length > 200) devOutbox.shift();
      if (config.env !== 'test') console.log(`[sms:dev] to ${phone}: ${text}`);
      return { provider: 'console', id: 'dev-' + Date.now() };
    }
    if (p === 'msg91') {
      if (!config.sms.msg91AuthKey) throw E.notConfigured('SMS (MSG91_AUTH_KEY)');
      // OTPs go through an approved DLT template; other alerts through the flow API.
      const body = templateVars && config.sms.msg91TemplateId
        ? { template_id: config.sms.msg91TemplateId, short_url: '0', recipients: [{ mobiles: '91' + phone, ...templateVars }] }
        : { sender: config.sms.msg91SenderId, route: '4', country: '91', sms: [{ message: text, to: [phone] }] };
      try { const r = await withRetry(() => httpJson('https://control.msg91.com/api/v5/flow/', { method: 'POST', headers: { authkey: config.sms.msg91AuthKey }, body })); return { provider: 'msg91', id: r && (r.request_id || r.message) }; }
      catch (e) { throw E.upstream('SMS', 'We couldn\'t send the text. Try again in a minute.'); }
    }
    throw E.notConfigured(`SMS provider "${p}"`);
  },
  devOutbox
};

/* ---------------- Payments (Razorpay) ---------------- */
const payments = {
  provider() { return config.payments.provider; },
  /* Create an order the client completes with Razorpay Checkout. Amount in paise. */
  async createOrder({ amountPaise, receipt, notes }) {
    const p = config.payments.provider;
    if (p === 'dev') { if (config.env === 'production') throw E.notConfigured('Payments'); return { provider: 'dev', orderId: 'dev_order_' + crypto.randomBytes(8).toString('hex'), keyId: null }; }
    if (p !== 'razorpay') throw E.notConfigured(`Payment provider "${p}"`);
    const { razorpayKeyId: id, razorpayKeySecret: secret } = config.payments;
    if (!id || !secret) throw E.notConfigured('Payments (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET)');
    try {
      const r = await withRetry(() => httpJson('https://api.razorpay.com/v1/orders', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64') }, body: { amount: amountPaise, currency: 'INR', receipt, notes } }));
      return { provider: 'razorpay', orderId: r.id, keyId: id };
    } catch (e) { throw E.upstream('Payments', 'We couldn\'t start the payment. Nothing was charged. Try again.'); }
  },
  /* Checkout handler signature: HMAC_SHA256(order_id|payment_id, key_secret) */
  verifyCheckout({ orderId, paymentId, signature }) {
    const secret = config.payments.razorpayKeySecret; if (!secret) throw E.notConfigured('Payments');
    const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
    return safeEqual(expected, signature || '');
  },
  verifyWebhook(rawBody, signature) {
    const secret = config.payments.razorpayWebhookSecret; if (!secret) throw E.notConfigured('Payment webhooks (RAZORPAY_WEBHOOK_SECRET)');
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    return safeEqual(expected, signature || '');
  },
  /* Refund a captured payment (cash refunds for skipped / failed rides). */
  async refund({ providerPaymentId, amountPaise, notes }) {
    const p = config.payments.provider;
    if (p === 'dev') { if (config.env === 'production') throw E.notConfigured('Payments'); return { id: 'dev_rfnd_' + crypto.randomBytes(6).toString('hex'), status: 'processed' }; }
    const { razorpayKeyId: id, razorpayKeySecret: secret } = config.payments;
    if (!id || !secret) throw E.notConfigured('Payments');
    const r = await withRetry(() => httpJson(`https://api.razorpay.com/v1/payments/${encodeURIComponent(providerPaymentId)}/refund`, { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64') }, body: { amount: amountPaise, notes } }));
    return { id: r.id, status: r.status === 'processed' ? 'processed' : 'pending' };
  },
  /* Recurring debits (renewals, hybrid weeks) need a UPI AutoPay / e-mandate token from Razorpay. */
  async chargeRecurring({ amountPaise, customerToken, receipt }) {
    const p = config.payments.provider;
    if (p === 'dev') { if (config.env === 'production') throw E.notConfigured('Payments'); return { status: 'paid', providerPaymentId: 'dev_pay_' + crypto.randomBytes(8).toString('hex') }; }
    if (!customerToken) return { status: 'failed', reason: 'NO_MANDATE' };
    throw E.notConfigured('Recurring payments (Razorpay recurring/mandate API not enabled on this account)');
  }
};

/* ---------------- Push (FCM) ---------------- */
const push = {
  configured: () => !!config.push.fcmServerKey,
  async send(/* deviceToken, title, body */) {
    // Device tokens are not collected yet (the app is a web prototype). Until then push is skipped and
    // critical alerts fall back to SMS (see notifications service).
    throw E.notConfigured('Push notifications (FCM_SERVER_KEY and device registration)');
  }
};

/* ---------------- Masked calling (Exotel) ---------------- */
const calls = {
  async connect({ fromPhone, toPhone }) {
    const { exotelSid: sid, exotelToken: tok, exotelCallerId: cid } = config.calls;
    if (!sid || !tok || !cid) throw E.notConfigured('Masked calling (EXOTEL_SID / EXOTEL_TOKEN / EXOTEL_CALLER_ID)');
    const form = new URLSearchParams({ From: fromPhone, To: toPhone, CallerId: cid });
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    try {
      const res = await fetch(`https://api.exotel.com/v1/Accounts/${sid}/Calls/connect.json`, { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${tok}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: form, signal: ctl.signal });
      if (!res.ok) throw E.upstream('Calling');
      const j = await res.json(); return { callSid: j.Call && j.Call.Sid };
    } catch (e) { if (e.status) throw e; throw E.upstream('Calling'); } finally { clearTimeout(t); }
  }
};

module.exports = { sms, payments, push, calls };
