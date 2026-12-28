// DESIGN PREVIEW ONLY. Metro uses this file instead of home.ts when the app is bundled for the
// web (`npm run preview`): made-up people and requests at Home, in memory. Never part of the
// iPhone app. The same exports as home.ts; writes change the data here and notify listeners.
// ?nohome shows the not-at-Home state.
import type { DailyCfg, HomeEntry, HomeItem, HomeMember, HomeReq, MealsDoc, Ongoing, Template } from '../core/home';
import { dailyId, mealsWeeks, summary } from '../core/home';
import { addDays, todayStr } from '../core/dates';

type Stop = () => void;
const q = typeof window !== 'undefined' ? window.location.search : '';
const ME = 'preview-owner', ABI = 'abi', MAGDA = 'magda';
const T0 = todayStr();
const ago = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
const D = (n: number) => addDays(T0, n);

let members: HomeMember[] = [
  { uid: ME, homeId: ME, role: 'admin', status: 'active', displayName: 'Shaun' },
  { uid: ABI, homeId: ME, role: 'admin', status: 'active', displayName: 'Abi' },
  { uid: MAGDA, homeId: ME, role: 'member', status: 'active', displayName: 'Magda', label: 'Nanny' },
];
const base = (id: string, x: Partial<HomeReq>): HomeReq => ({
  id, homeId: ME, text: '', requesterUid: ABI, assigneeUid: ME, createdByUid: x.requesterUid || ABI, participants: [ME, ABI, MAGDA], visibility: 'home',
  status: 'requested', requestedTiming: 'none', createdAt: ago(30), updatedAt: ago(30), latestUpdateAt: ago(30), latestUpdateByUid: x.requesterUid || ABI,
  latestUpdateType: 'created', readAt: {}, ...x,
});
let reqs: HomeReq[] = [
  base('r1', { text: 'Book the boiler service', why: 'It’s due before the winter.', requestedTiming: 'week', createdAt: ago(50) }),
  base('r2', { text: 'Pick up the dry cleaning', requestedTiming: 'today', createdAt: ago(3), latestCommentAt: ago(1), latestCommentByUid: ABI, latestCommentText: 'It’s the blue coat too',
    latestUpdateType: 'comment', latestUpdateAt: ago(1) }),
  base('r3', { text: 'Take Sam to football', requesterUid: ME, assigneeUid: MAGDA, createdByUid: ME, requestedTiming: 'date', requestedDate: D(-1), status: 'planned', plannedDate: D(-1),
    latestUpdateByUid: MAGDA, latestUpdateType: 'planned', latestUpdateAt: ago(20) }),
  base('r4', { text: 'Clear out the garage', requesterUid: ME, assigneeUid: ABI, createdByUid: ME, requestedTiming: 'date', requestedDate: D(3), hasChecklist: true }),
  base('r5', { text: 'Renew the parking permit', requesterUid: ME, assigneeUid: ME, createdByUid: ME, requestedTiming: 'date', requestedDate: D(1) }),
  base('r6', { text: 'Bins out', requesterUid: ABI, assigneeUid: MAGDA, status: 'done', latestUpdateByUid: MAGDA, latestUpdateType: 'status', latestUpdateAt: ago(5) }),
  base('r7', { text: 'Water the plants', requesterUid: ABI, assigneeUid: null, requestedTiming: 'today', createdAt: ago(2), recurringId: 't1' }),
  base('r8', { text: 'Ring the school about the trip form', requesterUid: ABI, assigneeUid: ABI, createdByUid: ABI, ongoingId: 'o1', requestedTiming: 'date', requestedDate: D(2) }),
  base('L1', { text: 'Food shopping', kind: 'list', pinned: true, requesterUid: ABI, assigneeUid: null, hasChecklist: true, requestedTiming: 'none' }),
  base('L2', { text: 'Things for the holiday', kind: 'list', requesterUid: ME, createdByUid: ME, assigneeUid: null, hasChecklist: true }),
  base(dailyId(MAGDA, T0), { text: 'Daily tasks', kind: 'daily', dailyUid: MAGDA, dailyDate: T0, requesterUid: MAGDA, assigneeUid: MAGDA, createdByUid: ME, participants: [MAGDA, ME],
    visibility: 'private', hasChecklist: true, requestedTiming: 'date', requestedDate: T0 }),
];
if (/nohome/.test(q)) members = [];
const it = (id: string, text: string, order: number, done = false, extra: Partial<HomeItem> = {}): HomeItem =>
  ({ id, text, order, done, createdByUid: ABI, createdAt: ago(10), doneByUid: done ? MAGDA : null, doneAt: done ? ago(2) : null, ...extra });
