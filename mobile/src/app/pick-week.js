import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, KV, Note, Screen, T, goBack, s } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { inr } from '../lib/format';
import { pickableWeek, slotDays } from '../lib/plan';
import { C } from '../lib/theme';
import { DOW, WEEK, addDays, daysLabel, fDate } from '../lib/time';

export default function PickWeek() {
  const { sub, notify } = useApp(); const [busy, run] = useAction(); const [days, setDays] = useState(() => (sub ? slotDays(sub) : []));
  const mon = sub ? pickableWeek(sub) : null;
  if (!mon || sub.pattern !== 'hybrid') return <Redirect href="/home" />;
  const legs = new Set(sub.slots.map(x => x.direction)).size; const ok = days.length === sub.minDays;
  const save = () => run(async () => { await api('PUT', `/subscriptions/current/weeks/${mon}`, { weekdays: [...days].sort((a, b) => a - b) }); notify('Next week set', daysLabel(days)); goBack(); }, 'Couldn\'t save next week');
  return <Screen title="Next week" foot={<Button title="Confirm days" onPress={save} disabled={!ok} busy={busy} />}>
    <T v="h1">Which days are you in?</T><T color={C.muted} style={{ marginTop: 6 }}>{fDate(mon)} – {fDate(addDays(mon, 5))}. Pick {sub.minDays} days by Sunday 11:59 pm, or your usual {daysLabel(slotDays(sub))} repeat.</T>
    <View style={[s.wrap, { marginTop: 20 }]}>{WEEK.map(d => <Chip key={d} title={DOW[d]} on={days.includes(d)} onPress={() => setDays(days.includes(d) ? days.filter(x => x !== d) : [...days, d])} />)}</View>
    <View style={{ marginTop: 18 }}><KV k={`About ${days.length * legs} rides at ${inr(sub.perRidePaise)}`} v={inr(days.length * legs * sub.perRidePaise)} big /></View>
    {!ok ? <Note bad icon="alert-circle-outline">Your plan is {sub.minDays} days a week. {days.length} picked.</Note> : <Note>Charged Sunday night, wallet first.</Note>}
  </Screen>;
}
