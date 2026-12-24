import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { Button, Card, Icon, Note, RouteLine, Screen, T, s } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { inr, legName, modeName, planName } from '../../lib/format';
import { STATUS, draftDays, nextRide, slotDays } from '../../lib/plan';
import { C } from '../../lib/theme';
import { daysLabel, fDate, fMin, fTime, relDay } from '../../lib/time';

export function usePull() {
  const { refresh } = useApp(); const [on, setOn] = useState(false);
  return <RefreshControl refreshing={on} tintColor={C.fg} onRefresh={async () => { setOn(true); try { await refresh(); } catch { /* the offline note says so */ } setOn(false); }} />;
}
export const OfflineNote = () => { const { offline } = useApp(); return offline ? <Note bad icon="cloud-offline-outline">No connection. This may be out of date.</Note> : null; };

function PlaceRow({ kind, label, place, icon }) {
  return <Pressable onPress={() => router.push({ pathname: '/place', params: { kind } })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14, borderRadius: 16, backgroundColor: C.s1, borderWidth: 1.5, borderColor: place ? C.s1 : C.fg, marginTop: 9 }}>
    <Icon name={icon} /><View style={s.fill}><T v="small">{label}</T><T v="strong" color={place ? C.fg : C.faint} numberOfLines={1}>{place ? place.name : kind === 'home' ? 'Add your home' : 'Add your office'}</T></View>
    <Icon name={place ? 'checkmark-circle' : 'chevron-forward'} size={20} color={place ? C.fg : C.muted} /></Pressable>;
}
/* A saved place from the account is used until the rider picks another one. */
export function useRoute() { const { me, draft } = useApp(); const saved = k => me?.places.find(p => p.kind === k) || null; return { from: draft.from || saved('home'), to: draft.to || saved('work') }; }

function NoPlan() {
  const { draft, me } = useApp(); const { from, to } = useRoute(); const pull = usePull();
  const days = draftDays(draft).length > 0; const step = !from || !to ? 1 : days ? 3 : 2;
  return <Screen back={false} tab refreshControl={pull}><OfflineNote />
    <T color={C.muted} style={{ marginTop: 10 }}>Hi {me.name.split(' ')[0]}</T>
    <Card style={{ marginTop: 14 }}><RouteLine left="Home" leftSub="Morning · to work" right="Work" rightSub="Evening · back home" at={0.4} /></Card>
    <T v="label" style={{ marginTop: 26 }}>Step {step} of 3</T><T v="h2" style={{ marginTop: 4, marginBottom: 6 }}>{step === 1 ? 'Where do you go every day?' : step === 2 ? 'Now, your days and times.' : 'Last, pick your plan.'}</T>
    <PlaceRow kind="home" label="Home" place={from} icon="home-outline" /><PlaceRow kind="work" label="Work" place={to} icon="business-outline" />
    <Button style={{ marginTop: 18 }} title={!from ? 'Add my home' : !to ? 'Add my office' : days ? 'Next: my plan' : 'Next: my days'} onPress={() => router.push(!from ? '/place?kind=home' : !to ? '/place?kind=work' : days ? '/plan' : '/schedule')} />
    {step === 3 ? <Button kind="text" title="Change my days" onPress={() => router.push('/schedule')} /> : null}
  </Screen>;
}

function NextRide({ ride, mode }) {
  const open = () => router.push({ pathname: '/trip', params: { id: ride.id } }); const am = ride.direction === 'am';
  const live = ['on_the_way', 'arrived', 'in_progress'].includes(ride.status);
  return <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Open your next ride"><Card style={live && { borderWidth: 1.5, borderColor: C.fg }}>
    <View style={s.between}><T v="label">{live ? STATUS[ride.status] : `Next · ${relDay(ride.date)}`}</T><T v="small">{ride.status === 'scheduled' ? 'Driver by 9:30 pm' : legName(ride.direction)}</T></View>
    <View style={{ marginTop: 8 }}><RouteLine mode={mode} at={ride.status === 'in_progress' ? 0.55 : 0.08} left={fTime(ride.pickupAt)} leftSub={am ? 'Pickup · Home' : 'Pickup · Work'} right={fMin(ride.dropMin)} rightSub={am ? 'At work' : 'At home'} /></View>
    {ride.driver ? <View style={[s.between, { borderTopWidth: 1, borderTopColor: C.s3, marginTop: 14, paddingTop: 12 }]}><View style={s.fill}><T v="strong">{ride.driver.name}</T><T v="small">{ride.driver.vehicle}</T></View><T v="h3">{ride.driver.plate}</T></View> : null}
  </Card></Pressable>;
}

export default function Home() {
  const { sub, rides, me } = useApp(); const pull = usePull();
  if (!me) return null;
  if (!sub) return <NoPlan />;
  const next = nextRide(rides);
  return <Screen back={false} tab refreshControl={pull}><OfflineNote />
    <T v="label" style={{ marginTop: 14 }}>{sub.pattern === 'hybrid' ? `Hybrid · ${sub.minDays} days a week` : `${daysLabel(slotDays(sub))} · every week`}</T>
    <T v="h1" style={{ marginTop: 2, marginBottom: 16 }}>Hi {me.name.split(' ')[0]}</T>
    {next ? <NextRide ride={next} mode={sub.mode} /> : <Card><T v="h3">No more rides in this plan</T><T color={C.muted} style={{ marginTop: 4 }}>{sub.autoRenew ? `It renews ${fDate(sub.endDate)}.` : `It ends ${fDate(sub.endDate)}.`}</T></Card>}
    <Button kind="text" title="All my rides" onPress={() => router.navigate('/rides')} />
    <Pressable onPress={() => router.push('/manage-plan')} accessibilityRole="button"><Card style={[s.between, { backgroundColor: C.s2 }]}>
      <View style={s.fill}><T v="strong">{planName(sub)} · {modeName(sub.mode)}</T><T v="small">{sub.ridesLeft} rides left · {sub.autoRenew ? 'renews' : 'ends'} {fDate(sub.endDate)} · {inr(sub.perRidePaise)} a ride</T></View><T v="strong">Manage</T></Card></Pressable>
  </Screen>;
}
