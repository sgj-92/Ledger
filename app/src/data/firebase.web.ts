// DESIGN PREVIEW ONLY. Metro uses this file instead of firebase.ts when the app is bundled for
// the web (`npm run preview`), so the screens can be looked at and screenshotted in a browser
// with made-up data. It never talks to Firebase and is never part of the iPhone app.
// The same exports as firebase.ts; writes change the in-memory data and notify listeners.

import { Action, FocusDoc, MorningPrimeRecord, Plan, Presets } from '../core/types';
import { TimelineEvent } from '../core/actions';
import { todayStr } from '../core/dates';

export type User = { uid: string; email: string | null };

const q = typeof window !== 'undefined' ? window.location.search : '';
const T0 = todayStr();
const iso = new Date().toISOString();
let user: User | null = /signin/.test(q) ? null : { uid: 'preview-owner', email: 'owner@example.com' };

let actions: Action[] = /empty/.test(q) ? [] : [
  { id: 'a1', title: 'Send the Henderson proposal', date: T0, status: 'planned', category: 'work', isKeyTask: true, createdAt: '1',
    why: 'Locks in Q1 revenue before they talk to anyone else.', whySuggested: true },
  { id: 'a2', title: 'Call the bank about the mortgage offer', date: T0, status: 'planned', category: 'personal', createdAt: '2', time: '11:30', durationMin: 30,
    why: 'The offer expires on Friday.' },
  { id: 'a3', title: 'Review Sam’s reading log', date: T0, status: 'planned', category: 'family', createdAt: '3' },
  { id: 'a4', title: 'Book padel for Saturday', date: T0, status: 'completed', category: 'personal', createdAt: '4' },
  { id: 'a5', title: 'Payroll export is blocked on the new codes', date: T0, status: 'planned', category: 'roadblock', createdAt: '5' },
];
let plan: Plan | null = /empty/.test(q) ? null : {
  date: T0, meals: ['Oats', 'Chicken salad'],
  focusBlock: /block/.test(q) ? { time: '09:30', durationMin: 90, actionId: 'a1', lockedAt: iso } : null,
  morningPrime: { intention: 'Calm, then decisive.', checks: { move: { 'move-water': iso } } },
};
let focus: FocusDoc | null = /focus/.test(q)
  ? { ownerUid: 'preview-owner', status: 'active', type: 'action', sourceId: 'a1', title: 'Send the Henderson proposal', setAt: iso, updatedAt: iso,
    sourceDeviceId: 'web', timerMin: 25, endsAt: new Date(Date.now() + 18 * 60000 + 42000).toISOString() }
  : null;
const presets: Presets | null = null;

type L<T> = (v: T) => void;
const subs = { actions: new Set<L<Action[]>>(), plan: new Set<L<Plan | null>>(), focus: new Set<L<FocusDoc | null>>() };
const emit = () => {
  subs.actions.forEach((f) => f(actions.slice()));
  subs.plan.forEach((f) => f(plan));
  subs.focus.forEach((f) => f(focus));
};

export function watchAuth(cb: (u: User | null) => void): () => void { setTimeout(() => cb(user), 0); return () => {}; }
export async function signIn(email: string): Promise<void> { user = { uid: 'preview-owner', email }; }
export async function signOut(): Promise<void> { user = null; }
export async function roleOf(): Promise<string | null> { return 'owner'; }
export async function deviceId(): Promise<string> { return 'npreview'; }

export function watchDayActions(_d: string, cb: (l: Action[]) => void): () => void {
  subs.actions.add(cb); setTimeout(() => cb(actions.slice()), 0); return () => subs.actions.delete(cb);
}
export function watchPlan(_d: string, cb: (p: Plan | null) => void): () => void {
  subs.plan.add(cb); setTimeout(() => cb(plan), 0); return () => subs.plan.delete(cb);
}
export function watchMeta<T>(id: 'presets' | 'currentFocus', cb: (v: T | null) => void): () => void {
  if (id === 'presets') { setTimeout(() => cb(presets as T | null), 0); return () => {}; }
  const f = cb as unknown as L<FocusDoc | null>;
  subs.focus.add(f); setTimeout(() => f(focus), 0); return () => subs.focus.delete(f);
}
export function watchDaySessions(_d: string, cb: (types: string[]) => void): () => void {
  setTimeout(() => cb(['weight']), 0); return () => {};
}

export async function saveActionChange(_u: string, id: string, patch: Record<string, unknown>, _e: TimelineEvent[]): Promise<void> {
  actions = actions.map((c) => (c.id === id ? { ...c, ...patch } : c)).filter((c) => c.date === T0); emit();
}
export async function createAction(item: Omit<Action, 'id'>): Promise<string> {
  const id = 'n' + Date.now(); actions = [...actions, { ...item, id } as Action]; emit(); return id;
}
export async function cleanupPins(): Promise<void> {}
export async function writeFocus(d: FocusDoc): Promise<void> { focus = d; emit(); }
export async function savePrime(_d: string, _p: Plan | null, rec: MorningPrimeRecord): Promise<void> {
  plan = { ...(plan || { date: T0 }), morningPrime: rec }; emit();
}
export async function saveFocusBlock(_d: string, _p: Plan | null, fb: object | null): Promise<void> {
  plan = { ...(plan || { date: T0 }), focusBlock: fb as Plan['focusBlock'] }; emit();
}
