import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Card, Icon, Label, Row, Screen, T, s } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { C } from '../lib/theme';
import { useLoad } from '../lib/useLoad';

const FAQ = [
  ['Can I skip a day?', 'Yes. Skip a morning ride until 8 pm the day before, an evening ride until 3 hours before. The fare comes back to you: 2 a month to how you paid, the rest to your wallet.'],
  ['What if I\'m late?', 'The driver waits 5 minutes free. After that the ride counts as taken and the car leaves.'],
  ['What if you can\'t send a car?', 'If we can\'t send anything, that ride is refunded to how you paid.'],
  ['Can I change my time?', 'Yes. Change one evening from My rides, or all your times from Manage plan.'],
  ['Does the wallet expire?', 'No. It\'s used first for your next plan or extra rides.'],
  ['How do I cancel my plan?', 'Account, your plan, Cancel plan. Unused rides go to your wallet.']
];
const ST = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' };
export default function Help() {
  const { notify } = useApp(); const [open, setOpen] = useState(-1); const [, run] = useAction(); const tickets = useLoad('/support/tickets'); const hours = useLoad('/support');
  const call = () => run(async () => { await api('POST', '/support/call'); notify('We\'re calling you', 'Pick up to talk to support.'); }, 'Couldn\'t start the call');
  return <Screen title="Help">
    <Row icon="chatbubble-outline" title="Chat with us" onPress={() => router.push('/chat')} /><Row icon="call-outline" title="Ask for a call" sub={hours.data?.hours} onPress={call} /><Row icon="flag-outline" title="Report a problem" onPress={() => router.push('/report')} last />
    {tickets.data?.length ? <><Label>Your reports</Label>{tickets.data.map((t, i) => <Row key={t.id} title={t.type} sub={t.ticketNo} right={<T v="small">{ST[t.status] || t.status}</T>} last={i === tickets.data.length - 1} />)}</> : null}
    <Label>Common questions</Label><Card style={{ paddingVertical: 4 }}>{FAQ.map(([q, a], i) => <Pressable key={q} onPress={() => setOpen(open === i ? -1 : i)} accessibilityRole="button" accessibilityState={{ expanded: open === i }} style={{ paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: C.s2 }}><View style={s.between}><T v="strong" style={s.fill}>{q}</T><Icon name={open === i ? 'chevron-up' : 'chevron-down'} size={17} color={C.muted} /></View>{open === i ? <T color={C.muted} style={{ marginTop: 6 }}>{a}</T> : null}</Pressable>)}</Card>
  </Screen>;
}
