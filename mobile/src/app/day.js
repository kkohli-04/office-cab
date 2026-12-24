import { Redirect, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Chip, Icon, Note, Screen, Sheet, T, s } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api, checkout, isNet } from '../lib/api';
import { inr, legName, uid } from '../lib/format';
import { STATUS, canAddRide } from '../lib/plan';
import { C } from '../lib/theme';
import { MIN, dateOf, fDay, fTime, relDay, minOf, fMin } from '../lib/time';

const until = iso => { const d = dateOf(Date.parse(iso)); const r = relDay(d); return `${r === 'Today' ? '' : `${r === 'Tomorrow' ? 'tomorrow' : r} `}${fTime(iso)}`; };
export default function Day() {
  const { date } = useLocalSearchParams(); const { sub, rides, wallet, refresh, notify } = useApp(); const [busy, run] = useAction(); const [ask, setAsk] = useState(null); const extra = useRef({});
  if (!sub || !/^\d{4}-\d\d-\d\d$/.test(date || '')) return <Redirect href="/home" />;
  const act = (fn, title) => run(async () => { try { await fn(); } finally { setAsk(null); await refresh().catch(() => {}); } }, title);
  const skip = r => act(async () => { const x = await api('POST', `/rides/${r.id}/skip`); notify('Ride skipped', x.refund === 'cash' ? `${inr(x.amountPaise ?? r.pricePaise)} goes back to how you paid, in 3 to 5 working days.` : `${inr(x.amountPaise ?? r.pricePaise)} added to your wallet.`); }, 'Couldn\'t skip this ride');
  const undo = r => act(async () => { await api('POST', `/rides/${r.id}/unskip`); notify('Ride is back', `${legName(r.direction)}, ${fDay(date)}.`); }, 'Couldn\'t bring this ride back');
  const shift = (r, m) => act(async () => { const x = await api('POST', `/rides/${r.id}/shift`, { minutes: m }); notify(m ? 'Evening pickup moved' : 'Usual time is back', `${fDay(date)}: pickup ${fTime(x.pickupAt)}. Same price.`); }, 'Couldn\'t move this pickup');
  const add = direction => act(async () => {
    const id = date + direction; if (extra.current.id !== id) extra.current = { id, key: `extra-${uid()}` };
    try {
      const x = await api('POST', '/rides/extra', { date, direction }, { 'Idempotency-Key': extra.current.key }); const st = await checkout(x.payment, x.checkout); extra.current = {};
      notify(st === 'paid' ? 'Extra ride added' : 'Payment didn\'t go through', st === 'paid' ? `${fDay(date)}, ${legName(direction).toLowerCase()}.` : 'The ride wasn\'t added. Nothing was charged.');
    } catch (e) { if (!isNet(e) && e.code !== 'IDEMPOTENCY_IN_PROGRESS') extra.current = {}; throw e; }
  }, 'Couldn\'t add this ride');

  const legs = ['am', 'pm'].map(d => ({ d, r: rides.find(x => x.date === date && x.direction === d && x.status !== 'cancelled'), can: canAddRide(sub, rides, date, d) }));
  const any = legs.some(l => l.r || l.can); const now = Date.now();
  return <Screen title={fDay(date)}>
    {!any ? <T color={C.muted} center style={{ marginTop: 40 }}>{date < sub.startDate ? 'Before your plan starts.' : date >= sub.endDate ? 'After your plan ends.' : 'No rides on this day.'}</T> : <T color={C.muted}>Change this day. Other days stay as they are.</T>}
    {legs.map(({ d, r, can }) => (r || can ? <Card key={d} style={{ marginTop: 12 }}>
      <View style={s.between}><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name={d === 'am' ? 'sunny-outline' : 'moon-outline'} color={C.muted} size={18} /><T v="h3">{legName(d)}</T></View>{r ? <T v="strong">{fTime(r.pickupAt)} pickup</T> : null}</View>
      <T v="small" style={{ marginTop: 6 }}>{!r ? 'Not booked' : `${STATUS[r.status]}${r.shiftMin ? ' · time changed' : ''}${r.canSkip ? ` · skip until ${until(r.skipCutoffAt)}` : ['scheduled', 'assigned'].includes(r.status) ? ' · skips closed' : ''}`}</T>
      <View style={[s.wrap, { marginTop: 12 }]}>
        {r?.canSkip ? <Chip title="Skip" onPress={() => setAsk({ k: 'skip', r })} disabled={busy} /> : null}
        {r?.status === 'skipped' && now < Date.parse(r.skipCutoffAt) ? <Chip title="Undo skip" onPress={() => undo(r)} disabled={busy} /> : null}
        {d === 'pm' && r && ['scheduled', 'assigned'].includes(r.status) && Date.parse(r.pickupAt) - now > 30 * MIN ? <Chip title="Change time" onPress={() => setAsk({ k: 'time', r })} disabled={busy} /> : null}
        {!r && can ? <Chip title={`Add · ${inr(sub.perRidePaise)}`} onPress={() => setAsk({ k: 'add', d })} disabled={busy} /> : null}
      </View></Card> : null))}
    {legs[0].r?.canSkip ? <Note>The morning time can&apos;t change for just one day yet. To change it for every ride, use Manage plan.</Note> : null}
    <Sheet open={ask} onClose={() => setAsk(null)} title={!ask ? '' : ask.k === 'skip' ? `Skip ${legName(ask.r.direction).toLowerCase()} ride?` : ask.k === 'add' ? `Add ${legName(ask.d).toLowerCase()} ride?` : 'Evening pickup'}>
      {ask?.k === 'skip' ? <><T color={C.muted}>{inr(ask.r.pricePaise)} comes back to you. Up to 2 skips a month go back to how you paid, the rest to your wallet. You have {wallet?.cashRefundsLeftThisMonth ?? 0} left this month.</T><Button title="Skip ride" onPress={() => skip(ask.r)} busy={busy} style={{ marginTop: 16 }} /><Button kind="text" title="Keep ride" onPress={() => setAsk(null)} /></> : null}
      {ask?.k === 'add' ? <><T color={C.muted}>{fDay(date)}, at your usual time. {inr(sub.perRidePaise)}, from your wallet first.</T><Button title={`Add ride · ${inr(sub.perRidePaise)}`} onPress={() => add(ask.d)} busy={busy} style={{ marginTop: 16 }} /><Button kind="text" title="Close" onPress={() => setAsk(null)} /></> : null}
      {ask?.k === 'time' ? <><T color={C.muted}>Usual time {fMin(minOf(ask.r.pickupAt) - ask.r.shiftMin)}. Only this day changes. We confirm if a car is free.</T>
        <View style={[s.wrap, { marginTop: 14 }]}>{[-120, -90, -60, -30, 0, 15, 30, 45, 60].filter(m => (m <= 0 ? Date.parse(ask.r.pickupAt) + (m - ask.r.shiftMin) * MIN - now > 30 * MIN : ask.r.canShift)).map(m => <Chip key={m} title={fMin(minOf(ask.r.pickupAt) - ask.r.shiftMin + m)} on={m === ask.r.shiftMin} disabled={busy} onPress={() => (m === ask.r.shiftMin ? setAsk(null) : shift(ask.r, m))} />)}</View><Button kind="text" title="Close" onPress={() => setAsk(null)} style={{ marginTop: 10 }} /></> : null}
    </Sheet>
  </Screen>;
}
