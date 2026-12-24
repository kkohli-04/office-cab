import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Chip, Icon, Note, Screen, Segment, Sheet, T, goBack, s } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { draftDays, slotsOf } from '../lib/plan';
import { C } from '../lib/theme';
import { DOW, FULLDAY, WEEK, fDate, fMin } from '../lib/time';
import { useRoute } from './(tabs)/home';

const RANGE = { am: [300, 720], pm: [840, 1425] }, USUAL = { am: 570, pm: 1110 };
const QUICK = { am: [480, 510, 540, 570, 600, 630, 660], pm: [1020, 1050, 1080, 1110, 1140, 1170, 1200] };

/* Same screen for a new plan (days and times) and for changing the times of a running plan (days fixed). */
export default function Schedule() {
  const edit = useLocalSearchParams().edit === '1'; const { sub, draft, setDraft, refresh, notify } = useApp(); const route = useRoute(); const [busy, run] = useAction();
  const [own, setOwn] = useState(() => { const o = { am: {}, pm: {} }; (sub?.slots || []).forEach(x => { o[x.direction][x.weekday] = x.timeMin; }); return o; });
  const [open, setOpen] = useState(null);
  if (edit ? !sub : sub || !route.from || !route.to) return <Redirect href="/home" />;
  const v = edit ? { ...own, pattern: sub.pattern, minDays: sub.minDays } : draft; const hybrid = v.pattern === 'hybrid';
  const write = x => (edit ? setOwn({ am: x.am, pm: x.pm }) : setDraft({ ...draft, ...x, startDate: null }));
  const days = draftDays(v); const rides = Object.keys(v.am).length + Object.keys(v.pm).length;
  const msg = !rides ? 'Pick at least one ride.' : hybrid ? (days.length !== v.minDays ? `Your plan is ${v.minDays} office days. ${days.length} picked.` : '') : days.length < 3 ? 'Pick at least 3 days, or choose Hybrid.' : '';

  const tap = (d, leg) => {
    const mine = v[leg], on = mine[d] !== undefined; const others = Object.keys(v[leg === 'am' ? 'pm' : 'am']).map(Number);
    let list = [d];
    if (!edit && !Object.keys(mine).length) { const base = others.length ? others : [1, 2, 3, 4, 5]; list = [...new Set([d, ...base])]; if (hybrid && !others.length) list = list.slice(0, v.minDays); }
    setOpen({ d, leg, on, t: on ? mine[d] : Object.values(mine)[0] ?? USUAL[leg], list });
  };
  const save = () => { const next = { ...v[open.leg] }; open.list.forEach(d => { next[d] = open.t; }); write({ ...v, [open.leg]: next }); setOpen(null); };
  const remove = () => { const next = { ...v[open.leg] }; delete next[open.d]; write({ ...v, [open.leg]: next }); setOpen(null); };
  const done = () => { if (!edit) return router.push('/plan'); return run(async () => { const r = await api('PUT', '/subscriptions/current/schedule', { slots: slotsOf(own) }); await refresh().catch(() => {}); notify('Times changed', `Your new times start ${fDate(r.effectiveFrom)}.`); goBack(); }, 'Couldn\'t change your times'); };
  const step = n => setOpen({ ...open, t: Math.min(RANGE[open.leg][1], Math.max(RANGE[open.leg][0], open.t + n)) });
  const flip = d => setOpen({ ...open, list: open.list.includes(d) ? open.list.filter(x => x !== d) : [...open.list, d] });

  return <Screen title={edit ? 'Change times' : ''} foot={<Button title={edit ? 'Save' : 'Next'} onPress={done} disabled={!!msg} busy={busy} />}>
    <T v="h1">{edit ? 'Your ride times' : 'Your weekly rides'}</T>
    <T color={C.muted} style={{ marginTop: 6 }}>{edit ? 'New times apply to all rides from the next open day. Days stay the same.' : 'Tap a slot to set its time.'}</T>
    <View style={{ backgroundColor: C.s1, borderRadius: 18, padding: 12, marginTop: 18, gap: 7 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}><T v="label" style={{ width: 44, fontSize: 11 }}>Day</T><T v="label" style={[s.fill, { fontSize: 11 }]}>Reach work</T><T v="label" style={[s.fill, { fontSize: 11 }]}>Leave work</T></View>
      {WEEK.map(d => <View key={d} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T v="strong" color={C.muted} style={{ width: 44 }}>{DOW[d]}</T>
        {['am', 'pm'].map(leg => { const t = v[leg][d]; const on = t !== undefined; const off = edit && !on; return <Pressable key={leg} disabled={off} onPress={() => tap(d, leg)} accessibilityRole="button" accessibilityLabel={`${FULLDAY[d]}, ${leg === 'am' ? 'reach work' : 'leave work'}, ${on ? fMin(t) : 'not set'}`} style={{ flex: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.s3 : 'transparent', borderWidth: 1, borderColor: on ? C.s3 : C.s2 }}>{on ? <T v="strong">{fMin(t)}</T> : off ? <T color={C.faint}>–</T> : <Icon name="add" color={C.faint} />}</Pressable>; })}</View>)}
    </View>
    <T center style={{ marginTop: 14 }}><T v="strong">{rides}</T> rides a week</T>
    {!edit ? <><View style={{ marginTop: 16 }}><Segment options={[['daily', 'Daily office'], ['hybrid', 'Hybrid']]} value={v.pattern} onChange={pattern => write({ ...v, pattern })} /></View>
      {hybrid ? <><T v="label" style={{ marginTop: 22, marginBottom: 8 }}>Office days a week</T><Segment options={[2, 3, 4].map(n => [n, `${n} days`])} value={v.minDays} onChange={minDays => write({ ...v, minDays })} /><Note icon="calendar-outline">Change days each Sunday, or these repeat.</Note></> : null}</> : null}
    {msg && rides ? <Note bad icon="alert-circle-outline">{msg}</Note> : null}

    <Sheet open={open} onClose={() => setOpen(null)} title={open ? `${FULLDAY[open.d]} · ${open.leg === 'am' ? 'to work' : 'back home'}` : ''}>{open ? <>
      <T color={C.muted}>{open.leg === 'am' ? 'What time do you need to reach office?' : 'What time do you leave office?'}</T>
      <View style={[s.between, { justifyContent: 'center', gap: 20, marginVertical: 16 }]}>
        <Pressable onPress={() => step(-5)} accessibilityRole="button" accessibilityLabel="5 minutes earlier" style={rnd}><Icon name="remove" size={24} /></Pressable>
        <T v="big" center style={{ minWidth: 178 }} accessibilityLiveRegion="polite">{fMin(open.t)}</T>
        <Pressable onPress={() => step(5)} accessibilityRole="button" accessibilityLabel="5 minutes later" style={rnd}><Icon name="add" size={24} /></Pressable></View>
      <View style={[s.wrap, { justifyContent: 'center' }]}>{QUICK[open.leg].map(t => <Chip key={t} title={fMin(t)} on={t === open.t} onPress={() => setOpen({ ...open, t })} />)}</View>
      <T v="label" style={{ marginTop: 20, marginBottom: 8 }}>Same time on</T>
      <View style={{ flexDirection: 'row', gap: 6 }}>{WEEK.map(d => { const on = open.list.includes(d); const off = edit && v[open.leg][d] === undefined; return <Pressable key={d} disabled={off || d === open.d} onPress={() => flip(d)} accessibilityRole="checkbox" accessibilityLabel={FULLDAY[d]} accessibilityState={{ checked: on, disabled: off }} style={{ flex: 1, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.fg : C.s2, opacity: off ? 0.35 : 1 }}><T v="small" color={on ? C.ink : C.fg}>{DOW[d]}</T></Pressable>; })}</View>
      <Button title="Save time" onPress={save} style={{ marginTop: 20 }} />{open.on && !edit ? <Button kind="dangerText" title="Remove this ride" onPress={remove} /> : <Button kind="text" title="Close" onPress={() => setOpen(null)} />}</> : null}</Sheet>
  </Screen>;
}
const rnd = { width: 50, height: 50, borderRadius: 25, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' };
