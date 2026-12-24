import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { Button, Screen, T } from '../components/ui';
import { useApp } from '../context/AppContext';
import { C } from '../lib/theme';

/* Splash, and the one place that decides where each kind of visitor starts. */
export default function Index() {
  const { phase, introSeen, start, signOut } = useApp();
  if (phase === 'out') return <Redirect href={introSeen ? '/welcome' : '/intro'} />;
  if (phase === 'profile') return <Redirect href="/setup" />;
  if (phase === 'in') return <Redirect href="/home" />;
  return <Screen back={false} scroll={false}>
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <T style={{ fontSize: 46, lineHeight: 54, fontWeight: '800', letterSpacing: -2 }}>bloop<T style={{ color: '#FFD23F', fontSize: 46, lineHeight: 54, fontWeight: '800' }}>.</T></T>
      <T color={C.muted} center>{phase === 'offline' ? 'Can\'t reach Bloop. Check your internet and try again.' : 'Your commute, booked for the month.'}</T>
      {phase === 'offline' ? <View style={{ alignSelf: 'stretch', marginTop: 24 }}><Button title="Try again" onPress={start} /><Button kind="text" title="Sign out" onPress={signOut} /></View> : <ActivityIndicator color={C.muted} style={{ marginTop: 28 }} />}
    </View>
  </Screen>;
}
