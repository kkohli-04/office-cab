import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Field, Screen, T, goBack } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { fmtPhone, validEmail, validPhone } from '../lib/format';
import { requestCode } from '../lib/otp';
import { C } from '../lib/theme';

export default function Profile() {
  const { me, refresh, notify, setAuth } = useApp(); const [busy, run] = useAction(); const [name, setName] = useState(me.name || ''); const [email, setEmail] = useState(me.email || ''); const [phone, setPhone] = useState(''); const [err, setErr] = useState({});
  const save = () => { const e = { name: name.trim().length < 2 && 'Enter your name.', email: !!email.trim() && !validEmail(email.trim()) && 'Check this email.' }; setErr(e); if (e.name || e.email) return; run(async () => { await api('PATCH', '/me', { name: name.trim(), email: email.trim() || null }); await refresh().catch(() => {}); notify('Saved', 'Your details are updated.'); goBack(); }, 'Couldn\'t save'); };
  const change = () => { if (!validPhone(phone)) return setErr({ phone: 'Enter a 10-digit Indian mobile number.' }); return run(async () => { if (await requestCode({ phone, purpose: 'change_phone', setAuth, notify })) router.push('/otp'); }, 'Couldn\'t change your number'); };
  return <Screen title="Your details" foot={<Button title="Save" onPress={save} busy={busy} />}>
    <Field label="Name" value={name} onChangeText={setName} maxLength={40} error={err.name} /><Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" error={err.email} />
    <T v="label" style={{ marginTop: 30 }}>Mobile number</T><T color={C.muted} style={{ marginTop: 6 }}>You sign in with {fmtPhone(me.phone)}.</T>
    <Field label="New number" prefix="+91" value={phone} onChangeText={t => setPhone(t.replace(/\D/g, '').slice(-10))} keyboardType="number-pad" error={err.phone} /><Button kind="soft" title="Change number" onPress={change} disabled={busy || !phone} style={{ marginTop: 12 }} />
  </Screen>;
}
