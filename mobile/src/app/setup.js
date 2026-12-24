import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Field, Icon, Screen, T } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { validEmail } from '../lib/format';
import { C } from '../lib/theme';

export default function Setup() {
  const { me, profileDone, signOut } = useApp(); const [busy, run] = useAction();
  const [name, setName] = useState(me?.name || ''); const [email, setEmail] = useState(me?.email || ''); const [agree, setAgree] = useState(false); const [tried, setTried] = useState(false);
  const bad = { name: name.trim().length < 2 && 'Enter your name.', email: !!email.trim() && !validEmail(email.trim()) && 'Check this email.', agree: !agree };
  const save = () => { setTried(true); if (bad.name || bad.email || bad.agree) return; run(async () => { await api('PATCH', '/me', { name: name.trim(), email: email.trim() || null, acceptTerms: true }); await profileDone(); router.replace('/'); }, 'Couldn\'t save your details'); };
  return <Screen back={false} foot={<><Button title="Continue" onPress={save} busy={busy} /><Button kind="text" title="Use another number" onPress={signOut} disabled={busy} /></>}>
    <T v="h1" style={{ marginTop: 20 }}>Tell us who&apos;s riding</T><T color={C.muted} style={{ marginTop: 6 }}>Your driver sees only your first name.</T>
    <Field label="Your name" value={name} onChangeText={setName} maxLength={40} autoComplete="name" error={tried && bad.name} style={{ marginTop: 22 }} />
    <Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="For receipts" error={tried && bad.email} />
    <Pressable onPress={() => setAgree(!agree)} accessibilityRole="checkbox" accessibilityState={{ checked: agree }} style={{ flexDirection: 'row', gap: 12, marginTop: 24, alignItems: 'center' }}>
      <Icon name={agree ? 'checkbox' : 'square-outline'} size={24} color={tried && !agree ? C.bad : C.fg} /><View style={{ flex: 1 }}><T>I agree to the terms and privacy policy.</T></View></Pressable>
    <Button kind="text" title="Read the terms" onPress={() => router.push('/legal')} style={{ alignSelf: 'flex-start', paddingHorizontal: 0, marginLeft: 36 }} />
  </Screen>;
}
