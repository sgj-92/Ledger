// Today's live state and the things that change it. One provider for the whole app: the
// screens read from it and call its methods; nothing writes Firestore from a screen.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { Action, FocusDoc, MorningPrimeRecord, Plan, Presets } from '../core/types';
import { todayStr } from '../core/dates';
import { backlogList, categoryOf, changeAction, moveToDate, newAction, toggleDone } from '../core/actions';
import { calEvents, CalEvent } from '../core/flow';
import { clearedFocusDoc, focusActive, focusDoc, focusIsAction, FocusTarget, withTimer, extendTimer } from '../core/focus';
import { mergedPrime } from '../core/prime';
import * as fb from './firebase';
import { syncFocusAlert } from './notify';
import lockScreen from '../widgets/lockscreen';
import { router } from 'expo-router';
import { matterLogPatch } from '../core/comms';
import { Matter } from '../core/sheet';
import { ToastMsg } from '../ui/parts';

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
  events: CalEvent[];
  backlog: Action[];
  findAction: (id: string) => Action | null;
  loaded: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  toggle: (c: Action) => Promise<void>;
  editAction: (c: Action, changes: Partial<Action>) => Promise<void>;
  addAction: (title: string, extra?: Partial<Action>) => Promise<void>;
  moveTo: (c: Action, dateStr: string) => Promise<void>;
  setFocus: (t: FocusTarget | null, timerMin?: number | null) => Promise<void>;
  setTimer: (min: number | null) => Promise<void>;
  extend: (min: number) => Promise<void>;
  writeFocusDoc: (d: FocusDoc) => Promise<void>;
  patchPrime: (patch: Partial<MorningPrimeRecord>) => Promise<void>;
  saveFocusBlock: (block: object | null) => Promise<void>;
  addNote: (actionId: string, text: string) => Promise<void>;
  saveChecklist: (actionId: string, items: unknown[]) => Promise<void>;
  pinNow: (text: string, actionId: string | null, date: string | null) => Promise<void>;
  removeAction: (c: Action) => Promise<void>;
  // a word on Today after a sheet closes (with Undo where it can be undone)
  notice: ToastMsg | null;
  say: (text: string, undo?: () => void) => void;
  clearNotice: () => void;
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
  const [rawEvents, setRawEvents] = useState<unknown[]>([]);
  const [unfinished, setUnfinished] = useState<Action[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<ToastMsg | null>(null);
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
      // the calendar is a nice-to-have: its errors never block Today
      fb.watchCalendarDay(today, setRawEvents, () => setRawEvents([])),
      fb.watchUnfinished(setUnfinished, onErr),
    ];
    return () => stops.forEach((s) => s());
  }, [gate, today]);

  // the timer's end rings on this phone, whichever device set it
  useEffect(() => { syncFocusAlert(focusActive(focus)); }, [focus]);

  // the Lock Screen (docs/NATIVE_EXPO.md §7): the focus pinned while it's set, and the day's
  // intention; both cleared when signed out
  useEffect(() => {
    const f = gate === 'ready' ? focusActive(focus) : null;
    const since = f ? Date.parse(String(f.setAt || '')) : NaN;
    const ends = f && f.endsAt ? Date.parse(String(f.endsAt)) : NaN;
    lockScreen.showFocus(f ? { title: String(f.title || 'Focus'), since: isNaN(since) ? Date.now() : since, endsAt: isNaN(ends) ? 0 : ends } : null);
  }, [gate, focus]);
  const intention = gate === 'ready' && plan && plan.morningPrime && typeof plan.morningPrime.intention === 'string' ? plan.morningPrime.intention : '';
  useEffect(() => {
    if (gate === 'ready' && !loaded) return;   // not yet known: leave what's there
    lockScreen.showIntention({ date: gate === 'ready' ? today : '', intention: intention.slice(0, 140) });
  }, [gate, loaded, today, intention]);

  const events = useMemo(() => calEvents(rawEvents), [rawEvents]);
  const backlog = useMemo(() => backlogList(unfinished, today), [unfinished, today]);
  // every Action seen this session, as last saved here: one finished from the Backlog leaves
  // both lists, but a sheet or row still showing it needs its latest state
  const seen = useRef<Record<string, Action>>({});
  useEffect(() => { [...unfinished, ...actions].forEach((c) => { seen.current[c.id] = c; }); }, [actions, unfinished]);
  const remember = (c: Action, patch: Record<string, unknown>) => { seen.current[c.id] = { ...c, ...patch } as Action; };
  const findAction = useCallback((id: string) => actions.find((c) => c.id === id) || unfinished.find((c) => c.id === id) || seen.current[id] || null,
    [actions, unfinished]);

  const uid = user ? user.uid : '';
  const now = () => new Date().toISOString();

  const writeFocusDoc = useCallback(async (d: FocusDoc) => {
    setFocusState(d);   // optimistic; the listener confirms
    await fb.writeFocus(d);
  }, []);

  // Done on an Action that belongs to a conversation asks what happens next (the next-step
  // sheet logs it there); one in a matter logs the movement (afterLinkedCompletion)
  const afterLinked = useCallback((c: Action) => {
    if (c.conversationId) {
      // after the sheet that completed it has closed
      setTimeout(() => router.push({ pathname: '/next-step', params: { action: c.id, conv: String(c.conversationId), title: c.title } }), 450);
    } else if (c.matterId) {
      const id = String(c.matterId);
      fb.getRecord<Matter>('ledger_matters', id).then((m) => { if (m) fb.patchRecord('ledger_matters', id, matterLogPatch(m, 'done', c.title, now())); });
    }
  }, []);

  const toggle = useCallback(async (c: Action) => {
    const ch = toggleDone(c);
    remember(c, ch.patch);
    await fb.saveActionChange(uid, c.id, ch.patch, ch.events);
    if (ch.patch.status === 'completed') {
      fb.cleanupPins(c.id);
      if (focusIsAction(focus, c.id)) await writeFocusDoc(clearedFocusDoc(uid, dev.current, now()));
      afterLinked(c);
    }
  }, [uid, focus, writeFocusDoc, afterLinked]);

  const editAction = useCallback(async (c: Action, changes: Partial<Action>) => {
    const ch = changeAction(c, changes);
    remember(c, ch.patch);
    await fb.saveActionChange(uid, c.id, ch.patch, ch.events);
    // leaving a section gives up its place in that section's order (the web's dropFromGroupOrder)
    if ('category' in ch.patch) fb.dropGroupOrder(c.date, categoryKey(c.category), c.id);
    // a reminder is meant in the timezone he's in now
    if (ch.patch.remindAt) fb.ensureReminderTz(deviceTz());
    if (ch.patch.status === 'completed') {
      fb.cleanupPins(c.id);
      if (focusIsAction(focus, c.id)) await writeFocusDoc(clearedFocusDoc(uid, dev.current, now()));
      afterLinked({ ...c, ...ch.patch } as Action);
    }
  }, [uid, focus, writeFocusDoc, afterLinked]);

  const addAction = useCallback(async (title: string, extra: Partial<Action> = {}) => {
    await fb.createAction(newAction(today, title, now(), extra));
  }, [today]);

  // the one record moves on (no copy); something not done is planned again
  const moveTo = useCallback(async (c: Action, dateStr: string) => {
    const ch = changeAction(c, moveToDate(c, dateStr, today, now()));
    await fb.saveActionChange(uid, c.id, ch.patch, ch.events);
  }, [uid, today]);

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

  const say = useCallback((text: string, undo?: () => void) => setNotice({ text, undo, key: Date.now() }), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const addNote = useCallback((actionId: string, text: string) => fb.addActionNote(uid, actionId, text), [uid]);
  const saveChecklist = useCallback((actionId: string, items: unknown[]) => fb.saveChecklist(actionId, items), []);
  const pinNow = useCallback(async (text: string, actionId: string | null, date: string | null) => {
    if (!text.trim()) return;
    await fb.createPin(uid, text.trim(), actionId, date);
    say('Sent to your devices');
  }, [uid, say]);

  // deleted at once, as on the web; Undo puts the same record back under the same id
  const removeAction = useCallback(async (c: Action) => {
    await fb.deleteAction(c.id);
    if (focusIsAction(focus, c.id)) await writeFocusDoc(clearedFocusDoc(uid, dev.current, now()));
    say('Deleted · ' + c.title, () => { fb.restoreAction(c); });
  }, [uid, focus, writeFocusDoc, say]);

  const value = useMemo<Store>(() => ({
    gate, user, today, actions, plan, presets, focus, sessionTypes, events, backlog, findAction, loaded, error,
    signIn: fb.signIn, signOut: fb.signOut, toggle, editAction, addAction, moveTo, setFocus, setTimer, extend,
    writeFocusDoc, patchPrime, saveFocusBlock, addNote, saveChecklist, pinNow, removeAction, notice, say, clearNotice,
  }), [addNote, saveChecklist, pinNow, removeAction, notice, say, clearNotice, gate, user, today, actions, plan, presets, focus, sessionTypes, events, backlog, findAction, loaded, error, toggle, editAction,
    addAction, moveTo, setFocus, setTimer, extend, writeFocusDoc, patchPrime, saveFocusBlock]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// the section an Action sorts into on Today's Groups view (actionCategoryKey)
function categoryKey(cat: unknown): string {
  return typeof cat === 'string' && categoryOf(cat) ? cat : '__other__';
}
function deviceTz(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}

// this phone's id, for screens that build a focus record themselves (the focus block's Start)
export function currentDeviceId(): Promise<string> {
  return fb.deviceId();
}