const items: Record<string, HomeItem[]> = {
  r4: [it('i1', 'Bikes to the shed', 1, true), it('i2', 'Paint tins to the tip', 2), it('i3', 'Sort the boxes', 3)],
  L1: [it('f1', 'Milk', 1, false, { shop: 'Aldi' }), it('f2', 'Bananas', 2, false, { shop: 'Aldi', recipes: ['Banana bread'] }), it('f3', 'Bread', 3, false, { starred: true, shop: 'Tesco' }),
    it('f4', 'Coffee', 4), it('f5', 'Eggs', 5, true, { recipes: ['Banana bread'] }), it('f6', 'Pasta', 6, false, { shop: 'Tesco', recipes: ['Lasagne'] }), it('f7', 'Onions', 7, false, { shop: 'Aldi', recipes: ['Lasagne', 'Curry'] })],
  L2: [],
  [dailyId(MAGDA, T0)]: [it('d1', 'Kids’ washing', 1, true), it('d2', 'Hoover upstairs', 2), it('d3', 'Change the beds', 3, false, { carriedFrom: D(-1) })],
};
const en = (type: string, actorUid: string, h: number, text: string | null = null, metadata: Record<string, unknown> = {}): HomeEntry =>
  ({ id: Math.random().toString(36).slice(2), type, actorUid, text, at: new Date(Date.now() - h * 3600000), metadata });
const updates: Record<string, HomeEntry[]> = {
  r1: [en('created', ABI, 50)],
  r2: [en('created', ABI, 3), en('comment', ABI, 1, 'It’s the blue coat too')],
  r3: [en('created', ME, 30), en('planned', MAGDA, 20, null, { toDate: D(-1) })],
  r6: [en('created', ABI, 30), en('status', MAGDA, 5, null, { status: 'done' })],
};
let ongoing: Ongoing[] = [
  { id: 'o1', title: 'Sam’s school trip', why: 'Forms and money by the 20th.', createdByUid: ABI, visibility: 'home', participants: [ME, ABI], status: 'active', stepOrder: ['r8'],
    createdAt: ago(80), waiting: { on: 'the school office', since: D(-2), chaseBy: D(0), byUid: ABI } },
];
const ogUpdates: Record<string, HomeEntry[]> = { o1: [en('waiting', ABI, 40, null, { on: 'the school office', chaseBy: D(0) })] };
const recurring: Template[] = [
  { id: 't1', title: 'Water the plants', createdByUid: ABI, mode: 'anyone', visibility: 'home', schedule: { freq: 'weekdays', days: [1, 3, 5], startDate: D(-30) }, status: 'active' },
  { id: 't2', title: 'Bins out', createdByUid: ABI, mode: 'person', assigneeUid: MAGDA, visibility: 'home', schedule: { freq: 'weekly', days: [3], startDate: D(-30), time: '19:00' }, status: 'active' },
];
const daily: DailyCfg[] = [{ uid: MAGDA, status: 'active', notifyTime: '08:30' }];
const [w0] = mealsWeeks(T0);
const meals: Record<string, MealsDoc | null> = {
  [w0]: { people: [{ id: 'p1', name: 'Abi' }, { id: 'p2', name: 'Sam' }, { id: 'p3', name: 'Max' }], days: {} },
};
['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].forEach((d, i) => {
  meals[w0]!.days![d] = { meals: { p1: { d: ['Salmon and greens', 'Chilli', 'Stir fry', 'Risotto', 'Pizza', 'Roast chicken', 'Leftovers'][i] }, p2: { b: 'Porridge', l: 'Packed lunch', d: 'Pasta' } }, cooks: { d: i % 2 ? ME : MAGDA } };
});

