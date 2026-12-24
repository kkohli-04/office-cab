import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Icon, Screen, T, s } from '../components/ui';
import { useApp } from '../context/AppContext';
import { C } from '../lib/theme';

const STEPS = [
  ['calendar-outline', 'Set your commute once', 'Home, office, days and time. One pass for the month.'],
  ['car-sport-outline', 'Your cab comes to you', 'Same time every morning. No booking, no waiting.'],
  ['pricetag-outline', 'No haggling. No chik-chik.', 'One fixed price. No surge, no cancellations.'],
  ['business-outline', 'Reach work relaxed', 'And back home in the evening. Every day.']
];
export default function Intro() {
  const { seeIntro } = useApp(); const [i, setI] = useState(0);
  const last = i === STEPS.length - 1; const [icon, title, body] = STEPS[i];
  const finish = () => { seeIntro(); router.replace('/welcome'); };
  return <Screen back={false} scroll={false} foot={<>
    <View style={{ flexDirection: 'row', justifyContent: 'center' }}>{STEPS.map((x, k) => <Pressable key={x[1]} onPress={() => setI(k)} accessibilityRole="button" accessibilityLabel={`Step ${k + 1} of ${STEPS.length}`} style={{ padding: 10 }}><View style={{ width: k === i ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: k === i ? C.fg : C.s3 }} /></Pressable>)}</View>
    <Button title={last ? 'Get started' : 'Next'} onPress={() => (last ? finish() : setI(i + 1))} /></>}>
    <Button kind="text" title="Skip" onPress={finish} style={{ alignSelf: 'flex-end' }} />
    <View style={[s.fill, { alignItems: 'center', justifyContent: 'center' }]}><View style={{ width: 180, height: 180, borderRadius: 90, backgroundColor: C.s1, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={84} /></View></View>
    <View style={{ paddingHorizontal: 24, paddingBottom: 18, minHeight: 110 }}><T v="h2">{title}</T><T color={C.muted} style={{ marginTop: 6 }}>{body}</T></View>
  </Screen>;
}
