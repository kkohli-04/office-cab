import { Redirect, router } from 'expo-router';
import { useRef } from 'react';
import { View } from 'react-native';
import { Button, Card, KV, Note, Screen, T, Toggle } from '../components/ui';
import { newDraft, useAction, useApp } from '../context/AppContext';
import { api, checkout, isNet } from '../lib/api';
import { inr, modeName, uid } from '../lib/format';
import { draftDays, scheduleOf } from '../lib/plan';
import { C } from '../lib/theme';
import { addDays, daysLabel, fDate, fDay, fMin } from '../lib/time';
import { useRoute } from './(tabs)/home';

const times = list => [...new Set(list)].sort((a, b) => a - b).map(fMin).join(', ');
export default function Review() {
  const { sub, draft, setDraft, wallet, refresh, notify } = useApp(); const { from, to } = useRoute(); const [busy, run] = useAction(); const buy = useRef({});
  const q = draft.quote; const p = q?.modes[draft.mode].plans.find(x => x.planLength === draft.planLength);
  if (!p || !draft.startDate || (sub && !busy)) return <Redirect href="/home" />;
  const bal = wallet?.balancePaise || 0; const fromWallet = draft.useWallet ? Math.min(bal, p.totalPaise) : 0; const pay = p.totalPaise - fromWallet; const hybrid = draft.pattern === 'hybrid';
  const am = q.pickups.filter(x => x.direction === 'am'), pm = q.pickups.filter(x => x.direction === 'pm');

  const book = () => run(async () => {
    const body = { ...scheduleOf(draft), mode: draft.mode, planLength: draft.planLength, startDate: draft.startDate, autoRenew: draft.autoRenew, useWallet: draft.useWallet };
    // The same key is sent again after a network failure, so a retry can never charge twice.
    const sig = JSON.stringify(body); if (buy.current.sig !== sig) buy.current = { sig, key: `buy-${uid()}` };
    try {
      const r = await api('POST', '/subscriptions', body, { 'Idempotency-Key': buy.current.key });
      const st = await checkout(r.payment, r.checkout); buy.current = {};
      if (st !== 'paid') { notify('Payment didn\'t go through', 'You haven\'t been charged. Try again.'); return; }
    } catch (e) { if (!isNet(e) && e.code !== 'IDEMPOTENCY_IN_PROGRESS') buy.current = {}; throw e; }
    router.dismissTo('/home'); router.push('/done'); setDraft(newDraft()); await refresh().catch(() => {});
  }, 'Couldn\'t book this plan');

  return <Screen foot={<Button title={pay ? `Pay ${inr(pay)}` : 'Book with wallet'} onPress={book} busy={busy} />}>
    <T v="h1">Your {hybrid || draft.planLength === 'week' ? 'weekly' : 'monthly'} commute</T>
    <T color={C.muted} style={{ marginTop: 6 }}>{hybrid ? `Week to week, from ${fDay(draft.startDate)}` : `${fDate(draft.startDate)} – ${fDate(addDays(draft.startDate, draft.planLength === 'month' ? 27 : 6))}`}</T>
    <Card style={{ marginTop: 18 }}>
      <KV k="Home" v={from.name} /><KV k="Work" v={to.name} /><KV k="Days" v={daysLabel(draftDays(draft))} />
      {am.length ? <><KV k="Morning pickup" v={times(am.map(x => x.pickupMin))} /><KV k="At work by" v={times(am.map(x => x.timeMin))} /></> : null}
      {pm.length ? <KV k="Evening pickup" v={times(pm.map(x => x.pickupMin))} /> : null}
      <KV k="Ride" v={modeName(draft.mode)} />
      <View style={{ borderTopWidth: 1, borderColor: C.s3, borderStyle: 'dashed', marginVertical: 8 }} />
      <KV k={`${p.rides} rides · ${inr(p.perRidePaise)} each`} v={inr(p.totalPaise)} big />{p.savePaise ? <KV k="You save" v={inr(p.savePaise)} color={C.good} /> : null}{fromWallet ? <KV k="From your wallet" v={`−${inr(fromWallet)}`} /> : null}
    </Card>
    {bal ? <Toggle title="Use wallet money" sub={`${inr(bal)} available`} on={draft.useWallet} onPress={() => setDraft({ ...draft, useWallet: !draft.useWallet })} last /> : null}
    <Note icon="calendar-outline">Public holidays aren&apos;t ridden. Their fare goes to your wallet.</Note>
    {__DEV__ && pay ? <Note icon="flask-outline">Development build: with the test payment provider, no real money moves.</Note> : null}
  </Screen>;
}
