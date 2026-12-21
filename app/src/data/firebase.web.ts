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
const D = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return todayStr(d); };
let user: User | null = /signin/.test(q) ? null : { uid: 'preview-owner', email: 'owner@example.com' };

let actions: Action[] = /empty/.test(q) ? [] : [
  { id: 'a1', title: 'Send the Henderson proposal', date: T0, status: 'partial', execState: 'in_progress', category: 'work', isKeyTask: true,
    createdAt: new Date(Date.now() - 3 * 864e5).toISOString(), originalDate: D(2), outcomeId: 'o1', sj: true, clientId: 's1', teamId: 's3', priorityId: 'p1',
    checklist: [{ id: 'l1', text: 'Pricing page', done: true, doneAt: iso }, { id: 'l2', text: 'Case studies', done: false }, { id: 'l3', text: 'Cover note', done: false }],
    why: 'Locks in Q1 revenue before they talk to anyone else.', whySuggested: true },
  { id: 'a2', title: 'Call the bank about the mortgage offer', date: T0, status: 'planned', category: 'personal', createdAt: '2', time: '11:30', durationMin: 30,
    why: 'The offer expires on Friday.' },
  { id: 'a3', title: 'Review Sam’s reading log', date: T0, status: 'planned', category: 'family', createdAt: '3' },
  { id: 'a4', title: 'Book padel for Saturday', date: T0, status: 'completed', category: 'personal', createdAt: '4' },
  { id: 'a5', title: 'Payroll export is blocked on the new codes', date: T0, status: 'planned', category: 'roadblock', createdAt: '5' },
];
let plan: Plan | null = /empty/.test(q) ? null : {
  date: T0,
  sweep: { items: [
    { id: 'w1', name: 'Priya', channel: 'WhatsApp Business', done: false, doneAt: null, at: iso, starred: true },
    { id: 'w2', name: 'Mum', channel: 'WhatsApp Personal', done: false, doneAt: null, at: iso },
    { id: 'w3', name: 'Accountant', channel: 'Email', done: true, doneAt: iso, at: iso },
  ], checked: ['WhatsApp Business'] }, meals: ['Oats', 'Chicken salad'], trainingTypes: ['padel'], trainingDetails: { padel: { activityTime: '18:00', durationMin: 90 } },
  focusBlock: /block/.test(q) ? { time: '09:30', durationMin: 90, actionId: 'a1', lockedAt: iso } : null,
  // ?primedone: Prime finished and signed, for Today's slim row
  morningPrime: /primedone/.test(q) ? { intention: 'Calm, then decisive.', checks: { move: { 'move-water': iso } }, completedAt: iso } : { intention: 'Calm, then decisive.', checks: { move: { 'move-water': iso } } },
  ...(/primedone/.test(q) ? { primeSignature: { v: 1, w: 320, h: 120, strokes: ['20,80,60,40,100,90,140,30,180,85,220,45'], signedAt: iso } } : {}),
};
let focus: FocusDoc | null = /focus/.test(q)
  ? { ownerUid: 'preview-owner', status: 'active', type: 'action', sourceId: 'a1', title: 'Send the Henderson proposal', setAt: iso, updatedAt: iso,
    sourceDeviceId: 'web', timerMin: 25, endsAt: new Date(Date.now() + 18 * 60000 + 42000).toISOString() }
  : null;
