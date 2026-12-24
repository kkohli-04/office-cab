import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Icon, LoadError, Loading, Note, Row, Screen, Sheet, T, Toggle, VehicleIcon, s } from '../components/ui';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { inr } from '../lib/format';
import { draftDays, scheduleOf } from '../lib/plan';
import { C } from '../lib/theme';
import { fDay, relDay } from '../lib/time';
import { useRoute } from './(tabs)/home';

export const placeBody = p => (p.catalogPlaceId ? { catalogPlaceId: p.catalogPlaceId } : { name: p.name, address: p.address, lat: p.lat, lng: p.lng });
const box = on => ({ borderRadius: 18, borderWidth: 1.5, borderColor: on ? C.fg : C.s2, backgroundColor: on ? C.s2 : C.bg, padding: 14 });

export default function Plan() {
  const { sub, draft, setDraft } = useApp(); const { from, to } = useRoute(); const [q, setQ] = useState(null); const [err, setErr] = useState(null); const [pickStart, setPickStart] = useState(false);
  const days = draftDays(draft); const ready = from && to && days.length > 0 && !sub;
  const key = ready ? JSON.stringify([placeBody(from), placeBody(to), scheduleOf(draft)]) : '';
  const load = useCallback(async () => {
    if (!key) return;
    setErr(null); setQ(null);
    try {
      const [h, w, sched] = JSON.parse(key);
      await api('PUT', '/me/places/home', h); await api('PUT', '/me/places/work', w);
      const r = await api('POST', '/quotes', sched); setQ(r);
      setDraft(d => ({ ...d, quote: { key, ...r }, startDate: r.startOptions.includes(d.startDate) ? d.startDate : r.startOptions[0], mode: r.modes[d.mode].available ? d.mode : ['cab', 'auto'].find(m => r.modes[m].available) || d.mode, planLength: d.pattern === 'hybrid' ? 'week' : d.planLength }));
    } catch (e) { setErr(e); }
  }, [key, setDraft]);
  useEffect(() => { load(); }, [load]);
  if (!ready) return <Redirect href="/home" />;
  const hybrid = draft.pattern === 'hybrid'; const m = q?.modes[draft.mode]; const none = q && !q.modes.cab.available && !q.modes.auto.available;
  return <Screen foot={<Button title="Review" onPress={() => router.push('/review')} disabled={!q || !m.available || !draft.startDate} />}>
    <T v="h1">Pick your plan</T>
    {err ? <LoadError error={err} retry={load} /> : !q ? <Loading /> : <>
      <T color={C.muted} style={{ marginTop: 6 }}>{from.name} → {to.name} · {q.km} km</T>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>{[['cab', 'Cab', '4 seats · AC sedan'], ['auto', 'Auto', '3 seats · e-auto']].map(([k, name, sub2]) => { const o = q.modes[k]; const on = draft.mode === k; return <Pressable key={k} disabled={!o.available} onPress={() => setDraft({ ...draft, mode: k })} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !o.available }} style={[s.fill, box(on), { alignItems: 'center', opacity: o.available ? 1 : 0.45 }]}><VehicleIcon mode={k} size={40} /><T v="h3">{name}</T><T v="small">{sub2}</T><T v="strong" style={{ marginTop: 6 }}>{o.available ? `${inr(o.perRidePaise)} a ride` : 'Full at this time'}</T></Pressable>; })}</View>
      {none ? <Note bad icon="alert-circle-outline">No car is free at these times. Go back and try another time.</Note> : null}
      <View style={{ gap: 9, marginTop: 14 }}>{m.plans.map(p => { const on = hybrid || draft.planLength === p.planLength; return <Pressable key={p.planLength} onPress={() => setDraft({ ...draft, planLength: p.planLength })} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[box(on), s.between]}><View><T v="h3">{hybrid ? 'Weekly' : p.planLength === 'month' ? '1 month' : '1 week'}</T><T v="small">{p.rides} rides · {inr(p.perRidePaise)} each</T></View><View style={{ alignItems: 'flex-end' }}><T v="h3">{inr(p.totalPaise)}</T><T v="small" color={p.savePaise ? C.good : C.muted}>{p.savePaise ? `Save ${inr(p.savePaise)}` : hybrid ? 'every week' : 'no discount'}</T></View></Pressable>; })}</View>
      <View style={{ marginTop: 14 }}><Row icon="calendar-outline" title="First ride" sub={draft.startDate ? (relDay(draft.startDate) === 'Tomorrow' ? `Tomorrow, ${fDay(draft.startDate)}` : fDay(draft.startDate)) : 'No open day'} onPress={() => setPickStart(true)} />
        <Toggle icon="repeat-outline" title="Renew automatically" sub={hybrid ? 'Charged Sunday night' : 'Reminder 3 days before'} on={draft.autoRenew} onPress={() => setDraft({ ...draft, autoRenew: !draft.autoRenew })} last /></View></>}
    <Sheet open={pickStart} onClose={() => setPickStart(false)} title="First ride">{(q?.startOptions || []).slice(0, 7).map(d => <Row key={d} title={fDay(d)} onPress={() => { setDraft({ ...draft, startDate: d }); setPickStart(false); }} right={draft.startDate === d ? <Icon name="checkmark" /> : null} />)}</Sheet>
  </Screen>;
}
