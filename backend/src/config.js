'use strict';
const fs = require('node:fs');
const path = require('node:path');

/* Load .env (KEY=VALUE lines) without overriding real environment variables. */
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.replace(/\r$/, '').match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let v = m[2].trim();
    const q = v.match(/^(["'])(.*)\1/);                   // "quoted value" keeps a # inside it
    v = q ? q[2] : v.startsWith('#') ? '' : v.replace(/\s+#.*$/, '').trim(); // otherwise " # comment" at the end is dropped
    process.env[m[1]] = v;
  }
}
loadEnvFile(path.join(__dirname, '..', process.env.ENV_FILE || '.env'));

const env = process.env;
const bool = (v, d) => (v === undefined ? d : /^(1|true|yes)$/i.test(v));
const int = (v, d) => (v === undefined || v === '' ? d : parseInt(v, 10));

const config = {
  env: env.NODE_ENV || 'development',
  port: int(env.PORT, 8080),
  db: {
    host: env.DB_HOST || '127.0.0.1',
    port: int(env.DB_PORT, 5432),
    user: env.DB_USER || 'bloop',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'bloop',
    max: int(env.DB_POOL_MAX, 10)
  },
  // Secret used to hash OTP codes (HMAC). Must be long and random in production.
  otpPepper: env.OTP_PEPPER || '',
  publicBaseUrl: env.PUBLIC_BASE_URL || 'http://localhost:8080',
  corsOrigins: (env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
  trustProxy: bool(env.TRUST_PROXY, false),
  jobsEnabled: bool(env.JOBS_ENABLED, true),
  // Development conveniences. Both are refused in production (see assertProductionSafe).
  exposeDevOtp: bool(env.EXPOSE_DEV_OTP, false),
  sms: { provider: env.SMS_PROVIDER || 'console', msg91AuthKey: env.MSG91_AUTH_KEY || '', msg91TemplateId: env.MSG91_OTP_TEMPLATE_ID || '', msg91SenderId: env.MSG91_SENDER_ID || 'BLOOPC' },
  payments: { provider: env.PAYMENT_PROVIDER || 'dev', razorpayKeyId: env.RAZORPAY_KEY_ID || '', razorpayKeySecret: env.RAZORPAY_KEY_SECRET || '', razorpayWebhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '' },
  push: { fcmServerKey: env.FCM_SERVER_KEY || '' },
  supportPhone: env.SUPPORT_PHONE || '',
  calls: { exotelSid: env.EXOTEL_SID || '', exotelToken: env.EXOTEL_TOKEN || '', exotelCallerId: env.EXOTEL_CALLER_ID || '' },
  frontendFile: env.FRONTEND_FILE || path.join(__dirname, '..', 'public', 'index.html')
};

function assertProductionSafe() {
  if (config.env !== 'production') return;
  const bad = [];
  if (!config.otpPepper || config.otpPepper.length < 32) bad.push('OTP_PEPPER (32+ chars)');
  if (config.exposeDevOtp) bad.push('EXPOSE_DEV_OTP must be false');
  if (config.sms.provider === 'console') bad.push('SMS_PROVIDER must be a real provider (msg91)');
  if (config.payments.provider === 'dev') bad.push('PAYMENT_PROVIDER must be razorpay');
  if (bad.length) throw new Error('Unsafe production config: ' + bad.join('; '));
}

if (!config.otpPepper && config.env !== 'production') config.otpPepper = 'dev-only-otp-pepper-change-me-0123456789';

module.exports = { config, assertProductionSafe };