let presets: Presets | null = /empty/.test(q) ? null : ({ trainingTarget: { daysPerWeek: 4, modalities: { padel: { weeklyTarget: 2 } } }, targetWeightKg: 80 } as unknown as Presets);
const preSubs = new Set<(v: unknown) => void>();
let older: Action[] = /empty/.test(q) ? [] : [
  { id: 'b1', title: 'Renew the car insurance', date: D(3), status: 'not_done', category: 'personal', createdAt: new Date(Date.now() - 9 * 864e5).toISOString() },
  { id: 'b2', title: 'Reply to Priya about the Lisbon offsite', date: D(1), status: 'planned', category: 'work', execState: 'waiting', statusContext: 'the venue', conversationId: 'c1',
    createdAt: new Date(Date.now() - 2 * 864e5).toISOString() },
  { id: 'b3', title: 'Order the new school shoes', date: D(5), status: 'disrupted', disruptionReason: 'ill', category: 'family',
    createdAt: new Date(Date.now() - 5 * 864e5).toISOString() },
  { id: 'f1', title: 'Henderson pitch deck', date: D(-1), status: 'planned', category: 'work', isKeyTask: true, outcomeId: 'o1', createdAt: '6' },
  { id: 'f2', title: 'Dentist', date: D(-1), status: 'planned', category: 'personal', time: '16:00', createdAt: '7' },
  { id: 'j1', title: 'Chase Marlow for the signed SOW', date: D(2), status: 'planned', category: 'work', sj: true, clientId: 's2',
    createdAt: new Date(Date.now() - 4 * 864e5).toISOString() },
  { id: 'j2', title: 'Tom to reconcile November', date: D(1), status: 'planned', category: 'work', sj: true, teamId: 's3', execState: 'waiting', statusContext: 'Tom' },
  { id: 'j3', title: 'Henderson quarterly review', date: D(-3), status: 'planned', category: 'work', sj: true, clientId: 's1', time: '10:00' },
  { id: 'j4', title: 'Henderson invoice', date: D(6), status: 'completed', category: 'work', sj: true, clientId: 's1' },
];
const hm = (h: number, m = 0) => ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2);
const events = /empty/.test(q) ? [] : [
  { id: 'g1', src: 'google', cal: 'Family', title: 'Abi’s birthday', allDay: true, color: '#c97b9c' },
  { id: 'g2', src: 'google', cal: 'Personal', title: 'School run', start: hm(8, 15), end: hm(8, 45), color: '#5ea3cf' },
  { id: 'm1', src: 'microsoft', cal: 'Calendar', title: 'Board prep with Tom', start: hm(10), end: hm(11), location: 'Teams', color: '#7b8fd6',
    link: 'https://outlook.office.com/calendar/item/x' },
  { id: 'm2', src: 'microsoft', cal: 'Calendar', title: 'Client review', start: hm(14), end: hm(15, 30), location: 'Henderson & Co, 12 King St', color: '#7b8fd6' },
];

type L<T> = (v: T) => void;
const subs = { actions: new Set<L<Action[]>>(), plan: new Set<L<Plan | null>>(), focus: new Set<L<FocusDoc | null>>(), older: new Set<L<Action[]>>() };
const unfinished = () => [...actions, ...older].filter((c) => c.status !== 'completed');
const emit = () => {
  subs.actions.forEach((f) => f(actions.filter((c) => c.date === T0)));
  subs.older.forEach((f) => f(unfinished()));
  subs.plan.forEach((f) => f(plan));
  subs.focus.forEach((f) => f(focus));
};

export function watchAuth(cb: (u: User | null) => void): () => void { setTimeout(() => cb(user), 0); return () => {}; }
export async function signIn(email: string): Promise<void> { user = { uid: 'preview-owner', email }; }
export async function signOut(): Promise<void> { user = null; }
export async function roleOf(): Promise<string | null> { return 'owner'; }
export async function deviceId(): Promise<string> { return 'npreview'; }

