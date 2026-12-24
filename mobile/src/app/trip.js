import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, Share, View } from 'react-native';
import { Button, Card, Icon, Note, RouteLine, Row, Screen, Sheet, T, s } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { BASE, api } from '../lib/api';
import { legName } from '../lib/format';
import { LIVE } from '../lib/plan';
import { C } from '../lib/theme';
import { fDay, fMin, fTime, relDay } from '../lib/time';

export default function Trip() {
  const { id } = useLocalSearchParams(); const { rides, notify, me } = useApp(); const [busy, run] = useAction(); const [sos, setSos] = useState(null); const sending = useRef(false);
  const r = rides.find(x => x.id === id); if (!r) return <Redirect href="/home" />;
  const am = r.direction === 'am'; const live = LIVE.includes(r.status); const dv = r.driver; const pin = r.status === 'in_progress' ? r.endPin : r.startPin;
  const [title, body] = {
    scheduled: [`${relDay(r.date)} at ${fTime(r.pickupAt)}`, 'Driver and car details by 9:30 pm the night before.'], assigned: ['Driver assigned', `${dv?.name} picks you up ${relDay(r.date).toLowerCase()} at ${fTime(r.pickupAt)}.`],
    on_the_way: [`${dv?.name} is on the way`, `Pickup at ${fTime(r.pickupAt)}. Look for ${dv?.plate}.`], arrived: ['Your ride is here', `Free wait of 5 min. Give ${dv?.name} your start PIN.`],
    in_progress: [am ? 'On the way to work' : 'On the way home', `By about ${fMin(r.dropMin)}. Give the end PIN when you're dropped.`], completed: [am ? 'You\'re at work' : 'You\'re home', 'This ride is done.'],
    failed: ['We couldn\'t send a car', 'This ride is refunded. We\'re sorry.'], no_show: ['Marked as no-show', 'The driver waited 5 min. This ride is used.'], skipped: ['Skipped', 'You skipped this ride.']
  }[r.status] || [r.status, ''];
  const share = () => run(async () => { const x = await api('POST', `/rides/${r.id}/share`); await Share.share({ message: `Follow my Bloop ride: ${BASE}/t/${x.token}` }); }, 'Couldn\'t share this ride');
  const call = () => run(async () => { await api('POST', `/rides/${r.id}/call`); notify('Connecting your call', 'We\'re ringing your phone now. Pick up to be connected.'); }, 'Couldn\'t start the call');
  const raise = async () => {
    if (sending.current) return; sending.current = true; setSos('sending');
    try { const x = await api('POST', '/sos', { rideId: r.id }); setSos(x.contactNotified ? 'sent-contact' : 'sent'); } catch { setSos('failed'); } finally { sending.current = false; }
  };
  return <Screen title={`${legName(r.direction)} ride`}>
    <T v="label">{fDay(r.date)}</T><T v="h1" style={{ marginTop: 2 }}>{title}</T><T color={C.muted} style={{ marginTop: 6 }}>{body}</T>
    <Card style={{ marginTop: 18 }}><RouteLine mode={r.mode} at={r.status === 'in_progress' ? 0.55 : r.status === 'completed' ? 1 : 0.08} left={fTime(r.pickupAt)} leftSub={r.from.name} right={fMin(r.dropMin)} rightSub={r.to.name} /></Card>
    {dv && live ? <Card style={{ marginTop: 10 }}><View style={s.between}><View style={s.fill}><T v="h3">{dv.name}{dv.rating != null ? <T color={C.muted}>  ★ {Number(dv.rating).toFixed(1)}</T> : null}</T><T v="small">{dv.vehicle}</T></View><View style={{ backgroundColor: C.fg, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 }}><T v="strong" color={C.ink}>{dv.plate}</T></View></View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}><Button kind="soft" title="Message" style={s.fill} onPress={() => router.push({ pathname: '/chat', params: { rideId: r.id } })} /><Button kind="soft" title="Call" style={s.fill} onPress={call} disabled={busy} /></View></Card> : null}
    {pin && live ? <Card style={[s.between, { marginTop: 10 }]}><View style={s.fill}><T v="strong">{r.status === 'in_progress' ? 'End PIN' : 'Start PIN'}</T><T v="small">{r.status === 'in_progress' ? 'Give it when you get out' : 'The ride starts only with this'}</T></View><View style={{ flexDirection: 'row', gap: 5 }} accessible accessibilityLabel={`PIN ${pin.split('').join(' ')}`}>{pin.split('').map((c, i) => <View key={i} style={{ width: 34, height: 42, borderRadius: 8, backgroundColor: C.s3, alignItems: 'center', justifyContent: 'center' }}><T v="h2">{c}</T></View>)}</View></Card> : null}
    {live ? <View style={{ marginTop: 12 }}><Row icon="calendar-outline" title="Skip or change this ride" onPress={() => router.push({ pathname: '/day', params: { date: r.date } })} /><Row icon="share-outline" title="Share this ride" onPress={share} /><Row icon="warning-outline" title="SOS" sub="Alert our safety team" onPress={() => setSos('ask')} last /></View>
      : <Button kind="soft" title="Report a problem" onPress={() => router.push({ pathname: '/report', params: { rideId: r.id } })} style={{ marginTop: 18 }} />}
    <Sheet open={sos} onClose={() => setSos(null)} title={sos?.startsWith('sent') ? 'We\'ve been alerted' : sos === 'failed' ? 'SOS didn\'t reach us' : 'Need help now?'}>
      <T color={C.muted}>{sos === 'sent-contact' ? 'Our safety team has your SOS and your emergency contact is being texted.' : sos === 'sent' ? 'Our safety team has your SOS.' : sos === 'failed' ? 'Call 112 now, or try again.' : `Press and hold for 2 seconds. We alert our safety team${me?.emergencyContact ? ` and ${me.emergencyContact.name}` : ''}. Your live location isn't sent.`}</T>
      <Button kind="danger" title="Call 112" onPress={() => Linking.openURL('tel:112').catch(() => notify('Can\'t open the dialler', 'Call 112 from your phone.'))} style={{ marginTop: 16 }} />
      {sos?.startsWith('sent') ? null : <Pressable onLongPress={raise} delayLongPress={2000} disabled={sos === 'sending'} accessibilityRole="button" accessibilityLabel="Hold for 2 seconds to send SOS" accessibilityActions={[{ name: 'longpress', label: 'Send SOS' }]} onAccessibilityAction={raise} style={({ pressed }) => ({ height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: pressed ? C.bad : C.badBg, marginTop: 10 })}><Icon name="warning-outline" color={C.badText} /><T v="strong" color={C.badText}>{sos === 'sending' ? 'Sending…' : 'Hold to send SOS'}</T></Pressable>}
      <Button kind="text" title="Close" onPress={() => setSos(null)} />
    </Sheet>
    {!live && r.status === 'failed' ? <Note>Refunds take 3 to 5 working days.</Note> : null}
  </Screen>;
}
