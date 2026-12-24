import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Button, Empty, Field, LoadError, Loading, Row, Screen, goBack } from '../components/ui';
import { useAction, useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { useRoute } from './(tabs)/home';

export default function Place() {
  const { kind } = useLocalSearchParams(); const home = kind !== 'work';
  const { draft, setDraft, notify } = useApp(); const route = useRoute(); const other = home ? route.to : route.from;
  const [all, setAll] = useState(null); const [err, setErr] = useState(null); const [q, setQ] = useState(''); const [found, setFound] = useState(null); const [busy, run] = useAction();
  const load = () => { setErr(null); api('GET', '/places/catalog').then(r => setAll(r.filter(p => p.id !== 'home' && p.id !== 'work')), setErr); };
  useEffect(load, []);
  const term = q.trim();
  /* Search on the server: it also knows which areas are outside the service zone. */
  useEffect(() => {
    if (!term) return undefined;
    let live = true; const id = setTimeout(() => api('GET', `/places/search?q=${encodeURIComponent(term.slice(0, 60))}`).then(r => live && setFound({ term, ...r }), () => {}), 250);
    return () => { live = false; clearTimeout(id); };
  }, [term]);
  const local = useMemo(() => (all || []).filter(p => (term ? `${p.name} ${p.address}`.toLowerCase().includes(term.toLowerCase()) : p.kind === (home ? 'home' : 'office'))), [all, term, home]);
  const server = term && found?.term === term ? found : null; const list = server ? server.results : local;
  const pick = p => {
    if (other && (other.catalogPlaceId || other.id) === p.id) return notify('Same place', 'Home and work can\'t be the same place.');
    setDraft({ ...draft, [home ? 'from' : 'to']: { catalogPlaceId: p.id, name: p.name, address: p.address }, startDate: null }); return goBack();
  };
  const join = () => run(async () => { await api('POST', '/waitlist', { area: term }); notify('You\'re on the waitlist', 'We\'ll text you when we open near you.'); });
  const waitlist = term.length > 1 && !list.length && (server || !all);
  return <Screen title={home ? 'Your home' : 'Your office'}>
    <Field value={q} onChangeText={setQ} placeholder={home ? 'Search your area' : 'Search your tech park or area'} autoFocus autoCorrect={false} style={{ marginTop: 4, marginBottom: 10 }} />
    {err && !all ? <LoadError error={err} retry={load} /> : !all ? <Loading /> : list.map((p, i) => <Row key={p.id} icon={p.kind === 'office' ? 'business-outline' : 'location-outline'} title={p.name} sub={p.address} onPress={() => pick(p)} last={i === list.length - 1} />)}
    {waitlist && all ? <><Empty title={server?.outsideArea ? `${server.outsideArea} is outside our area` : 'No results in Bengaluru'} body={server?.outsideArea ? 'We run inside Bengaluru city for now.' : 'Try an area like Bellandur, or your tech park\'s name.'} /><Button kind="soft" title="Join the waitlist" onPress={join} busy={busy} /></> : null}
  </Screen>;
}