export function watchDayActions(d: string, cb: (l: Action[]) => void): () => void {
  if (d === T0) { subs.actions.add(cb); setTimeout(() => cb(actions.filter((c) => c.date === T0)), 0); return () => subs.actions.delete(cb); }
  const f = () => cb([...actions, ...older].filter((c) => c.date === d));
  subs.older.add(f); setTimeout(f, 0); return () => subs.older.delete(f);
}
export function watchRangeActions(from: string, to: string, cb: (l: Action[]) => void): () => void {
  const f = () => cb([...actions, ...older].filter((c) => c.date >= from && c.date <= to));
  subs.older.add(f); setTimeout(f, 0); return () => subs.older.delete(f);
}
export function watchLinkedActions(field: 'conversationId' | 'matterId' | 'clientId' | 'teamId', id: string, cb: (l: Action[]) => void): () => void {
  const f = () => cb([...actions, ...older].filter((c) => (c as unknown as Record<string, unknown>)[field] === id));
  subs.older.add(f); setTimeout(f, 0); return () => subs.older.delete(f);
}
export function watchOutcomeActions(id: string, cb: (l: Action[]) => void): () => void {
  const f = () => cb([...actions, ...older].filter((c) => c.outcomeId === id));
  subs.older.add(f); setTimeout(f, 0); return () => subs.older.delete(f);
}
export function watchCalendarDays(_from: string, _to: string, cb: (days: Record<string, unknown[]>) => void): () => void {
  setTimeout(() => cb({ [T0]: events, [D(-1)]: [{ id: 'm9', src: 'microsoft', title: 'Henderson pitch', start: '10:00', end: '11:00' }] }), 0); return () => {};
}
export function watchPlan(d: string, cb: (p: Plan | null) => void): () => void {
  if (d === T0) { subs.plan.add(cb); setTimeout(() => cb(plan), 0); return () => subs.plan.delete(cb); }
  const f = () => cb(pastPlans[d] || null);
  planSubs.add(f); setTimeout(f, 0); return () => planSubs.delete(f);
}
let reminders: Record<string, unknown> | null = /remind/.test(q) ? { tz: 'Europe/London', items: [{ id: 'prime', kind: 'prime', time: '00:01', days: [], on: true }] } : null;
const remSubs = new Set<(v: unknown) => void>();
// Word kept's stored take from Claude (ledger_meta/wordKept); server.web.ts writes it
let wordKeptDoc: Record<string, unknown> | null = null;
const wkSubs = new Set<(v: unknown) => void>();
export function setWordKeptPreview(d: Record<string, unknown>): void { wordKeptDoc = d; wkSubs.forEach((f) => f(d)); }
export async function saveReminders(cfg: Record<string, unknown>): Promise<void> { reminders = cfg; remSubs.forEach((f) => f(cfg)); }
export function watchMeta<T>(id: 'presets' | 'currentFocus' | 'reminders' | 'wordKept', cb: (v: T | null) => void): () => void {
  if (id === 'presets') { const f = cb as (v: unknown) => void; preSubs.add(f); setTimeout(() => f(presets), 0); return () => preSubs.delete(f); }
  if (id === 'reminders') { const f = cb as (v: unknown) => void; remSubs.add(f); setTimeout(() => f(reminders), 0); return () => remSubs.delete(f); }
  if (id === 'wordKept') { const f = cb as (v: unknown) => void; wkSubs.add(f); setTimeout(() => f(wordKeptDoc), 0); return () => wkSubs.delete(f); }
  const f = cb as unknown as L<FocusDoc | null>;
  subs.focus.add(f); setTimeout(() => f(focus), 0); return () => subs.focus.delete(f);
}
export interface Session { id: string; type: string; date: string; [k: string]: unknown }
let sessions: Session[] = /empty/.test(q) ? [] : [
  { id: 's-w', type: 'weight', date: T0, weightKg: 82.4, activityTime: '07:05', notes: '', createdAt: iso },
  // the last few weeks, for Me (Calendar, Progress, Goals)
  ...[1, 3, 5, 8, 10, 12, 15, 17, 19, 22, 26, 30, 33, 40].map((n, i) => ({ id: 'sw' + n, type: 'weight', date: D(n), weightKg: Math.round((82.6 + n * 0.08 + (i % 3) * 0.2) * 10) / 10, createdAt: iso })),
  ...[2, 6, 9, 13, 16, 20, 23, 27].map((n) => ({ id: 'sp' + n, type: 'padel', date: D(n), durationMin: 90, padelType: n % 2 ? 'match' : 'drill', result: n % 3 ? 'win' : 'loss', activityTime: '18:00', createdAt: iso })),
  ...[1, 4, 8, 11, 15, 18, 25].map((n) => ({ id: 'sr' + n, type: 'resistance', date: D(n), durationMin: 50, bodyweight: n === 4 ? 82.9 : null, activityTime: '07:00', createdAt: iso })),
  ...[3, 10, 17].map((n) => ({ id: 'sc' + n, type: 'cardio', date: D(n), cardioType: 'Running', durationMin: 35, distanceKm: 6, createdAt: iso })),
  ...[5, 19].map((n) => ({ id: 'sh' + n, type: 'hiit', date: D(n), durationMin: 25, createdAt: iso })),
  ...[2, 12].map((n) => ({ id: 'sy' + n, type: 'yoga', date: D(n), durationMin: 30, createdAt: iso })),
  ...[0, 1, 2, 3, 4, 6, 7, 9, 10].map((n) => ({ id: 'st' + n, type: 'steps', date: D(n), steps: 7000 + ((n * 1337) % 6000), createdAt: iso })),
  ...[1, 2, 3, 5, 6, 8].map((n) => ({ id: 'sn' + n, type: 'nutrition', date: D(n), dayRating: n % 3 === 0 ? 'off-track' : n % 2 ? 'good' : 'neutral', glutenFree: n !== 5,
    sufficientWater: n % 2 === 1, foodDiary: 'Oats; chicken salad; salmon', createdAt: iso })),
  ...[1, 4, 7].map((n) => ({ id: 'sph' + n, type: 'photo', date: D(n), createdAt: iso })),
];
const sesSubs = new Set<() => void>();
export function watchDaySessions(d: string, cb: (list: Session[]) => void): () => void {
  const f = () => cb(sessions.filter((x) => x.date === d));
  sesSubs.add(f); setTimeout(f, 0); return () => sesSubs.delete(f);
}
export async function saveSession(id: string | null, rec: Record<string, unknown>): Promise<string> {
  const nid = id || 's' + Date.now();
  sessions = [...sessions.filter((x) => x.id !== nid), { ...(rec as object), id: nid } as Session]; sesSubs.forEach((f) => f());
  return nid;
}

