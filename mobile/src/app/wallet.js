import { Empty, Label, Row, Screen, T } from '../components/ui';
import { useApp } from '../context/AppContext';
import { inr } from '../lib/format';
import { C } from '../lib/theme';
import { dateOf, fDate } from '../lib/time';

export default function Wallet() {
  const { wallet } = useApp(); const list = wallet?.transactions || [];
  return <Screen title="Wallet"><T v="big">{inr(wallet?.balancePaise || 0)}</T><T color={C.muted}>Never expires. Used first for your next plan and extra rides.</T><Label>Activity</Label>
    {list.length ? list.map((t, i) => <Row key={t.id} title={t.description} sub={fDate(dateOf(Date.parse(t.at)))} last={i === list.length - 1} right={<T v="strong" color={t.amountPaise > 0 ? C.good : C.fg}>{t.amountPaise > 0 ? '+' : ''}{inr(t.amountPaise)}</T>} />) : <Empty title="Nothing yet" body="Refunds for skipped rides show here." />}</Screen>;
}
