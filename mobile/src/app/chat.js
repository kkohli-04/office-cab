import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Empty, Icon, Screen, T, s } from '../components/ui';
import { useApp } from '../context/AppContext';
import { api, isNet } from '../lib/api';
import { uid } from '../lib/format';
import { C } from '../lib/theme';

export default function Chat() {
  const { rideId } = useLocalSearchParams(); const { rides, notify } = useApp(); const [list, setList] = useState(null); const [mine, setMine] = useState([]); const [text, setText] = useState(''); const box = useRef(null);
  const driver = rideId && rides.find(r => r.id === rideId)?.driver; const q = rideId ? `channel=driver&rideId=${rideId}` : 'channel=support';
  const load = useCallback(() => api('GET', `/messages?${q}&limit=100`).then(r => { setList(r); setMine(m => m.filter(x => !r.some(y => y.clientMsgId === x.clientMsgId))); }, () => {}), [q]);
  useEffect(() => { load(); const id = setInterval(() => { if (AppState.currentState !== 'background') load(); }, 10000); return () => clearInterval(id); }, [load]);
  /* The same clientMsgId is used for a retry, so a message can't be sent twice. */
  const send = async m => {
    setMine(l => [...l.filter(x => x.clientMsgId !== m.clientMsgId), { ...m, failed: false }]);
    try { await api('POST', '/messages', { channel: rideId ? 'driver' : 'support', ...(rideId ? { rideId } : {}), body: m.body, clientMsgId: m.clientMsgId }); await load(); }
    catch (e) { setMine(l => l.map(x => (x.clientMsgId === m.clientMsgId ? { ...x, failed: true } : x))); if (!isNet(e)) notify('Message not sent', e.message); }
  };
  const go = () => { const body = text.trim(); if (!body) return; setText(''); send({ clientMsgId: `m-${uid()}`, body, sender: 'rider' }); };
  const all = [...(list || []), ...mine];
  return <Screen title={rideId ? driver?.name || 'Driver' : 'Support'} scroll={false} foot={<View style={{ flexDirection: 'row', gap: 8 }}>
    <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={C.faint} accessibilityLabel="Message" maxLength={300} onSubmitEditing={go} returnKeyType="send" style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: C.s2, color: C.fg, paddingHorizontal: 18, fontSize: 16 }} />
    <Pressable onPress={go} disabled={!text.trim()} accessibilityRole="button" accessibilityLabel="Send" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: text.trim() ? C.fg : C.s2, alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow-up" color={text.trim() ? C.ink : C.faint} /></Pressable></View>}>
    <ScrollView ref={box} style={s.fill} contentContainerStyle={{ padding: 18, gap: 8 }} onContentSizeChange={() => box.current?.scrollToEnd({ animated: false })} keyboardShouldPersistTaps="handled">
      {list && !all.length ? <Empty title={rideId ? 'Message your driver' : 'How can we help?'} body={rideId ? 'They see your message, not your number.' : 'We reply here.'} /> : null}
      {all.map(m => { const me = m.sender === 'rider'; return m.sender === 'system' ? <T key={m.id} v="small" center>{m.body}</T> : <Pressable key={m.id || m.clientMsgId} disabled={!m.failed} onPress={() => send(m)} style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '82%', backgroundColor: me ? C.fg : C.s2, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, opacity: m.id ? 1 : 0.7 }}><T color={me ? C.ink : C.fg}>{m.body}</T>{m.failed ? <T v="small" color={C.ink} style={{ fontWeight: '600' }}>Not sent. Tap to try again.</T> : null}</Pressable>; })}
    </ScrollView></Screen>;
}
