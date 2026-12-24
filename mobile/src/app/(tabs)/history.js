import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Card, Empty, LoadError, Loading, Row, Screen, T, s } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { inr, legName } from '../../lib/format';
import { STATUS } from '../../lib/plan';
import { C } from '../../lib/theme';
import { fDay, fTime } from '../../lib/time';

export default function History() {
  const { sub, wallet } = useApp(); const [list, setList] = useState(null); const [err, setErr] = useState(null);
  const load = useCallback(() => { api('GET', '/rides/history?limit=50').then(r => { setList(r); setErr(null); }, setErr); }, []);
  useFocusEffect(load);
  const stats = [[sub ? sub.ridesLeft : 0, 'Rides left in plan'], [inr(wallet?.balancePaise || 0), 'Wallet, never expires'], [wallet?.cashRefundsLeftThisMonth ?? 0, 'Cash refunds left this month']];
  return <Screen back={false} tab><T v="h1" style={{ marginTop: 10, marginBottom: 16 }}>History</T>
    <View style={{ flexDirection: 'row', gap: 8 }}>{stats.map(([a, b]) => <Card key={b} style={[s.fill, { padding: 12 }]}><T v="h3">{a}</T><T v="small" style={{ fontSize: 12 }}>{b}</T></Card>)}</View>
    <T v="label" style={{ marginTop: 26, marginBottom: 6 }}>Completed rides</T>
    {err && !list ? <LoadError error={err} retry={load} /> : !list ? <Loading /> : !list.length ? <Empty title="Nothing here yet" body="Your completed rides show here." />
      : list.map((r, i) => <Row key={r.id} last={i === list.length - 1} title={`${fDay(r.date)} · ${legName(r.direction)}`} sub={`Pickup ${fTime(r.pickupAt)} · ${r.mode === 'auto' ? 'Auto' : 'Cab'}`} right={<View style={{ alignItems: 'flex-end' }}><T v="strong" color={r.status === 'completed' ? C.fg : C.muted}>{STATUS[r.status]}</T><T v="small">{inr(r.pricePaise)}</T></View>} />)}
  </Screen>;
}
