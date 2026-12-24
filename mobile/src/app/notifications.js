import { useState } from 'react';
import { Note, Screen, Toggle } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';

const LIST = [['notifyReminder', 'Evening reminder', 'Before the 8 pm skip cut-off'], ['notifyWeekly', 'Weekly summary', 'Your rides for the week'], ['notifyOffers', 'Offers', 'Now and then']];
export default function Notifications() {
  const { me, refresh } = useApp(); const [, run] = useAction(); const [p, setP] = useState(me.preferences);
  const flip = k => run(async () => { const was = p; setP({ ...p, [k]: !p[k] }); try { await api('PUT', '/me/preferences', { [k]: !was[k] }); refresh().catch(() => {}); } catch (e) { setP(was); throw e; } }, 'Couldn\'t save');
  return <Screen title="Notifications">{LIST.map(([k, t, d], i) => <Toggle key={k} title={t} sub={d} on={p[k]} onPress={() => flip(k)} last={i === 2} />)}<Note>Ride alerts (driver assigned, on the way, arrived) always come by SMS.</Note></Screen>;
}
