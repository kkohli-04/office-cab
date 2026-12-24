/* Money from the API is in paise. */
export const inr = paise => {
  const r = Math.round(Math.abs(paise)) / 100; const [w, f] = (Number.isInteger(r) ? String(r) : r.toFixed(2)).split('.');
  const last = w.slice(-3), rest = w.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${paise < 0 ? '−' : ''}₹${rest ? rest + ',' : ''}${last}${f ? '.' + f : ''}`;
};
export const fmtPhone = p => (p ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : '');
export const modeName = m => (m === 'auto' ? 'Private auto' : 'Private cab');
export const planName = s => (s.pattern === 'hybrid' ? 'Weekly' : s.planLength === 'month' ? '1 month' : '1 week');
export const legName = d => (d === 'am' ? 'Morning' : 'Evening');
export const uid = () => Array.from({ length: 24 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
export const validPhone = p => /^[6-9]\d{9}$/.test(p || '');
export const validEmail = e => /^\S+@\S+\.\S+$/.test(e || '');