export async function deleteSession(id: string): Promise<void> {
  sessions = sessions.filter((x) => x.id !== id); sesSubs.forEach((f) => f());
}
export const SESSION_TYPES = ['padel', 'resistance', 'cardio', 'hiit', 'yoga', 'weight', 'steps', 'nutrition', 'symptom', 'gluten', 'running', 'gym'];
export function watchSessionsNoPhotos(cb: (list: Session[]) => void): () => void {
  const f = () => cb(sessions.filter((x) => SESSION_TYPES.includes(x.type)));
  sesSubs.add(f); setTimeout(f, 0); return () => sesSubs.delete(f);
}
export function watchRangeSessions(from: string, to: string, cb: (list: Session[]) => void): () => void {
  const f = () => cb(sessions.filter((x) => x.date >= from && x.date <= to));
  sesSubs.add(f); setTimeout(f, 0); return () => sesSubs.delete(f);
}
export async function countSessions(type: string): Promise<number> { return sessions.filter((x) => x.type === type).length + 40; }
export function watchDayStatus(_from: string, _to: string, cb: (days: Record<string, Record<string, unknown>>) => void): () => void {
  setTimeout(() => cb({ [D(1)]: { status: 'completed', closedAt: D(1) + 'T21:40:00' }, [D(2)]: { status: 'partial' }, [D(4)]: { status: 'disrupted' } }), 0);
  return () => {};
}
export async function moveCounts(): Promise<Record<string, number>> { return { b1: 3, b2: 1 }; }

export function watchCalendarDay(_d: string, cb: (events: unknown[]) => void): () => void {
  setTimeout(() => cb(events), 0); return () => {};
}
export function watchUnfinished(cb: (l: Action[]) => void): () => void {
  subs.older.add(cb); setTimeout(() => cb(unfinished()), 0); return () => subs.older.delete(cb);
}

export async function saveActionChange(_u: string, id: string, patch: Record<string, unknown>, _e: TimelineEvent[]): Promise<void> {
  const all = [...actions, ...older].map((c) => (c.id === id ? { ...c, ...patch } as Action : c));
  actions = all.filter((c) => c.date === T0);
  older = all.filter((c) => c.date !== T0);
  emit();
}
export async function createAction(item: Omit<Action, 'id'>): Promise<string> {
  const id = 'n' + Date.now(); actions = [...actions, { ...item, id } as Action]; emit(); return id;
}
export async function cleanupPins(): Promise<void> {}
export async function writeFocus(d: FocusDoc): Promise<void> { focus = d; emit(); }
export async function savePrime(_d: string, _p: Plan | null, rec: MorningPrimeRecord): Promise<void> {
  plan = { ...(plan || { date: T0 }), morningPrime: rec }; emit();
}
export async function setPlanField(d: string, _p: Plan | null, field: string, value: unknown): Promise<void> {
  if (d === T0) plan = { ...(plan || { date: T0 }), [field]: value } as Plan;
  else pastPlans = { ...pastPlans, [d]: { ...(pastPlans[d] || { date: d }), [field]: value } as Plan };
  emit(); planSubs.forEach((f) => f());
}
export async function setPlanFields(d: string, _p: Plan | null, patch: Record<string, unknown>): Promise<void> {
  if (d === T0) plan = { ...(plan || { date: T0 }), ...patch } as Plan;
  else pastPlans = { ...pastPlans, [d]: { ...(pastPlans[d] || { date: d }), ...patch } as Plan };
  emit(); planSubs.forEach((f) => f());
}
export async function saveFocusBlock(_d: string, _p: Plan | null, fb: object | null): Promise<void> {
  plan = { ...(plan || { date: T0 }), focusBlock: fb as Plan['focusBlock'] }; emit();
}

