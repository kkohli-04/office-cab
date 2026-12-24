import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, Label, Row, Screen, Sheet, T } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { fmtPhone, inr, modeName, planName } from '../../lib/format';
import { C } from '../../lib/theme';
import { fDate } from '../../lib/time';

const G = ({ children }) => <Card style={{ paddingVertical: 2 }}>{children}</Card>;
export default function Account() {
  const { me, sub, wallet, signOut } = useApp(); const [out, setOut] = useState(false);
  if (!me) return null;
  const go = p => () => router.push(p); const place = k => me.places.find(p => p.kind === k);
  return <Screen back={false} tab>
    <T v="h1" style={{ marginTop: 10 }}>{me.name}</T><T color={C.muted}>{fmtPhone(me.phone)}</T>
    <Label>Plan</Label><G>{sub ? <Row icon="repeat-outline" title={`${planName(sub)} · ${modeName(sub.mode)}`} sub={`${sub.autoRenew ? 'Renews' : 'Ends'} ${fDate(sub.endDate)}`} onPress={go('/manage-plan')} last /> : <Row icon="repeat-outline" title="No plan yet" sub="Set up your commute" onPress={() => router.navigate('/home')} last />}</G>
    <Label>Money</Label><G><Row icon="wallet-outline" title="Wallet" sub={inr(wallet?.balancePaise || 0)} onPress={go('/wallet')} /><Row icon="receipt-outline" title="Payments and receipts" onPress={go('/payments')} last /></G>
    <Label>Places</Label><G>{[['home', 'Home', 'home-outline'], ['work', 'Work', 'business-outline']].map(([k, l, i]) => <Row key={k} icon={i} title={l} sub={place(k)?.address || 'Not added'} last={k === 'work'} onPress={sub ? undefined : go(`/place?kind=${k}`)} />)}</G>
    {sub ? <T v="small" style={{ marginTop: 6 }}>Your addresses are fixed while this plan runs.</T> : null}
    <Label>Safety</Label><G><Row icon="shield-checkmark-outline" title="Emergency contact" sub={me.emergencyContact ? me.emergencyContact.name : 'Add someone we alert if you press SOS'} onPress={go('/contact')} last /></G>
    <Label>App</Label><G><Row icon="person-outline" title="Your details" onPress={go('/profile')} /><Row icon="notifications-outline" title="Notifications" onPress={go('/notifications')} /><Row icon="help-circle-outline" title="Help" onPress={go('/help')} /><Row icon="document-text-outline" title="Privacy and terms" onPress={go('/legal')} /><Row icon="trash-outline" title="Delete account" onPress={go('/delete-account')} last /></G>
    <Button kind="dangerText" title="Log out" onPress={() => setOut(true)} style={{ marginTop: 18 }} />
    <Sheet open={out} onClose={() => setOut(false)} title="Log out?"><T color={C.muted}>Your plan and rides stay as they are.</T><Button title="Log out" onPress={() => { setOut(false); signOut(); }} style={{ marginTop: 16 }} /><Button kind="text" title="Stay signed in" onPress={() => setOut(false)} /></Sheet>
  </Screen>;
}
