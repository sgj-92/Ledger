// Today's live state and the things that change it. One provider for the whole app: the
// screens read from it and call its methods; nothing writes Firestore from a screen.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { Action, FocusDoc, MorningPrimeRecord, Plan, Presets } from '../core/types';
import { todayStr } from '../core/dates';
import { backlogList, categoryOf, changeAction, moveToDate, newAction, toggleDone } from '../core/actions';
import { calEvents, CalEvent } from '../core/flow';
import { clearedFocusDoc, focusActive, focusDoc, focusIsAction, FocusTarget, withTimer, extendTimer } from '../core/focus';
import { laterPatch, laterToTick, mergedPrime, primeLaterAction, primeState, Section, undoLaterPatch } from '../core/prime';
import { RoutineItem } from '../core/types';
import * as fb from './firebase';
import { syncFocusAlert } from './notify';
import lockScreen from '../widgets/lockscreen';
import homeWidgets from '../widgets/home';
import { EMPTY_DAY, EMPTY_FOCUS, type DayWidgetProps, type FocusWidgetProps } from '../widgets/types';
import { quoteWeek } from '../core/quotes';
import { buildDayWidget, dayEntryDates, focusEntryDates, primeLine, WidgetChange, widgetChanges, withChanges } from '../core/widgetModel';
import { calDoneNext, calEventDone } from '../core/doneEvents';
import { router } from 'expo-router';
import { matterLogPatch } from '../core/comms';
import { openByDate, markReplied, Plans, reconcileReplies, sweepCounts, sweepOf, sweepPatch, SweepItem, SweepRow } from '../core/sweep';
import { addDays } from '../core/dates';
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
  sessions: fb.Session[];
  saveSession: (id: string | null, rec: Record<string, unknown>) => Promise<string>;
  savePlanField: (field: string, value: unknown) => Promise<void>;
  events: CalEvent[];
  backlog: Action[];
  // every unfinished Action, whatever its day (Comms shows each record's next step)
  unfinished: Action[];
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
  /** extra: other fields of today's plan written in the same write (the signature, core/signature.ts) */
  patchPrime: (patch: Partial<MorningPrimeRecord>, extra?: Record<string, unknown>) => Promise<void>;
  // Morning Prime steps for later: each becomes a Prime Action today; extra goes in the same patch
  sendLater: (steps: { section: Section; item: RoutineItem }[], extra?: Partial<MorningPrimeRecord>) => Promise<void>;
  undoLater: (itemId: string) => Promise<void>;
  saveFocusBlock: (block: object | null) => Promise<void>;
  plans: Plans;
  // the Comms sweep: a change to one day's list, built on it as it is
  sweepEdit: (dateStr: string, fn: (sw: { items: SweepItem[]; checked: string[] }) => void) => Promise<void>;
  sweepDone: (dateStr: string) => Promise<void>;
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
  const [sessions, setSessions] = useState<fb.Session[]>([]);
  const sessionTypes = useMemo(() => sessions.map((x) => String(x.type || '')), [sessions]);
  const [rawEvents, setRawEvents] = useState<unknown[]>([]);
  const [unfinished, setUnfinished] = useState<Action[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<ToastMsg | null>(null);
  const [plans, setPlans] = useState<Plans>({});
  const [have, setHave] = useState({ plans: false, unfinished: false });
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
    setHave({ plans: false, unfinished: false });
    const onErr = (e: Error) => setError(e.message || 'Something went wrong');
    // loaded once both the day's Actions and its plan have arrived
    const got = new Set<string>();
    const mark = (k: string) => { got.add(k); if (got.size === 2) setLoaded(true); };
    const stops = [
      fb.watchDayActions(today, (l) => { setActions(l); mark('actions'); }, onErr),
      fb.watchPlan(today, (p) => { setPlan(p); mark('plan'); }, onErr),
      fb.watchMeta<Presets>('presets', setPresets, onErr),
      fb.watchMeta<FocusDoc>('currentFocus', setFocusState, onErr),
      fb.watchDaySessions(today, setSessions, onErr),
      // the calendar is a nice-to-have: its errors never block Today
      fb.watchCalendarDay(today, setRawEvents, () => setRawEvents([])),
      fb.watchUnfinished((l) => { setUnfinished(l); setHave((h) => (h.unfinished ? h : { ...h, unfinished: true })); }, onErr),
      // the sweep's names carry for 14 days
      fb.watchPlans(addDays(today, -14), today, (p) => { setPlans(p); setHave((h) => (h.plans ? h : { ...h, plans: true })); }, () => {}),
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
    lockScreen.showIntention({ date: gate === 'ready' ? today : '', intention: intention.slice(0, 140), quotes: quoteWeek(today) });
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
  // the latest of everything, for work that runs after a delay
  const live = useRef({ plans, actions, unfinished, today });
  live.current = { plans: { ...plans, ...(plan ? { [today]: plan } : {}) }, actions, unfinished, today };

  const writeFocusDoc = useCallback(async (d: FocusDoc) => {
    setFocusState(d);   // optimistic; the listener confirms
    await fb.writeFocus(d);
  }, []);

  // ---- the Comms sweep ----
  const writeSweep = useCallback(async (dateStr: string, fn: (sw: { items: SweepItem[]; checked: string[] }) => void) => {
    const cur = live.current.plans;
    const sw = sweepPatch(sweepOf(cur, dateStr), fn, now());
    const p = cur[dateStr] || null;
    // seen at once here, before the listener confirms it
    setPlans((ps) => ({ ...ps, [dateStr]: { ...(ps[dateStr] || p || { date: dateStr }), sweep: sw } }));
    live.current.plans = { ...cur, [dateStr]: { ...(p || { date: dateStr }), sweep: sw } };
    await fb.setPlanField(dateStr, p, 'sweep', sw);
  }, []);
  const markAllReplied = useCallback(async (list: SweepRow[]) => {
    const by = openByDate(list), t = now();
    await Promise.all(Object.keys(by).map((d) => writeSweep(d, markReplied(by[d], t))));
  }, [writeSweep]);

  // the Replies Action follows the list (reconcileSweepAction), a moment after a change here
  const recTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editRef = useRef<(c: Action, ch: Partial<Action>) => Promise<void>>(async () => {});
  const reconcile = useCallback(() => {
    if (recTimer.current) clearTimeout(recTimer.current);
    recTimer.current = setTimeout(async () => {
      const L = live.current;
      const seenIds = new Set<string>();
      const sweeps = [...L.actions, ...L.unfinished].filter((c) => c.sourceType === 'sweep' && !seenIds.has(c.id) && seenIds.add(c.id));
      const job = reconcileReplies(L.today, L.plans, sweeps, now());
      const act = (id: string) => sweeps.find((c) => c.id === id);
      if (job.kind === 'save' && job.isNew) await fb.setAction(job.id, job.record);
      else if (job.kind === 'save') {
        const a = act(job.id);
        if (a) await editRef.current(a, { date: String(job.record.date), status: String(job.record.status), sweepDoneAt: (job.record.sweepDoneAt as string | null) ?? null });
      } else if (job.kind === 'markAll') {
        await markAllReplied(sweepCounts(L.plans, L.today).list);
        const a = act(job.actionId);
        if (a && job.setDoneAt) await editRef.current(a, { sweepDoneAt: now() });
      } else if (job.kind === 'delete') await fb.deleteAction(job.id);
    }, 700);
  }, [markAllReplied]);

  // as Ledger does, whenever the list or the Actions change, once everything has loaded
  useEffect(() => {
    if (gate === 'ready' && loaded && have.plans && have.unfinished) reconcile();
  }, [gate, loaded, have, plans, plan, actions, unfinished, reconcile]);

  const sweepEdit = useCallback(async (dateStr: string, fn: (sw: { items: SweepItem[]; checked: string[] }) => void) => {
    await writeSweep(dateStr, fn);
    reconcile();
  }, [writeSweep, reconcile]);
  // "Done sweeping": the Prime step's evidence
  const sweepDone = useCallback(async (dateStr: string) => {
    if (sweepOf(live.current.plans, dateStr).sweptAt) return;
    const t = now();
    await writeSweep(dateStr, (sw) => { (sw as { sweptAt?: string }).sweptAt = t; });
    const n = sweepCounts(live.current.plans, dateStr).open.length;
    setNotice({ text: n ? 'Swept — ' + n + ' to reply' : 'Swept — nobody waiting', key: Date.now() });
  }, [writeSweep]);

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
    // the Replies Action ticked off marks everyone on it replied
    if (c.sourceType === 'sweep' && ch.patch.status === 'completed') {
      ch.patch.sweepDoneAt = now();
      markAllReplied(sweepCounts(live.current.plans, live.current.today).list);
    }
    remember(c, ch.patch);
    await fb.saveActionChange(uid, c.id, ch.patch, ch.events);
    if (ch.patch.status === 'completed') {
      fb.cleanupPins(c.id);
      if (focusIsAction(focus, c.id)) await writeFocusDoc(clearedFocusDoc(uid, dev.current, now()));
      afterLinked(c);
    }
  }, [uid, focus, writeFocusDoc, afterLinked, markAllReplied]);

  const editAction = useCallback(async (c: Action, changes: Partial<Action>) => {
    const ch = changeAction(c, changes);
    if (c.sourceType === 'sweep' && ch.patch.status === 'completed' && c.status !== 'completed' && !('sweepDoneAt' in changes)) {
      ch.patch.sweepDoneAt = now();
      markAllReplied(sweepCounts(live.current.plans, live.current.today).list);
    }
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
  }, [uid, focus, writeFocusDoc, afterLinked, markAllReplied]);
  editRef.current = editAction;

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

  const patchPrime = useCallback(async (patch: Partial<MorningPrimeRecord>, extra?: Record<string, unknown>) => {
    if (extra) await fb.setPlanFields(today, plan, { ...extra, morningPrime: mergedPrime(plan, patch, now()) });
    else await fb.savePrime(today, plan, mergedPrime(plan, patch, now()));
  }, [today, plan]);

  // one field of today's plan, replaced whole (meals, training details), the rest kept
  const savePlanField = useCallback(async (field: string, value: unknown) => {
    await fb.setPlanField(today, plan, field, value);
  }, [today, plan]);

  const sendLater = useCallback(async (steps: { section: Section; item: RoutineItem }[], extra: Partial<MorningPrimeRecord> = {}) => {
    const t = now(), rec = (plan && plan.morningPrime) || {};
    for (const st of steps) {
      const j = primeLaterAction(today, st.section, st.item, null, t);
      const have = [...actions, ...unfinished].find((c) => c.id === j.id) || null;
      if (have) await editAction(have, { status: 'planned' });
      else await fb.setAction(j.id, j.record);
    }
    await fb.savePrime(today, plan, mergedPrime(plan, { ...laterPatch(rec, today, steps.map((x) => x.item.id), t), ...extra }, t));
  }, [today, plan, actions, unfinished, editAction]);
  const undoLater = useCallback(async (itemId: string) => {
    const rec = (plan && plan.morningPrime) || {};
    const lr = rec.later && rec.later[itemId];
    await fb.savePrime(today, plan, mergedPrime(plan, undoLaterPatch(rec, itemId), now()));
    const a = lr ? actions.find((c) => c.id === lr.actionId) : null;
    if (a && a.status !== 'completed') await fb.deleteAction(a.id);
  }, [today, plan, actions]);

  // a step done another way (the sweep swept, a tick in Prime) ticks off its Later Action
  const ticked = useRef(new Set<string>());
  useEffect(() => {
    if (gate !== 'ready' || !loaded) return;
    const rec = plan && plan.morningPrime;
    if (!rec || !rec.later || !Object.keys(rec.later).length) return;
    const st = primeState(presets, { plan, actions, dateStr: today, weighedIn: sessionTypes.includes('weight'), bodyPhoto: sessionTypes.includes('photo') });
    laterToTick(st).forEach((a) => {
      if (ticked.current.has(a.id)) return;
      ticked.current.add(a.id);
      editAction(a, { status: 'completed' });
    });
  }, [gate, loaded, plan, presets, actions, today, sessionTypes, editAction]);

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

  // ---- the Home Screen widgets (docs/NATIVE_EXPO.md §7): Today and Flow show the day, Focus the
  // focus. A circle ticked on a widget is saved here, through the same paths as Today's, the
  // next time the app is open (or at once, while it is): the widget can't reach Ledger itself.
  const dayWidget = useMemo<DayWidgetProps | null>(() => {
    if (gate === 'signedOut' || gate === 'notOwner') return EMPTY_DAY;
    if (gate !== 'ready' || !loaded) return null;   // not yet known: leave what's there
    const st = primeState(presets, { plan, actions, dateStr: today, weighedIn: sessionTypes.includes('weight'), bodyPhoto: sessionTypes.includes('photo') });
    return buildDayWidget(actions, plan, events, today, primeLine(st));
  }, [gate, loaded, actions, plan, events, today, presets, sessionTypes]);
  const wid = useRef({ day: dayWidget, findAction, toggle });
  wid.current = { day: dayWidget, findAction, toggle };
  const widQueue = useRef<Promise<void>>(Promise.resolve());
  const widLast = useRef('');
  const widSaved = useRef<Record<string, number>>({});
  const saveWidgetTicks = useCallback(async (): Promise<WidgetChange[]> => {
    const changes = widgetChanges(await homeWidgets.readDay(), new Date());
    let saved = 0;
    for (const c of changes) {
      // once each: a second read before the data catches up must not undo it
      const k = c.k + (c.done ? ':done' : ':open');
      if (Date.now() - (widSaved.current[k] || 0) < 60000) continue;
      try {
        if (c.kind === 'a') {
          const a = wid.current.findAction(c.id);
          if (!a || (a.status === 'completed') === c.done) continue;   // gone, or already so
          widSaved.current[k] = Date.now();
          await wid.current.toggle(a);
        } else {
          const p = live.current.plans[c.date] || null;
          if (calEventDone({ id: c.id }, p) === c.done) continue;
          widSaved.current[k] = Date.now();
          await fb.setPlanFields(c.date, p, { doneEvents: calDoneNext(p, c.id, c.done) });
        }
        saved++;
      } catch { /* left for the next time */ }
    }
    if (saved) setNotice({ text: saved === 1 ? 'Saved your tick from the widget' : 'Saved ' + saved + ' ticks from the widget', key: Date.now() });
    return changes;
  }, []);
  // one at a time: read the widgets' ticks and save them, then write the day afresh
  const syncDayWidgets = useCallback(() => {
    widQueue.current = widQueue.current.then(async () => {
      const day = wid.current.day;
      if (!day) return;
      let changes: WidgetChange[] = [];
      if (day.date) { try { changes = await saveWidgetTicks(); } catch { changes = []; } }
      const next = withChanges(day, changes);
      const key = JSON.stringify(next);
      if (key === widLast.current && !changes.length) return;   // each write counts against the widgets' budget
      widLast.current = key;
      homeWidgets.showDay(next, dayEntryDates(next, new Date()));
    }).catch(() => {});
  }, [saveWidgetTicks]);
  useEffect(() => {
    if (!dayWidget) return;
    const t = setTimeout(syncDayWidgets, 700);
    return () => clearTimeout(t);
  }, [dayWidget, syncDayWidgets]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') syncDayWidgets(); });
    const stop = homeWidgets.onPress(syncDayWidgets);
    return () => { sub.remove(); stop(); };
  }, [syncDayWidgets]);
  const focusLast = useRef('');
  useEffect(() => {
    if (gate !== 'ready' && gate !== 'signedOut' && gate !== 'notOwner') return;
    const f = gate === 'ready' ? focusActive(focus) : null;
    const since = f ? Date.parse(String(f.setAt || '')) : NaN;
    const ends = f && f.endsAt ? Date.parse(String(f.endsAt)) : NaN;
    const p: FocusWidgetProps = gate !== 'ready' ? EMPTY_FOCUS
      : { on: true, title: f ? String(f.title || 'Focus').slice(0, 120) : '', since: !f ? 0 : isNaN(since) ? Date.now() : since, endsAt: isNaN(ends) ? 0 : ends };
    const key = JSON.stringify(p);
    if (key === focusLast.current) return;
    focusLast.current = key;
    homeWidgets.showFocus(p, focusEntryDates(p, new Date()));
  }, [gate, focus]);

  const value = useMemo<Store>(() => ({
    gate, user, today, actions, plan, presets, focus, sessionTypes, sessions, saveSession: fb.saveSession, savePlanField, events, backlog, unfinished, findAction, loaded, error,
    signIn: fb.signIn, signOut: fb.signOut, toggle, editAction, addAction, moveTo, setFocus, setTimer, extend,
    writeFocusDoc, patchPrime, sendLater, undoLater, saveFocusBlock, plans: live.current.plans, sweepEdit, sweepDone, addNote, saveChecklist, pinNow, removeAction, notice, say, clearNotice,
  }), [sendLater, undoLater, sessions, savePlanField, plans, sweepEdit, sweepDone, addNote, saveChecklist, pinNow, removeAction, notice, say, clearNotice, gate, user, today, actions, plan, presets, focus, sessionTypes, events, backlog, unfinished, findAction, loaded, error, toggle, editAction,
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