// ---- the Action sheet's lists and private updates ----
const wk = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return todayStr(d); })();
const lists: Record<string, ({ id: string } & Record<string, unknown>)[]> = /empty/.test(q) ? {} : {
  ledger_sj: [
    { id: 's1', kind: 'client', name: 'Henderson & Co', status: 'active', detail: 'Sarah Jones, Finance Director', notes: 'Prefers calls before 10.' },
    { id: 's2', kind: 'client', name: 'Marlow Foods', status: 'active' },
    { id: 's3', kind: 'team', name: 'Tom', status: 'active', detail: 'Bookkeeper' }, { id: 's4', kind: 'team', name: 'Priya', status: 'active' },
    { id: 's5', kind: 'client', name: 'Old Mill Bakery', status: 'archived' },
  ],
  ledger_weeks: [{ id: D(((new Date().getDay() + 6) % 7) + 7), outcomes: [{ id: 'o0', text: 'Send Henderson the proposal', order: 1, goalId: 'p1', result: 'partly' }],
    reviews: { business: { at: D(10) + 'T16:00:00Z', summary: 'Grow S&J: proposal drafted, two calls booked.' } } }, { id: wk, outcomes: [
    { id: 'o1', text: 'Henderson signed', order: 1, goalId: 'p1' }, { id: 'o2', text: 'Mortgage sorted', order: 2, area: 'personal' }, { id: 'o3', text: 'Two padel sessions', order: 3, result: 'done', area: 'personal' },
  ] }],
  ledger_priorities: [
    { id: 'p1', title: 'Grow S&J to ten clients', horizon: 'quarter', period: '2026-Q4', status: 'active', createdAt: '1', area: 'business', parentId: 'p3',
      why: 'Ten is the point where it pays for a second hire.', measure: { kind: 'number', unit: 'clients', start: 4, target: 10 },
      values: [{ date: D(40), value: 5 }, { date: D(20), value: 6 }, { date: D(3), value: 7 }] },
    { id: 'p2', title: 'Be home for bedtime four nights a week', horizon: 'year', period: '2026', status: 'active', createdAt: '2' },
    { id: 'p3', title: '£250k revenue this year', horizon: 'year', period: '2026', status: 'active', createdAt: '3', area: 'business',
      measure: { kind: 'number', unit: '£', start: 0, target: 250000 }, values: [{ date: D(30), value: 180000 }, { date: D(5), value: 212000 }] },
    { id: 'p4', title: 'Get to 80kg', horizon: 'year', period: '2026', status: 'active', createdAt: '4', area: 'personal', evidenceType: 'weight' },
    { id: 'p5', title: 'Train four days a week', horizon: 'quarter', period: '2026-Q4', status: 'active', createdAt: '5', area: 'personal', evidenceType: 'training', parentId: 'p4' },
    { id: 'p6', title: 'Launch the newsletter', horizon: 'quarter', period: '2026-Q3', status: 'achieved', closedAt: '2026-09-28T10:00:00Z', createdAt: '0', area: 'business' },
  ],
  ledger_life_context: [
    { id: 'lc1', category: 'illness', startDate: D(5), endDate: D(4), status: 'resolved', areas: ['training'], note: 'Head cold' },
    { id: 'lc2', category: 'travel', startDate: D(2), status: 'active', areas: [], note: '' },
  ],
  ledger_focus: [
    { id: 'f1', category: 'technique', text: 'Bent-knee volleys at the net', done: false, createdAt: '1', priorityId: 'p5' },
    { id: 'f2', category: 'physical', text: 'Hip mobility before every session', done: true, createdAt: '0' },
  ],
  ledger_challenges: [
    { id: 'ch1', title: '30 days of 10k steps', kicker: 'Steps', status: 'active', startDate: D(12), endDate: D(-17), tasks: [{ id: 't1', kind: 'steps', target: 10000 }] },
  ],
  ledger_quarters: [],
  ledger_meals: [{ id: 'mi1', text: 'Salmon traybake\nwith greens and new potatoes', createdAt: '1' }, { id: 'mi2', text: 'Chicken fajitas', createdAt: '2' }],
  ledger_matters: [
    { id: 'm1', title: 'Henderson contract', status: 'active', area: 'business', summary: 'Terms agreed in principle; contract with their legal.', updatedAt: D(1) + 'T10:00:00Z',
      log: [{ at: D(5) + 'T09:00:00Z', kind: 'state', text: 'Opened' }] },
    { id: 'm2', title: 'Lisbon offsite', status: 'active', area: 'business', updatedAt: D(2) + 'T10:00:00Z' },
    { id: 'm3', title: 'Kitchen leak', status: 'closed', area: 'family', updatedAt: D(20) + 'T10:00:00Z' },
  ],
  ledger_conversations: [
    { id: 'c1', title: 'Priya — Lisbon offsite', attentionState: 'needs_me', participants: [{ name: 'Priya', role: 'Team' }], matterId: 'm2', category: 'business',
      summary: 'Needs the venue shortlist by Friday', lastActivityAt: D(1) + 'T15:00:00Z', channel: 'whatsapp',
      log: [{ at: D(3) + 'T09:00:00Z', kind: 'state', text: 'Started · Needs me' }, { at: D(1) + 'T15:00:00Z', kind: 'received', text: 'WhatsApp: venue shortlist?' }] },
    { id: 'c2', title: 'Henderson legal', attentionState: 'waiting_on_third_party', waitingOn: 'Their solicitor', matterId: 'm1', category: 'business', sjId: 's1',
      lastActivityAt: D(6) + 'T11:00:00Z', nextFollowUpAt: T0, log: [{ at: D(6) + 'T11:00:00Z', kind: 'sent', text: 'Sent the redlines' }] },
    { id: 'c3', title: 'Clem', attentionState: 'waiting_on_person', waitingOn: 'Clem', category: 'personal', personId: 'pp1', lastActivityAt: D(4) + 'T19:00:00Z',
      log: [{ at: D(4) + 'T19:00:00Z', kind: 'call', text: 'Birthday plans' }] },
    { id: 'c4', title: 'Plumber', attentionState: 'closed', matterId: 'm3', category: 'personal', lastActivityAt: D(20) + 'T10:00:00Z' },
  ],
  ledger_people: [
    { id: 'pp1', name: 'Clem', everyDays: 14, category: 'personal' },
    { id: 'pp2', name: 'Uncle Ray', everyDays: 30, category: 'personal', spoke: [D(45)] },
    { id: 'pp3', name: 'Marcus', everyDays: 7, category: 'business', note: 'Ex-colleague, now at Marlow' },
  ],
};
export type ListName = 'ledger_sj' | 'ledger_weeks' | 'ledger_priorities' | 'ledger_matters' | 'ledger_conversations' | 'ledger_people' | 'ledger_meals'
  | 'ledger_life_context' | 'ledger_focus' | 'ledger_challenges' | 'ledger_quarters';
