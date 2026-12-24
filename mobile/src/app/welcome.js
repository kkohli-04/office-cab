import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Icon, RouteLine, Screen, T, Card, s } from '../components/ui';
import { useApp } from '../context/AppContext';
import { C } from '../lib/theme';

export default function Welcome() {
  const { setAuth } = useApp();
  return <Screen back={false} scroll={false} foot={<>
    <Button title="Continue with phone" onPress={() => { setAuth({}); router.push('/phone'); }} />
    <T v="small" center>By continuing you agree to our <T v="small" color={C.fg} onPress={() => router.push('/legal')} accessibilityRole="link">Terms and Privacy policy</T>.</T></>}>
    <View style={[s.fill, { justifyContent: 'center', padding: 20 }]}>
      <Card><RouteLine left="8:05 am" leftSub="Pickup · Home" right="9:30 am" rightSub="At work" at={0.35} /></Card>
      <T v="h1" style={{ marginTop: 34 }}>Your whole month of commutes, booked in one go.</T>
      <View style={[s.wrap, { marginTop: 14, gap: 16 }]}>{[['pricetag-outline', 'One price, no surge'], ['time-outline', 'Same pickup daily']].map(([i, t]) => <View key={t} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name={i} size={15} color={C.muted} /><T v="small">{t}</T></View>)}</View>
    </View>
  </Screen>;
}
