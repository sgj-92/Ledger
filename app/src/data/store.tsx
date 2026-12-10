// Today's live state and the things that change it. One provider for the whole app: the
// screens read from it and call its methods; nothing writes Firestore from a screen.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { Action, FocusDoc, MorningPrimeRecord, Plan, Presets } from '../core/types';
import { todayStr } from '../core/dates';
import { changeAction, newAction, toggleDone } from '../core/actions';
import { clearedFocusDoc, focusActive, focusDoc, focusIsAction, FocusTarget, withTimer, extendTimer } from '../core/focus';
import { mergedPrime } from '../core/prime';
import * as fb from './firebase';
import { syncFocusAlert } from './notify';

export type Gate = 'loading' | 'signedOut' | 'checking' | 'notOwner' | 'ready';

interface Store {
  gate: Gate;
  user: fb.User | null;
  today: string;
  actions: Action[];
  plan: Plan | null;
  presets: Presets | null;
  focus: FocusDoc | null;
  sessionTypes: string[];
  loaded: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  toggle: (c: Action) => Promise<void>;
  editAction: (c: Action, changes: Partial<Action>) => Promise<void>;
  addAction: (title: string, extra?: Partial<Action>) => Promise<void>;
  setFocus: (t: FocusTarget | null, timerMin?: number | null) => Promise<void>;
  setTimer: (min: number | null) => Promise<void>;
  extend: (min: number) => Promise<void>;
  writeFocusDoc: (d: FocusDoc) => Promise<void>;
  patchPrime: (patch: Partial<MorningPrimeRecord>) => Promise<void>;
  saveFocusBlock: (block: object | null) => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

// the date, kept current across midnight and on coming back to the app
function useToday(): string {
  const [today, setToday] = useState(todayStr());
  useEffect(() => {
    const tick = () => setToday(todayStr());
    const t = setInterval(tick, 30000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
    return () => { clearInterval(t); sub.remove(); };
  }, []);
  return today;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [gate, setGate] = useState<Gate>('loading');
  const [user, setUser] = useState<fb.User | null>(null);
  const today = useToday();
  const [actions, setActions] = useState<Action[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [presets, setPresets] = useState<Presets | null>(null);
  const [focus, setFocusState] = useState<FocusDoc | null>(null);
  const [sessionTypes, setSessionTypes] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dev = useRef<string>('');

  useEffect(() => {
    fb.deviceId().then((d) => { dev.current = d; });
    return fb.watchAuth(async (u) => {
      setUser(u);
      if (!u) { setGate('signedOut'); return; }
      setGate('checking');
      try {
        const role = await fb.roleOf(u.uid);
        setGate(role === 'owner' ? 'ready' : 'notOwner');
      } catch {
        setGate('notOwner');
      }
    });
  }, []);

  // owner data, only once the role is confirmed; the day's records follow the date
  useEffect(() => {
    if (gate !== 'ready') return;
    setLoaded(false);
    const onErr = (e: Error) => setError(e.message || 'Something went wrong');
    // loaded once both the day's Actions and its plan have arrived
    const got = new Set<string>();
    const mark = (k: string) => { got.add(k); if (got.size === 2) setLoaded(true); };
    const stops = [
      fb.watchDayActions(today, (l) => { setActions(l); mark('actions'); }, onErr),
      fb.watchPlan(today, (p) => { setPlan(p); mark('plan'); }, onErr),
      fb.watchMeta<Presets>('presets', setPresets, onErr),
      fb.watchMeta<FocusDoc>('currentFocus', setFocusState, onErr),
      fb.watchDaySessions(today, setSessionTypes, onErr),
    ];
    return () => stops.forEach((s) => s());
  }, [gate, today]);

  // the timer's end rings on this phone, whichever device set it
  useEffect(() => { syncFocusAlert(focusActive(focus)); }, [focus]);

  const uid = user ? user.uid : '';
  const now = () => new Date().toISOString();

  const writeFocusDoc = useCallback(async (d: FocusDoc) => {
    setFocusState(d);   // optimistic; the listener confirms
    await fb.writeFocus(d);
  }, []);

  const toggle = useCallback(async (c: Action) => {
    const ch = toggleDone(c);
    await fb.saveActionChange(uid, c.id, ch.patch, ch.events);
    if (ch.patch.status === 'completed') {
      fb.cleanupPins(c.id);
      if (focusIsAction(focus, c.id)) await writeFocusDoc(clearedFocusDoc(uid, dev.current, now()));
    }
  }, [uid, focus, writeFocusDoc]);

  const editAction = useCallback(async (c: Action, changes: Partial<Action>) => {
    const ch = changeAction(c, changes);
    await fb.saveActionChange(uid, c.id, ch.patch, ch.events);
    if (ch.patch.status === 'completed') {
      fb.cleanupPins(c.id);
      if (focusIsAction(focus, c.id)) await writeFocusDoc(clearedFocusDoc(uid, dev.current, now()));
    }
  }, [uid, focus, writeFocusDoc]);

  const addAction = useCallback(async (title: string, extra: Partial<Action> = {}) => {
    await fb.createAction(newAction(today, title, now(), extra));
  }, [today]);

  const setFocus = useCallback(async (t: FocusTarget | null, timerMin?: number | null) => {
    if (!t) { await writeFocusDoc(clearedFocusDoc(uid, dev.current, now())); return; }
    let d = focusDoc(t, uid, dev.current, today, now());
    if (timerMin) d = withTimer(d, timerMin, dev.current, Date.now());
    await writeFocusDoc(d);
  }, [uid, today, writeFocusDoc]);

  const setTimer = useCallback(async (min: number | null) => {
    const cur = focusActive(focus);
    if (cur) await writeFocusDoc(withTimer(cur, min, dev.current, Date.now()));
  }, [focus, writeFocusDoc]);

  const extend = useCallback(async (min: number) => {
    const cur = focusActive(focus);
    if (cur) await writeFocusDoc(extendTimer(cur, min, dev.current, Date.now()));
  }, [focus, writeFocusDoc]);

  const patchPrime = useCallback(async (patch: Partial<MorningPrimeRecord>) => {
    await fb.savePrime(today, plan, mergedPrime(plan, patch, now()));
  }, [today, plan]);

  const saveFocusBlock = useCallback(async (block: object | null) => {
    await fb.saveFocusBlock(today, plan, block);
  }, [today, plan]);

  const value = useMemo<Store>(() => ({
    gate, user, today, actions, plan, presets, focus, sessionTypes, loaded, error,
    signIn: fb.signIn, signOut: fb.signOut, toggle, editAction, addAction, setFocus, setTimer, extend,
    writeFocusDoc, patchPrime, saveFocusBlock,
  }), [gate, user, today, actions, plan, presets, focus, sessionTypes, loaded, error, toggle, editAction, addAction,
    setFocus, setTimer, extend, writeFocusDoc, patchPrime, saveFocusBlock]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// this phone's id, for screens that build a focus record themselves (the focus block's Start)
export function currentDeviceId(): Promise<string> {
  return fb.deviceId();
}
