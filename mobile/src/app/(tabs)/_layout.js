import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/ui';
import { C } from '../../lib/theme';

const icon = name => function TabIcon({ color }) { return <Icon name={name} color={color} size={23} />; };
export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();
  return <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg }, tabBarActiveTintColor: C.fg, tabBarInactiveTintColor: C.faint, tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.line, height: 62 + bottom, paddingTop: 6, paddingBottom: 6 + bottom }, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' } }}>
    <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: icon('home-outline') }} />
    <Tabs.Screen name="rides" options={{ title: 'Rides', tabBarIcon: icon('list-outline') }} />
    <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: icon('calendar-outline') }} />
    <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person-outline') }} />
  </Tabs>;
}
