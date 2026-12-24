/* Reading plans and rides. Prices, cut-offs and refunds are always decided by the server. */
import { addDays, daysBetween, monday, startMs, today, weekday, HR, WEEK } from './time';

export const LIVE = ['scheduled', 'assigned', 'on_the_way', 'arrived', 'in_progress'];
export const STATUS = {
  scheduled: 'Booked', assigned: 'Driver assigned', on_the_way: 'Driver on the way', arrived: 'Driver is here', in_progress: 'On the way',
  skipped: 'Skipped', completed: 'Done', failed: 'Refunded', no_show: 'No-show', holiday: 'Holiday', cancelled: 'Cancelled'
};
export const nextRide = rides => rides.filter(r => LIVE.includes(r.status)).sort((a, b) => Date.parse(a.pickupAt) - Date.parse(b.pickupAt))[0] || null;
export const slotDays = sub => [...new Set(sub.slots.map(s => s.weekday))].sort((a, b) => a - b);
export const ridesOn = (rides, date) => ['am', 'pm'].map(d => rides.find(r => r.date === date && r.direction === d)).filter(Boolean);

/* Mondays of the weeks to page through. */
export function planWeeks(sub) {
  const first = monday(sub.startDate > today() ? sub.startDate : today());
  const last = monday(addDays(sub.endDate, -1));
  const n = Math.max(0, daysBetween(first, last) / 7);
  return Array.from({ length: n + 1 }, (_, i) => addDays(first, i * 7));
}
/* Hybrid: the week that can be picked now, or null while the plan's first week is still ahead (server rule: 8 days before its Monday). */
export function pickableWeek(sub) {
  const mon = addDays(monday(sub.startDate > today() ? sub.startDate : today()), 7);
  return startMs(mon) - Date.now() <= 8 * 24 * HR ? mon : null;
}
export const weekDates = mon => WEEK.map(d => addDays(mon, d - 1));
/* Only a hint for showing the button: the server checks the 12 h notice, holidays and free cars. */
export function canAddRide(sub, rides, date, direction) {
  if (date < sub.startDate || date >= sub.endDate || weekday(date) === 0) return false;
  if (!sub.slots.some(s => s.direction === direction) || rides.some(r => r.date === date && r.direction === direction)) return false;
  return startMs(date) + (direction === 'am' ? 8 : 18) * HR - Date.now() > 12 * HR;
}
export const slotsOf = draft => ['am', 'pm'].flatMap(direction => Object.entries(draft[direction]).map(([d, timeMin]) => ({ weekday: +d, direction, timeMin })));
export const draftDays = draft => [...new Set([...Object.keys(draft.am), ...Object.keys(draft.pm)].map(Number))].sort((a, b) => a - b);
export const scheduleOf = draft => ({ pattern: draft.pattern, ...(draft.pattern === 'hybrid' ? { minDays: draft.minDays } : {}), slots: slotsOf(draft) });
