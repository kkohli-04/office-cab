import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Toast } from '../components/ui';
import { AppProvider, useApp } from '../context/AppContext';
import { C } from '../lib/theme';

function Nav() {
  const { phase } = useApp();
  return <View style={{ flex: 1, backgroundColor: C.bg }}>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Screen name="index" options={{ animation: 'none' }} />
      <Stack.Screen name="legal" />
      <Stack.Protected guard={phase === 'out'}>
        <Stack.Screen name="intro" options={{ animation: 'fade' }} />
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        <Stack.Screen name="phone" />
      </Stack.Protected>
      <Stack.Protected guard={phase === 'out' || phase === 'in'}><Stack.Screen name="otp" /></Stack.Protected>
      <Stack.Protected guard={phase === 'profile'}><Stack.Screen name="setup" /></Stack.Protected>
      <Stack.Protected guard={phase === 'in'}>
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        {['place', 'schedule', 'plan', 'review', 'day', 'trip', 'pick-week', 'manage-plan', 'wallet', 'payments', 'receipt', 'profile', 'contact', 'notifications', 'help', 'chat', 'report', 'delete-account'].map(n => <Stack.Screen key={n} name={n} />)}
        <Stack.Screen name="done" options={{ gestureEnabled: false, animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
    <Toast />
  </View>;
}
export default function RootLayout() {
  return <SafeAreaProvider><AppProvider><StatusBar style="light" /><Nav /></AppProvider></SafeAreaProvider>;
}
