import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, KV, Row, Screen, Sheet, T, Toggle } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { inr, modeName, planName } from '../lib/format';
import { slotDays } from '../lib/plan';
import { C } from '../lib/theme';
import { daysLabel, fDate, addDays } from '../lib/time';

export default function ManagePlan() {
  const { sub, refresh, notify } = useApp(); const [busy, run] = useAction(); const [ask, setAsk] = useState(false);
  if (!sub) return <Redirect href="/account" />;
  const renew = () => run(async () => { const on = !sub.autoRenew; await api('PATCH', '/subscriptions/current', { autoRenew: on }); await refresh().catch(() => {}); notify(on ? 'Auto-renew on' : 'Auto-renew off', on ? 'We\'ll remind you 3 days before.' : `Your plan ends ${fDate(sub.endDate)}.`); });
  const cancel = () => run(async () => { const r = await api('POST', '/subscriptions/current/cancel'); setAsk(false); router.dismissTo('/home'); notify('Plan cancelled', `${inr(r.creditedPaise)} added to your wallet for ${r.ridesCancelled} unused rides.`); await refresh().catch(() => {}); }, 'Couldn\'t cancel the plan');
  return <Screen title="Your plan">
    <T v="h1">{planName(sub)} · {modeName(sub.mode)}</T><T color={C.muted} style={{ marginTop: 4 }}>{sub.code}</T>
    <Card style={{ marginTop: 16 }}><KV k="Route" v={`${sub.from.name} → ${sub.to.name}`} /><KV k="Days" v={sub.pattern === 'hybrid' ? `${sub.minDays} a week, usually ${daysLabel(slotDays(sub))}` : daysLabel(slotDays(sub))} /><KV k="Dates" v={`${fDate(sub.startDate)} – ${fDate(addDays(sub.endDate, -1))}`} /><KV k="Rides left" v={`${sub.ridesLeft} of ${sub.ridesTotal}`} /><KV k="Price" v={`${inr(sub.perRidePaise)} a ride`} /></Card>
    <Toggle icon="repeat-outline" title="Renew automatically" sub={sub.pattern === 'hybrid' ? 'Charged Sunday night' : 'Reminder 3 days before'} on={sub.autoRenew} onPress={renew} />
    <Row icon="time-outline" title="Change my times" sub="For all rides from the next open day" onPress={() => router.push('/schedule?edit=1')} last />
    <T v="small" style={{ marginTop: 12 }}>To change days, addresses or vehicle, cancel this plan and set up a new one. Unused rides go to your wallet, which pays for the next plan first.</T>
    <Button kind="dangerText" title="Cancel plan" onPress={() => setAsk(true)} style={{ marginTop: 14 }} />
    <Sheet open={ask} onClose={() => setAsk(false)} title="Cancel your plan?"><T color={C.muted}>Your {sub.ridesLeft} unused rides stop and their value goes to your wallet. It never expires.</T><Button title="Keep plan" onPress={() => setAsk(false)} style={{ marginTop: 16 }} /><Button kind="dangerText" title="Cancel plan" onPress={cancel} busy={busy} /></Sheet>
  </Screen>;
}