const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
function live(fn: () => void): Stop { const f = () => setTimeout(fn, 0); subs.add(f); f(); return () => { subs.delete(f); }; }
const R = (id: string) => reqs.find((r) => r.id === id);
// a patch with dotted keys (readAt.me), as Firestore applies it
function apply(r: Record<string, unknown>, patch: Record<string, unknown>) {
  Object.keys(patch).forEach((k) => {
    const p = k.split('.');
    if (p.length === 2) r[p[0]] = { ...((r[p[0]] as object) || {}), [p[1]]: patch[k] };
    else r[k] = patch[k];
  });
}
function patchReq(id: string, patch: Record<string, unknown>) {
  reqs = reqs.map((r) => { if (r.id !== id) return r; const n = { ...r } as Record<string, unknown>; apply(n, patch); return n as unknown as HomeReq; });
}
const addEntry = (rid: string, me: string, type: string, text: string | null, meta: Record<string, unknown>) => {
  (updates[rid] = updates[rid] || []).push({ id: Math.random().toString(36).slice(2), type, actorUid: me, text, at: new Date(), metadata: meta });
};

export function watchMember(uid: string, cb: (m: HomeMember | null | undefined) => void): Stop {
  return live(() => cb(members.find((m) => m.uid === uid) || null));
}
export const watchMembers = (_h: string, cb: (l: HomeMember[]) => void) => live(() => cb([...members]));
export const watchRequests = (_h: string, _m: string, _a: boolean, cb: (l: HomeReq[]) => void) => live(() => cb(reqs.filter((r) => !r.deletedAt)));
export const watchOngoing = (_h: string, _m: string, _a: boolean, cb: (l: Ongoing[]) => void) => live(() => cb(ongoing.filter((o) => o.status !== 'archived')));
export const watchRecurring = (_h: string, _m: string, _a: boolean, cb: (l: Template[]) => void) => live(() => cb([...recurring]));
export const watchDaily = (_h: string, _m: string, _a: boolean, cb: (l: DailyCfg[]) => void) => live(() => cb([...daily]));
export const watchMeals = (_h: string, weeks: string[], cb: (m: Record<string, MealsDoc | null>) => void) =>
  live(() => { const o: Record<string, MealsDoc | null> = {}; weeks.forEach((w) => { o[w] = meals[w] ? JSON.parse(JSON.stringify(meals[w])) : null; }); cb(o); });
export const watchItems = (rid: string, cb: (l: HomeItem[]) => void) => live(() => cb([...(items[rid] || [])]));
export const watchUpdates = (rid: string, cb: (l: HomeEntry[]) => void, _e: () => void) => live(() => cb([...(updates[rid] || [])]));
export const watchOngoingUpdates = (oid: string, cb: (l: HomeEntry[]) => void, _e: () => void) => live(() => cb([...(ogUpdates[oid] || [])]));

