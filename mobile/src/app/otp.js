import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Button, Screen, T } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { fmtPhone } from '../lib/format';
import { requestCode } from '../lib/otp';
import { C } from '../lib/theme';

export default function Otp() {
  const { auth, setAuth, notify, setToast, signIn, refresh } = useApp();
  const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [now, setNow] = useState(Date.now()); const [busy, run] = useAction(); const input = useRef(null);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  if (!auth.phone) return <Redirect href="/" />;
  const change = auth.purpose === 'change_phone';
  const wait = Math.max(0, Math.ceil(((auth.sentAt || 0) + 30000 - now) / 1000)); const locked = auth.lockedUntil > now;

  const verify = c => run(async () => {
    try {
      const r = await api('POST', '/auth/verify', { challengeId: auth.challengeId, code: c });
      if (change) { await refresh(); setAuth({}); notify('Number changed', `You'll sign in with ${fmtPhone(r.phone)} from now on.`); router.dismissTo('/profile'); return; }
      setToast(null); await signIn(r.token); router.replace('/');
    } catch (e) {
      setCode('');
      if (e.code === 'OTP_INVALID') { const n = e.details?.triesLeft; setErr(`That code isn't right.${n ? ` ${n} ${n === 1 ? 'try' : 'tries'} left.` : ''}`); setTimeout(() => input.current?.focus(), 50); }
      else if (e.code === 'PHONE_LOCKED') setAuth({ ...auth, lockedUntil: Date.parse(e.details?.lockedUntil) || Date.now() + 15 * 60000 });
      else if (e.code === 'OTP_EXPIRED') setErr('That code has expired. Get a new one.');
      else throw e;
    }
  }, 'Couldn\'t check the code');
  const type = t => { const c = t.replace(/\D/g, '').slice(0, 6); setCode(c); setErr(''); if (c.length === 6) verify(c); };
  const resend = () => run(async () => { await requestCode({ phone: auth.phone, purpose: auth.purpose, setAuth, notify }); setCode(''); setErr(''); }, 'Couldn\'t send the code');

  if (locked) return <Screen><T v="h1">Too many wrong codes</T><T color={C.muted} style={{ marginTop: 8 }}>{fmtPhone(auth.phone)} is locked for your safety. Try again in {Math.ceil((auth.lockedUntil - now) / 60000)} min.</T></Screen>;
  return <Screen>
    <T v="h1">Enter the code</T><T color={C.muted} style={{ marginTop: 6 }}>Sent to {fmtPhone(auth.phone)}</T>
    <Pressable onPress={() => input.current?.focus()} style={{ flexDirection: 'row', gap: 8, marginTop: 26 }}>
      {[0, 1, 2, 3, 4, 5].map(i => <View key={i} style={{ flex: 1, height: 58, borderRadius: 12, backgroundColor: C.s2, borderWidth: 1.5, borderColor: err ? C.bad : i === code.length ? C.fg : C.s2, alignItems: 'center', justifyContent: 'center' }}><T v="h2">{code[i] || ''}</T></View>)}
      <TextInput ref={input} value={code} onChangeText={type} editable={!busy} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" autoFocus maxLength={6} accessibilityLabel="6-digit code" caretHidden style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.02, fontSize: 16 }} />
    </Pressable>
    {err ? <T color={C.badText} style={{ marginTop: 14 }}>{err}</T> : null}
    <Button kind="text" busy={busy} disabled={wait > 0} title={wait ? `Send again in ${wait} s` : 'Send a new code'} onPress={resend} style={{ marginTop: 16 }} />
  </Screen>;
}
