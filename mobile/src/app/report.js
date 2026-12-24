import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, Field, Label, Screen, goBack, s } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';

const TYPES = ['Driver was late', 'Driver didn\'t come', 'Driver behaviour', 'Car condition', 'Charged wrongly', 'Lost an item', 'App problem', 'Something else'];
export default function Report() {
  const { rideId } = useLocalSearchParams(); const { notify } = useApp(); const [busy, run] = useAction(); const [type, setType] = useState(null); const [text, setText] = useState('');
  const send = () => run(async () => { const t = await api('POST', '/support/tickets', { type, description: text.trim(), ...(rideId ? { rideId } : {}) }); notify('Report sent', `${t.ticketNo}. We'll reply in chat.`); goBack(); }, 'Couldn\'t send the report');
  return <Screen title="Report a problem" foot={<Button title="Send report" onPress={send} busy={busy} disabled={!type || text.trim().length < 10} />}>
    <Label style={{ marginTop: 6 }}>What went wrong?</Label><View style={s.wrap}>{TYPES.map(t => <Chip key={t} title={t} on={t === type} onPress={() => setType(t)} />)}</View>
    <Field label="Tell us more (at least 10 letters)" value={text} onChangeText={setText} multiline maxLength={600} style={{ marginTop: 22 }} />
  </Screen>;
}
