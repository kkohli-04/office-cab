import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Empty, Icon, Screen, T, s } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { LIVE, STATUS, nextRide, pickableWeek, planWeeks, ridesOn, weekDates } from '../../lib/plan';
import { C } from '../../lib/theme';
import { DOW, addDays, fDate, fDay, fTime, today, weekday } from '../../lib/time';
import { OfflineNote, usePull } from './home';

export default function Rides() {
  const { sub, rides } = useApp(); const [wk, setWk] = useState(0); const pull = usePull();
  if (!sub) return <Screen back={false} tab refreshControl={pull}><T v="h1" style={{ marginTop: 10 }}>My rides</T><Empty title="No rides yet" body="Set up your commute once and your rides show up here." action="Set up my week" onPress={() => router.navigate('/home')} /></Screen>;
  const weeks = planWeeks(sub); const i = Math.min(wk, weeks.length - 1); const mon = weeks[i]; const next = nextRide(rides);
  const arrow = (d, name, label) => { const off = i + d < 0 || i + d >= weeks.length; return <Pressable disabled={off} onPress={() => setWk(i + d)} accessibilityRole="button" accessibilityLabel={label} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1 }}><Icon name={name} size={18} /></Pressable>; };
  return <Screen back={false} tab refreshControl={pull}><OfflineNote />
    <T v="h1" style={{ marginTop: 10, marginBottom: 16 }}>My rides</T>
    <View style={s.between}><View><T v="label">{sub.pattern === 'hybrid' ? 'Your week' : `Week ${i + 1} of ${weeks.length}`}</T><T v="h3">{fDate(mon)} – {fDate(addDays(mon, 5))}</T></View><View style={{ flexDirection: 'row', gap: 8 }}>{arrow(-1, 'chevron-back', 'Previous week')}{arrow(1, 'chevron-forward', 'Next week')}</View></View>
    {sub.pattern === 'hybrid' && pickableWeek(sub) ? <Button kind="soft" title="Pick next week's days" onPress={() => router.push('/pick-week')} style={{ marginTop: 14 }} /> : null}
    <View style={{ gap: 7, marginTop: 14 }}>{weekDates(mon).map(date => {
      const list = ridesOn(rides, date).filter(r => r.status !== 'cancelled'); const isNext = next?.date === date; const past = date < today();
      const off = !list.length; const text = date < sub.startDate ? `Plan starts ${fDate(sub.startDate)}` : date >= sub.endDate ? (sub.autoRenew ? `Plan renews ${fDate(sub.endDate)}` : `Plan ended ${fDate(addDays(sub.endDate, -1))}`) : 'Not an office day';
      const st = [...new Set(list.map(r => STATUS[r.status]))]; const label = off ? '' : isNext ? 'Next' : st.length === 1 ? st[0] : '';
      return <Pressable key={date} onPress={() => router.push({ pathname: '/day', params: { date } })} accessibilityRole="button" accessibilityLabel={`${fDay(date)}. ${off ? text : list.map(r => `${r.direction === 'am' ? 'Morning' : 'Evening'} ${LIVE.includes(r.status) ? fTime(r.pickupAt) : STATUS[r.status]}`).join(', ')}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 11, minHeight: 62, borderRadius: 16, backgroundColor: off ? C.bg : C.s1, borderWidth: 1.5, borderColor: isNext ? C.fg : off ? C.line : C.s1, opacity: past && !isNext ? 0.6 : 1 }}>
        <View style={{ width: 38, alignItems: 'center' }}><T v="label" style={{ fontSize: 11 }}>{DOW[weekday(date)]}</T><T v="h3" color={off ? C.faint : C.fg}>{+date.slice(8)}</T></View>
        <View style={[s.fill, s.wrap]}>{off ? <T v="small">{text}</T> : list.map(r => <View key={r.id} style={{ flexDirection: 'row', gap: 5, alignItems: 'center', backgroundColor: C.s2, borderRadius: 14, paddingHorizontal: 9, height: 29 }}><Icon name={r.direction === 'am' ? 'sunny-outline' : 'moon-outline'} size={13} color={C.muted} /><T v="small" color={LIVE.includes(r.status) ? C.fg : C.muted}>{LIVE.includes(r.status) ? fTime(r.pickupAt) : STATUS[r.status]}</T></View>)}</View>
        {label ? <T v="small" style={{ maxWidth: 72, textAlign: 'right' }}>{label}</T> : null}</Pressable>;
    })}</View>
  </Screen>;
}
