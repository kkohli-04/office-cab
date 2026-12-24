import { router } from 'expo-router';
import { Empty, LoadError, Loading, Row, Screen, T } from '../components/ui';
import { inr } from '../lib/format';
import { dateOf, fDate } from '../lib/time';
import { useLoad } from '../lib/useLoad';

export default function Payments() {
  const { data, error, load } = useLoad('/payments?limit=50');
  return <Screen title="Payments">{error ? <LoadError error={error} retry={load} /> : !data ? <Loading /> : !data.length ? <Empty title="No payments yet" body="Receipts for your plans and extra rides show here." />
    : data.map((p, i) => <Row key={p.id} title={p.description} sub={`${fDate(dateOf(Date.parse(p.paidAt || p.createdAt)))} · ${p.receiptNo}`} right={<T v="strong">{inr(p.amountPaise + p.walletPaise)}</T>} onPress={() => router.push({ pathname: '/receipt', params: { id: p.id } })} last={i === data.length - 1} />)}</Screen>;
}
