/* Calls to the Bloop API (backend/docs/api.md). */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

function baseUrl() {
  const set = process.env.EXPO_PUBLIC_API_URL;
  if (set) return set.replace(/\/+$/, '');
  if (!__DEV__) return ''; // a release build must be given its address
  // Development: the API runs on the same computer as the Expo dev server.
  const host = (Constants.expoConfig?.hostUri || '').split(':')[0];
  return `http://${host || (Platform.OS === 'android' ? '10.0.2.2' : 'localhost')}:8080`;
}
export const BASE = baseUrl();

let token = null, onSignedOut = () => {};
export const setToken = t => { token = t; };
export const setSignedOutHandler = fn => { onSignedOut = fn; };

export class ApiError extends Error {
  constructor(message, { status, code, details } = {}) { super(message); this.status = status; this.code = code; this.details = details; }
}
export const isNet = e => e?.code === 'NETWORK';

export async function api(method, path, body, headers = {}) {
  if (!BASE) throw new ApiError('This build has no server address. Set EXPO_PUBLIC_API_URL and build again.', { code: 'NOT_CONFIGURED' });
  const h = { ...headers }; const used = token;
  if (used) h.Authorization = `Bearer ${used}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 20000);
  let res, text;
  try {
    res = await fetch(`${BASE}/api/v1${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    text = await res.text();
  } catch {
    throw new ApiError('Can\'t reach Bloop. Check your internet and try again.', { code: 'NETWORK' });
  } finally { clearTimeout(timer); }
  let j = null; try { j = JSON.parse(text); } catch { /* receipts are plain text */ }
  if (!res.ok) {
    const e = j?.error || {};
    const err = new ApiError(e.message || 'Something went wrong. Try again.', { status: res.status, code: e.code, details: e.details });
    if (used && used === token && !path.startsWith('/auth/') && (res.status === 401 || e.code === 'ACCOUNT_SUSPENDED')) onSignedOut(e.code === 'ACCOUNT_SUSPENDED' ? err.message : 'Please sign in again.');
    throw err;
  }
  return j ? j.data : text;
}

/* Finish a payment the server created. Card and UPI need Razorpay's native SDK, which isn't in this app yet. */
export async function checkout(payment, co) {
  if (!co) return 'paid'; // fully covered by the wallet
  if (co.provider === 'dev') return (await api('POST', `/payments/${payment.id}/confirm`, { outcome: 'success' })).status;
  throw new ApiError('Online payment isn\'t available in the mobile app yet. Nothing was charged.', { code: 'PAYMENT_UNAVAILABLE' });
}
