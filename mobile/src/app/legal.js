import { useState } from 'react';
import { View } from 'react-native';
import { Note, Screen, Segment, T } from '../components/ui';
import { C } from '../lib/theme';

/* Same draft text as the web app. */
const TEXT = {
  terms: [['The service', 'Bloop Commute runs scheduled rides between your home and office on the days and times you set, with our own drivers and vehicles.'], ['Plans and payment', 'Plans are paid in advance online. There is no surge pricing. Plans renew automatically if you leave renewal on; we remind you 3 days before.'], ['Skips and refunds', 'Skipped rides before the cut-off come back as 2 cash refunds a month and the rest as wallet credit. Wallet credit doesn\'t expire.'], ['Waiting and no-shows', 'Drivers wait 5 minutes free. A ride you miss after that counts as taken.'], ['Conduct and safety', 'Rides start only with your PIN. SOS alerts our team and your emergency contact.']],
  privacy: [['What we collect', 'Your name, mobile number, optional email, home and office addresses, ride times, payments, and your location during a ride.'], ['Why', 'To plan cars, send your driver to the right place, keep you safe and send receipts.'], ['Who sees it', 'Your driver sees your first name and pickup point. Your number is masked. Your emergency contact gets your live trip only if you press SOS.'], ['Payments', 'Card and UPI details are handled by our payment partner. We never store card numbers.'], ['Your choices', 'Ask support for a copy of your data, or delete your account from Account.']]
};
export default function Legal() {
  const [tab, setTab] = useState('terms');
  return <Screen title="Terms and privacy"><Segment options={[['terms', 'Terms'], ['privacy', 'Privacy']]} value={tab} onChange={setTab} /><Note>Draft for review. Final text comes from legal.</Note>{TEXT[tab].map(([h, p]) => <View key={h} style={{ marginTop: 20 }}><T v="h3">{h}</T><T color={C.muted} style={{ marginTop: 4 }}>{p}</T></View>)}</Screen>;
}