const listSubs = new Set<() => void>();
export function watchList<T>(name: ListName, cb: (list: (T & { id: string })[]) => void): () => void {
  const f = () => cb((lists[name] || []) as unknown as (T & { id: string })[]);
  listSubs.add(f); setTimeout(f, 0); return () => listSubs.delete(f);
}
const setList = (name: string, rows: ({ id: string } & Record<string, unknown>)[]) => { lists[name] = rows; listSubs.forEach((f) => f()); };
export async function saveWeekOutcomes(ws: string, outcomes: unknown[]): Promise<void> {
  const rows = (lists.ledger_weeks || []).filter((r) => r.id !== ws);
  const cur = (lists.ledger_weeks || []).find((r) => r.id === ws) || { id: ws };
  setList('ledger_weeks', [...rows, { ...cur, outcomes }]);
}
export async function patchAction(id: string, patch: Record<string, unknown>): Promise<void> { await saveActionChange('', id, patch, []); }
export async function saveMealIdea(id: string | null, rec: { text: string; createdAt: string }): Promise<void> {
  const nid = id || 'mi' + Date.now();
  setList('ledger_meals', [...(lists.ledger_meals || []).filter((r) => r.id !== nid), { ...rec, id: nid }]);
}
export async function deleteMealIdea(id: string): Promise<void> { setList('ledger_meals', (lists.ledger_meals || []).filter((r) => r.id !== id)); }
export interface RawUpdate { id: string; type: string; actorRole?: string; text?: string | null; metadata?: Record<string, unknown>; at: number }
const updates: (RawUpdate & { actionId: string })[] = /empty/.test(q) ? [] : [
  { id: 'u1', actionId: 'a1', type: 'status', actorRole: 'system', metadata: { toStatus: 'in_progress' }, at: Date.now() - 26 * 3600e3 },
  { id: 'u2', actionId: 'a1', type: 'comment', actorRole: 'owner', text: 'Draft done — waiting for Tom’s numbers before it goes.', at: Date.now() - 3 * 3600e3 },
];
const upSubs = new Set<() => void>();
export function watchActionUpdates(_u: string, actionId: string, cb: (list: RawUpdate[]) => void): () => void {
  const f = () => cb(updates.filter((x) => x.actionId === actionId));
  upSubs.add(f); setTimeout(f, 0); return () => upSubs.delete(f);
}
export async function addActionNote(_u: string, actionId: string, text: string): Promise<void> {
  updates.push({ id: 'u' + Date.now(), actionId, type: 'comment', actorRole: 'owner', text, at: Date.now() }); upSubs.forEach((f) => f());
}
// an Action's photos and PDFs, kept in memory
type Raw = Record<string, unknown> & { id: string };
const media: Record<string, Raw[]> = {};
const mediaParts: Record<string, string[]> = {};
const mediaSubs = new Set<() => void>();
const mediaPing = () => mediaSubs.forEach((f) => f());
export function watchActionMedia(actionId: string, kind: 'photos' | 'files', cb: (list: Raw[]) => void): () => void {
  const f = () => cb(media[actionId + '/' + kind] || []);
  mediaSubs.add(f); setTimeout(f, 0); return () => mediaSubs.delete(f);
}
export async function actionFileData(_a: string, fileId: string): Promise<string> { return (mediaParts[fileId] || []).join(''); }
export async function addActionPhoto(uid: string, actionId: string, data: string): Promise<void> {
  const k = actionId + '/photos';
  media[k] = [...(media[k] || []), { id: 'ph' + Date.now(), data, mediaType: 'image/jpeg', byUid: uid, createdAt: new Date().toISOString() }]; mediaPing();
}
export async function deleteActionPhoto(actionId: string, photoId: string): Promise<void> {
  const k = actionId + '/photos'; media[k] = (media[k] || []).filter((x) => x.id !== photoId); mediaPing();
}
export async function addActionFile(uid: string, actionId: string, f: { name: string; size: number; parts: string[] }): Promise<void> {
  const k = actionId + '/files', id = 'fl' + Date.now();
  mediaParts[id] = f.parts;
  media[k] = [...(media[k] || []), { id, name: f.name, size: f.size, mediaType: 'application/pdf', parts: f.parts.length, byUid: uid, createdAt: new Date().toISOString() }]; mediaPing();
}
export async function deleteActionFile(actionId: string, fileId: string): Promise<void> {
  const k = actionId + '/files'; media[k] = (media[k] || []).filter((x) => x.id !== fileId); delete mediaParts[fileId]; mediaPing();
}
export async function saveChecklist(actionId: string, items: unknown[]): Promise<void> {
  await saveActionChange('', actionId, { checklist: items }, []);
}
export async function createPin(): Promise<void> {}
export async function deleteAction(actionId: string): Promise<void> {
  actions = actions.filter((c) => c.id !== actionId); older = older.filter((c) => c.id !== actionId); emit();
}
export async function restoreAction(a: Action): Promise<void> {
  if (a.date === T0) actions = [...actions, a]; else older = [...older, a]; emit();
}
export async function ensureReminderTz(): Promise<void> {}
export async function dropGroupOrder(): Promise<void> {}

