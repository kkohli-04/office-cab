import { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, Field, Screen, T, goBack, s } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { validPhone } from '../lib/format';
import { C } from '../lib/theme';

export default function Contact() {
  const { me, refresh, notify } = useApp(); const old = me.emergencyContact; const [busy, run] = useAction();
  const [name, setName] = useState(old?.name || ''); const [phone, setPhone] = useState(old?.phone || ''); const [rel, setRel] = useState(old?.relation || null); const [err, setErr] = useState({});
  const save = () => { const e = { name: name.trim().length < 2 && 'Enter their name.', phone: !validPhone(phone) ? 'Enter a 10-digit Indian mobile number.' : phone === me.phone && 'This is your own number.' }; setErr(e); if (e.name || e.phone) return;
    run(async () => { await api('PUT', '/me/emergency-contact', { name: name.trim(), phone, ...(rel ? { relation: rel } : {}) }); await refresh().catch(() => {}); notify('Contact saved', `We text ${name.trim()} only if you press SOS.`); goBack(); }, 'Couldn\'t save the contact'); };
  const remove = () => run(async () => { await api('DELETE', '/me/emergency-contact'); await refresh().catch(() => {}); notify('Contact removed', 'SOS will alert our safety team only.'); goBack(); });
  return <Screen title="Emergency contact" foot={<><Button title="Save" onPress={save} busy={busy} />{old ? <Button kind="dangerText" title="Remove contact" onPress={remove} disabled={busy} /> : null}</>}>
    <T color={C.muted}>We text this person if you press SOS during a ride.</T>
    <Field label="Their name" value={name} onChangeText={setName} maxLength={40} error={err.name} /><Field label="Their mobile number" prefix="+91" value={phone} onChangeText={t => setPhone(t.replace(/\D/g, '').slice(-10))} keyboardType="number-pad" error={err.phone} />
    <View style={[s.wrap, { marginTop: 18 }]}>{['Parent', 'Partner', 'Sibling', 'Friend', 'Other'].map(r => <Chip key={r} title={r} on={rel === r} onPress={() => setRel(r)} />)}</View>
  </Screen>;
}
