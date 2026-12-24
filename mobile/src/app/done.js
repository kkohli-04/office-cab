import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Card, Icon, Loading, RouteLine, Screen, T } from '../components/ui';
import { useApp } from '../context/AppContext';
import { inr, modeName, planName } from '../lib/format';
import { nextRide } from '../lib/plan';
import { C } from '../lib/theme';
import { fMin, fTime, relDay } from '../lib/time';

export default function Done() {
  const { sub, rides, offline } = useApp(); const r = nextRide(rides);
  const leave = () => router.dismissTo('/rides');
  return <Screen back={false} foot={<Button title="See my rides" onPress={leave} />}>
    <View style={{ alignItems: 'center', marginTop: 60, marginBottom: 28 }}><View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.fg, alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}><Icon name="checkmark" size={38} color={C.ink} /></View>
      <T v="h2" center>Your {sub && sub.planLength === 'month' ? 'month' : 'plan'} is booked</T>{sub ? <T color={C.muted}>{planName(sub)} · {modeName(sub.mode)} · {inr(sub.totalPaise)}</T> : null}</View>
    {r ? <Card><T v="label" style={{ marginBottom: 8 }}>First ride · {relDay(r.date)}</T><RouteLine mode={sub.mode} left={fTime(r.pickupAt)} leftSub="Pickup" right={fMin(r.dropMin)} rightSub={r.direction === 'am' ? 'At work' : 'At home'} /></Card> : offline ? <T color={C.muted} center>Your rides will show once you&apos;re back online.</T> : <Loading />}
    <T v="small" center style={{ marginTop: 22 }}>Driver and car details by 9:30 pm the night before. Skip a morning ride by 8 pm the night before.</T>
  </Screen>;
}