type RecName = 'ledger_conversations' | 'ledger_matters';
const recSubs = new Set<() => void>();
export function watchRecord<T>(name: RecName, id: string, cb: (v: (T & { id: string }) | null) => void): () => void {
  const f = () => cb(((lists[name] || []).find((r) => r.id === id) as unknown as T & { id: string }) || null);
  recSubs.add(f); setTimeout(f, 0); return () => recSubs.delete(f);
}
export async function getRecord<T>(name: RecName, id: string): Promise<(T & { id: string }) | null> {
  return ((lists[name] || []).find((r) => r.id === id) as unknown as T & { id: string }) || null;
}
export type CommsName = 'ledger_conversations' | 'ledger_matters' | 'ledger_people' | 'ledger_sj' | 'ledger_priorities' | 'ledger_focus' | 'ledger_life_context';
export async function patchRecord(name: CommsName, id: string, patch: Record<string, unknown>): Promise<void> {
  lists[name] = (lists[name] || []).map((r) => (r.id === id ? { ...r, ...patch } : r)); recSubs.forEach((f) => f()); listSubs.forEach((f) => f());
}
let nextId = 1;
export function newRecordId(_n: CommsName): string { return 'r' + Date.now().toString(36) + (nextId++); }
export async function setRecord(name: CommsName, id: string, rec: Record<string, unknown>): Promise<void> {
  lists[name] = [...(lists[name] || []).filter((r) => r.id !== id), { ...rec, id }]; recSubs.forEach((f) => f()); listSubs.forEach((f) => f());
}
export async function deleteRecord(name: 'ledger_people' | 'ledger_priorities' | 'ledger_focus' | 'ledger_life_context', id: string): Promise<void> {
  lists[name] = (lists[name] || []).filter((r) => r.id !== id); listSubs.forEach((f) => f());
}

