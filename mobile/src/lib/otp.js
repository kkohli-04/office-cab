import { api } from './api';

/* Ask for a code. True when the code screen should open (also when the number is locked, so it can say so). */
export async function requestCode({ phone, purpose, setAuth, notify }) {
  try {
    const r = await api('POST', '/auth/otp', { phone, purpose });
    setAuth({ phone, purpose, challengeId: r.challengeId, sentAt: Date.now() });
    if (r.devCode) notify('Development code', `${r.devCode} is your Bloop code. Shown only because this server doesn't send real SMS.`);
    return true;
  } catch (e) {
    if (e.code !== 'PHONE_LOCKED') throw e;
    setAuth({ phone, purpose, sentAt: Date.now(), lockedUntil: Date.parse(e.details?.lockedUntil) || Date.now() + 15 * 60000 });
    return true;
  }
}