export async function write(rid: string, me: string, patch: Record<string, unknown>, type: string, text: string | null, meta: Record<string, unknown> = {}): Promise<void> {
  patchReq(rid, { ...patch, ...summary(me, type, text, new Date().toISOString()) });
  addEntry(rid, me, type, text, meta);
  emit();
}
export const newId = () => 'n' + Date.now() + Math.random().toString(36).slice(2, 6);
export async function create(id: string, rec: Record<string, unknown>, me: string, meta: Record<string, unknown>, lines: string[]): Promise<void> {
  reqs = [...reqs, { ...(rec as unknown as HomeReq), id }];
  addEntry(id, me, 'created', null, meta);
  items[id] = lines.map((t, i) => it(newId(), t, i + 1, false, { createdByUid: me }));
  emit();
}
export async function addItems(rid: string, me: string, lines: string[], top: number, giveChecklist: boolean): Promise<void> {
  items[rid] = [...(items[rid] || []), ...lines.map((t, i) => it(newId(), t, top + i + 1, false, { createdByUid: me, createdAt: new Date().toISOString() }))];
  if (giveChecklist) patchReq(rid, { hasChecklist: true });
  emit();
}
export async function updateItem(rid: string, iid: string, patch: Record<string, unknown>): Promise<void> {
  items[rid] = (items[rid] || []).map((x) => (x.id === iid ? { ...x, ...patch } : x)); emit();
}
export async function deleteItem(rid: string, iid: string): Promise<void> { items[rid] = (items[rid] || []).filter((x) => x.id !== iid); emit(); }
export async function deleteItems(rid: string, ids: string[]): Promise<void> { items[rid] = (items[rid] || []).filter((x) => !ids.includes(x.id)); emit(); }
export async function markRead(rid: string, me: string, at: string): Promise<void> { patchReq(rid, { ['readAt.' + me]: at }); emit(); }
export async function setPinned(rid: string, pinned: boolean): Promise<void> { patchReq(rid, { pinned }); emit(); }
export async function softDelete(rid: string, me: string): Promise<void> { patchReq(rid, { deletedAt: new Date().toISOString(), deletedByUid: me }); emit(); }
export async function dailyAdd(rid: string, listRec: Record<string, unknown> | null, me: string, lines: string[], top: number): Promise<void> {
  if (listRec && !R(rid)) reqs = [...reqs, { ...(listRec as unknown as HomeReq), id: rid }];
  return addItems(rid, me, lines, top, false);
}
export async function accept(rid: string, me: string, dateStr: string): Promise<'ok' | 'deleted' | 'taken' | 'failed'> {
  const r = R(rid);
  if (!r || r.deletedAt) return 'deleted';
  if (r.status !== 'requested' || r.assigneeUid !== me) return 'taken';
  // the preview has no Action to make; it shows planned, as the request would
  patchReq(rid, { status: 'planned', plannedDate: dateStr, ...summary(me, 'planned', null, new Date().toISOString()) });
  addEntry(rid, me, 'planned', null, { toDate: dateStr });
  emit();
  return 'ok';
}
export async function claim(rid: string, me: string): Promise<'ok' | 'deleted' | 'taken' | 'failed'> {
  const r = R(rid);
  if (!r || r.deletedAt) return 'deleted';
  if (r.assigneeUid) return 'taken';
  patchReq(rid, { assigneeUid: me, participants: [...(r.participants || []), me], ...summary(me, 'claimed', null, new Date().toISOString()) });
  addEntry(rid, me, 'claimed', null, {});
  emit();
  return 'ok';
}
export async function reconcile(): Promise<void> {}
export async function mealsWrite(_h: string, ws: string, me: string, _x: boolean, people: { id: string; name: string }[], patch: Record<string, unknown>): Promise<void> {
  const cur = (meals[ws] = meals[ws] || { people, days: {} }) as Record<string, unknown>;
  const merge = (a: Record<string, unknown>, b: Record<string, unknown>) => {
    Object.keys(b).forEach((k) => {
      const v = b[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) { a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}; merge(a[k] as Record<string, unknown>, v as Record<string, unknown>); }
      else a[k] = v;
    });
  };
  merge(cur, { ...patch, updatedByUid: me });
  emit();
}
export async function ongoingPost(oid: string, me: string, type: string, text: string | null, meta: Record<string, unknown> = {}, patch: Record<string, unknown> = {}): Promise<void> {
  (ogUpdates[oid] = ogUpdates[oid] || []).push({ id: newId(), type, actorUid: me, text, at: new Date(), metadata: meta });
  ongoing = ongoing.map((o) => (o.id === oid ? { ...o, ...patch } as Ongoing : o));
  emit();
}
export async function ongoingStatus(oid: string, _me: string, done: boolean): Promise<void> {
  ongoing = ongoing.map((o) => (o.id === oid ? { ...o, status: done ? 'done' : 'active', doneAt: done ? new Date().toISOString() : null } : o)); emit();
}
export async function ongoingPeople(oid: string, _me: string, participants: string[]): Promise<void> {
  ongoing = ongoing.map((o) => (o.id === oid ? { ...o, participants } : o)); emit();
}
export async function actionFromServer(): Promise<Record<string, unknown> | null | undefined> { return undefined; }