let pastPlans: Record<string, Plan> = /empty/.test(q) ? {} : {
  [D(-1)]: { date: D(-1), trainingTypes: ['resistance'], trainingDetails: { resistance: { activityTime: '07:00', durationMin: 60 } }, planReviewedAt: iso, roadblocks: 'Client day in town' },
  [D(2)]: { date: D(2), sweep: { items: [{ id: 'w0', name: 'Dan (padel)', channel: 'Text', done: false, doneAt: null, at: iso }] } },
};
// ?wordkept: eight signed mornings, for Me → Progress's Word kept card
if (/wordkept/.test(q)) {
  const at = (n: number, h = 17) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
  const sig = (n: number, commits: { k: string; t: string }[]) => ({ v: 1, w: 320, h: 120, strokes: [[20, 80, 60, 40, 100, 90, 140, 50]], signedAt: at(n, 7), commits });
  older = older.concat([
    { id: 'wk1', title: 'Henderson pitch deck', date: D(-1), status: 'planned', category: 'work', createdAt: '7' },
    { id: 'wk2', title: 'Payroll export', date: D(6), status: 'planned', category: 'work', createdAt: '8' },
    { id: 'wk3', title: 'Call Mum', date: D(6), status: 'completed', completedAt: at(6), category: 'family', createdAt: '9' },
    { id: 'wk4', title: 'Inbox to zero', date: D(5), status: 'completed', completedAt: at(4), category: 'work', createdAt: '10' },
    { id: 'wk5', title: 'Payroll export', date: D(4), status: 'planned', category: 'work', createdAt: '11' },
    { id: 'wk6', title: 'Book the dentist', date: D(3), status: 'completed', completedAt: at(3), category: 'personal', createdAt: '12' },
    { id: 'wk7', title: 'Payroll export', date: D(2), status: 'planned', category: 'work', createdAt: '13' },
  ] as Action[]);
  pastPlans = {
    ...pastPlans,
    [D(8)]: { date: D(8), primeSignature: { v: 1, w: 320, h: 120, strokes: [[10, 10, 50, 50]], signedAt: at(8, 7) } },
    [D(6)]: { date: D(6), trainingDetails: { cardio: { completed: true } }, primeSignature: sig(6, [{ k: 'a:wk1', t: 'Henderson pitch deck' }, { k: 'a:wk2', t: 'Payroll export' }, { k: 'a:wk3', t: 'Call Mum' }, { k: 't:cardio', t: 'Cardio' }]) },
    [D(5)]: { date: D(5), primeSignature: sig(5, [{ k: 'a:wk1', t: 'Henderson pitch deck' }, { k: 'a:wk4', t: 'Inbox to zero' }, { k: 't:resistance', t: 'Strength' }]) },
    [D(4)]: { date: D(4), trainingDetails: { resistance: { completed: true } }, primeSignature: sig(4, [{ k: 'a:wk5', t: 'Payroll export' }, { k: 'a:gone', t: 'Sort the garage' }]) },
    [D(3)]: { date: D(3), primeSignature: sig(3, [{ k: 'a:wk6', t: 'Book the dentist' }]) },
    [D(2)]: { date: D(2), primeSignature: sig(2, [{ k: 'a:wk7', t: 'Payroll export' }, { k: 'a:wk1', t: 'Henderson pitch deck' }]) },
    [D(1)]: { ...(pastPlans[D(1)] || { date: D(1) }), primeSignature: sig(1, [{ k: 'a:b2', t: 'Reply to Priya about the Lisbon offsite' }]) },
  } as Record<string, Plan>;
}
const planSubs = new Set<() => void>();
export function watchPlans(_from: string, _to: string, cb: (plans: Record<string, Plan>) => void): () => void {
  const f = () => cb({ ...pastPlans, ...(plan ? { [T0]: plan } : {}) });
  planSubs.add(f); subs.plan.add(f as unknown as L<Plan | null>); setTimeout(f, 0);
  return () => { planSubs.delete(f); subs.plan.delete(f as unknown as L<Plan | null>); };
}
export async function createRecord(): Promise<void> {}
export async function setAction(id: string, rec: Omit<Action, 'id'>): Promise<void> {
  const all = [...actions, ...older].filter((c) => c.id !== id);
  all.push({ ...rec, id } as Action);
  actions = all.filter((c) => c.date === T0); older = all.filter((c) => c.date !== T0); emit();
}
export async function setPresetField(field: string, value: unknown): Promise<void> {
  presets = { ...((presets || {}) as object), [field]: value } as Presets; preSubs.forEach((f) => f(presets));
}
