import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Field, Screen, T } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { requestCode } from '../lib/otp';
import { validPhone } from '../lib/format';
import { C } from '../lib/theme';

export default function Phone() {
  const { auth, setAuth, notify } = useApp(); const [phone, setPhone] = useState(auth.phone || ''); const [err, setErr] = useState(''); const [busy, run] = useAction();
  const send = () => {
    if (!validPhone(phone)) return setErr('Enter a 10-digit Indian mobile number.');
    return run(async () => { if (await requestCode({ phone, purpose: 'login', setAuth, notify })) router.push('/otp'); }, 'Couldn\'t send the code');
  };
  return <Screen foot={<Button title="Send code" onPress={send} busy={busy} />}>
    <T v="h1">What&apos;s your number?</T><T color={C.muted} style={{ marginTop: 6 }}>We&apos;ll text you a 6-digit code.</T>
    <Field label="Mobile number" prefix="+91" value={phone} onChangeText={t => { setPhone(t.replace(/\D/g, '').slice(-10)); setErr(''); }} error={err} keyboardType="number-pad" maxLength={14} autoComplete="tel" autoFocus onSubmitEditing={send} placeholder="10 digits" style={{ marginTop: 24 }} />
  </Screen>;
}
