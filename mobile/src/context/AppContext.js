import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api, isNet, setSignedOutHandler, setToken } from '../lib/api';
import { STATUS, nextRide } from '../lib/plan';
import { addDays, relDay } from '../lib/time';
import { legName } from '../lib/format';

const KEY = 'bloop.token', INTRO = 'bloop.introSeen';
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const EMPTY = { me: null, sub: null, rides: [], wallet: null };
export const newDraft = () => ({ from: null, to: null, pattern: 'daily', minDays: 3, am: {}, pm: {}, mode: 'cab', planLength: 'month', startDate: null, autoRenew: true, useWallet: true });

export function AppProvider({ children }) {
  const [phase, setPhase] = useState('loading'); // loading | offline | out | profile | in
  const [introSeen, setIntroSeen] = useState(true);
  const [data, setData] = useState(EMPTY);
  const [draft, setDraft] = useState(newDraft);
  const [auth, setAuth] = useState({});
  const [toast, setToast] = useState(null);
  const [offline, setOffline] = useState(false);
  const last = useRef(null), session = useRef(0);

  const notify = useCallback((title, body) => setToast({ title, body, at: Date.now() }), []);

  /* Pull everything the main screens read. Results of an old session are dropped. */
  const refresh = useCallback(async () => {
    const mine = session.current;
    try {
      const [me, cur, wallet] = await Promise.all([api('GET', '/me'), api('GET', '/subscriptions/current'), api('GET', '/wallet?limit=50')]);
      const sub = cur && cur.status === 'active' ? cur : null;
      const rides = sub ? await api('GET', `/rides?from=${sub.startDate}&to=${addDays(sub.endDate, 21)}&limit=500`) : [];
      if (mine !== session.current) return null;
      const next = nextRide(rides); const prev = last.current;
      if (prev && next && prev.id === next.id && prev.status !== next.status) notify(STATUS[next.status], `${legName(next.direction)} ride, ${relDay(next.date).toLowerCase()}.`);
      last.current = next ? { id: next.id, status: next.status } : null;
      setData({ me, sub, rides, wallet }); setOffline(false);
      return me;
    } catch (e) { if (mine === session.current && isNet(e)) setOffline(true); throw e; }
  }, [notify]);

  const clear = useCallback(async () => {
    session.current++; last.current = null; setToken(null);
    setData(EMPTY); setDraft(newDraft()); setAuth({}); setOffline(false); setPhase('out');
    await AsyncStorage.removeItem(KEY).catch(() => {});
  }, []);
  const signIn = useCallback(async token => {
    session.current++; setToken(token);
    await AsyncStorage.setItem(KEY, token).catch(() => {});
    const me = await refresh(); if (me) setPhase(me.needsProfile ? 'profile' : 'in');
  }, [refresh]);
  const signOut = useCallback(async () => { try { await api('POST', '/auth/logout'); } catch { /* the phone forgets the session either way */ } await clear(); }, [clear]);
  const profileDone = useCallback(async () => { const me = await refresh(); if (me && !me.needsProfile) setPhase('in'); }, [refresh]);
  const seeIntro = useCallback(() => { setIntroSeen(true); AsyncStorage.setItem(INTRO, '1').catch(() => {}); }, []);

  const start = useCallback(async () => {
    setPhase('loading');
    const [t, seen] = await Promise.all([AsyncStorage.getItem(KEY).catch(() => null), AsyncStorage.getItem(INTRO).catch(() => '1')]);
    setIntroSeen(!!seen);
    if (!t) return setPhase('out');
    setToken(t);
    try { const me = await refresh(); if (me) setPhase(me.needsProfile ? 'profile' : 'in'); }
    catch (e) { if (e.status !== 401 && e.code !== 'ACCOUNT_SUSPENDED') setPhase('offline'); }
  }, [refresh]);

  useEffect(() => { setSignedOutHandler(msg => { clear(); if (msg) notify('Signed out', msg); }); start(); }, [clear, notify, start]);

  /* The ops desk moves rides along (driver assigned, on the way…), so keep reading while the app is open. */
  useEffect(() => {
    if (phase !== 'in') return undefined;
    const tick = () => { if (AppState.currentState !== 'background') refresh().catch(() => {}); };
    const id = setInterval(tick, 20000);
    const s = AppState.addEventListener('change', st => { if (st === 'active') tick(); });
    return () => { clearInterval(id); s.remove(); };
  }, [phase, refresh]);

  const value = useMemo(() => ({ ...data, phase, introSeen, seeIntro, draft, setDraft, auth, setAuth, toast, setToast, notify, offline, refresh, signIn, signOut, clear, profileDone, start }),
    [data, phase, introSeen, seeIntro, draft, auth, toast, notify, offline, refresh, signIn, signOut, clear, profileDone, start]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/* Run one action at a time and show its error as a toast. */
export function useAction() {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false); const lock = useRef(false);
  const run = useCallback(async (fn, title = 'That didn\'t go through') => {
    if (lock.current) return undefined;
    lock.current = true; setBusy(true);
    try { return await fn(); } catch (e) { if (e.status !== 401) notify(title, e.message); return undefined; }
    finally { lock.current = false; setBusy(false); }
  }, [notify]);
  return [busy, run];
}
