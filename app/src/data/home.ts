// Home's reads and writes (index.html startHomeData, hrWrite, hrAccept, reconcileHome …). Home is
// a shared namespace: ledger_home_* under firestore.rules, readable by the people at Home.
// Membership is confirmed from the server before anything else is read, and each write sends
// exactly the keys its rule allows (core/home.ts builds them).
import { getApp } from '@react-native-firebase/app';
import {
  collection, deleteDoc, doc, getDocFromServer, getFirestore, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from '@react-native-firebase/firestore';
import { Alert } from 'react-native';

import type { DailyCfg, HomeEntry, HomeItem, HomeMember, HomeReq, MealsDoc, Ongoing, Template } from '../core/home';
import { summary } from '../core/home';

const db = () => getFirestore(getApp());
type Stop = () => void;
const REQ = 'ledger_home_requests';
const rq = (id: string) => doc(db(), REQ, id);

let lastAlert = 0;
function queued(p: Promise<unknown>): Promise<void> {
  p.catch(() => {
    if (Date.now() - lastAlert < 10000) return;
    lastAlert = Date.now();
    Alert.alert('Couldn’t save', 'Home didn’t accept that change. Check it in Ledger, and try again.');
  });
  return Promise.resolve();
}
const atOf = (c: unknown): Date => {
  const x = c as { toDate?: () => Date } | string | undefined;
  if (x && typeof x === 'object' && typeof x.toDate === 'function') return x.toDate();
  return typeof x === 'string' ? new Date(x) : new Date();
};

// undefined: no answer yet (a cached "missing" isn't one); null: not at Home
export function watchMember(uid: string, cb: (m: HomeMember | null | undefined) => void): Stop {
  return onSnapshot(doc(db(), 'ledger_home_members', uid), { includeMetadataChanges: true }, (d) => {
    if (d.metadata.hasPendingWrites) return;
    if (d.metadata.fromCache && !d.exists()) return;
    cb(d.exists() ? ({ ...(d.data() as object), uid: d.id } as HomeMember) : null);
  }, () => cb(null));
}
export function watchMembers(homeId: string, cb: (l: HomeMember[]) => void): Stop {
  return onSnapshot(query(collection(db(), 'ledger_home_members'), where('homeId', '==', homeId)),
    (s) => cb(s.docs.map((d) => ({ ...(d.data() as object), uid: d.id }) as HomeMember)), () => {});
}
// several queries, merged by id (a non-admin reads what they're in, and what's shared)
function merged<T extends { id: string }>(qs: ReturnType<typeof query>[], cb: (l: T[]) => void): Stop {
  const parts: T[][] = qs.map(() => []);
  const stops = qs.map((q, i) => onSnapshot(q, (s) => {
    parts[i] = s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as T);
    const byId: Record<string, T> = {};
    parts.forEach((p) => p.forEach((x) => { byId[x.id] = x; }));
    cb(Object.values(byId));
  }, () => {}));
  return () => stops.forEach((f) => f());
}
export function watchRequests(homeId: string, me: string, admin: boolean, cb: (l: HomeReq[]) => void): Stop {
  const c = collection(db(), REQ);
  const qs = admin ? [query(c, where('homeId', '==', homeId))]
    : [query(c, where('homeId', '==', homeId), where('participants', 'array-contains', me)), query(c, where('homeId', '==', homeId), where('visibility', '==', 'home'))];
  return merged<HomeReq>(qs, (l) => cb(l.filter((r) => !r.deletedAt)));
}
export function watchOngoing(homeId: string, me: string, admin: boolean, cb: (l: Ongoing[]) => void): Stop {
  const c = collection(db(), 'ledger_home_ongoing');
  const qs = admin ? [query(c, where('homeId', '==', homeId))]
    : [query(c, where('homeId', '==', homeId), where('participants', 'array-contains', me)), query(c, where('homeId', '==', homeId), where('visibility', '==', 'home'))];
  return merged<Ongoing>(qs, (l) => cb(l.filter((o) => o.status !== 'archived')));
}
export function watchRecurring(homeId: string, me: string, admin: boolean, cb: (l: Template[]) => void): Stop {
  const c = collection(db(), 'ledger_home_recurring');
  const qs = admin ? [query(c, where('homeId', '==', homeId))]
    : ['createdByUid', 'assigneeUid'].map((f) => query(c, where('homeId', '==', homeId), where(f, '==', me))).concat([query(c, where('homeId', '==', homeId), where('visibility', '==', 'home'))]);
  return merged<Template>(qs, cb);
}
export function watchDaily(homeId: string, me: string, admin: boolean, cb: (l: DailyCfg[]) => void): Stop {
  const c = collection(db(), 'ledger_home_daily');
  const q = admin ? query(c, where('homeId', '==', homeId)) : query(c, where('homeId', '==', homeId), where('uid', '==', me));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => ({ ...(d.data() as object), uid: (d.data() as DailyCfg).uid || d.id }) as DailyCfg)), () => {});
}
export function watchMeals(homeId: string, weeks: string[], cb: (m: Record<string, MealsDoc | null>) => void): Stop {
  const got: Record<string, MealsDoc | null> = {};
  const stops = weeks.map((ws) => onSnapshot(doc(db(), 'ledger_home_meals', homeId + '_' + ws), (d) => {
    got[ws] = d.exists() ? (d.data() as MealsDoc) : null;
    cb({ ...got });
  }, () => { got[ws] = null; cb({ ...got }); }));
  return () => stops.forEach((f) => f());
}
export function watchItems(rid: string, cb: (l: HomeItem[]) => void): Stop {
  return onSnapshot(collection(db(), REQ, rid, 'items'), (s) => cb(s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as HomeItem)), () => {});
}
function entries(path: [string, string], cb: (l: HomeEntry[]) => void, onErr: () => void): Stop {
  return onSnapshot(collection(db(), path[0], path[1], 'updates'), (s) => cb(s.docs.map((d) => {
    const x = d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>;
    return { id: d.id, type: String(x.type || ''), actorUid: String(x.actorUid || ''), text: (x.text as string) ?? null, at: atOf(x.createdAt), metadata: (x.metadata as Record<string, unknown>) || {} };
  })), onErr);
}
export const watchUpdates = (rid: string, cb: (l: HomeEntry[]) => void, onErr: () => void) => entries([REQ, rid], cb, onErr);
export const watchOngoingUpdates = (oid: string, cb: (l: HomeEntry[]) => void, onErr: () => void) => entries(['ledger_home_ongoing', oid], cb, onErr);

// ---- writes ----
const entry = (me: string, type: string, text: string | null, meta: Record<string, unknown>) =>
  ({ type, actorUid: me, text: text || null, createdAt: serverTimestamp(), metadata: meta || {} });

// a change and the history entry that says it, together (hrWrite)
export function write(rid: string, me: string, patch: Record<string, unknown>, type: string, text: string | null, meta: Record<string, unknown> = {}, entryId?: string): Promise<void> {
  const b = writeBatch(db());
  b.update(rq(rid), { ...patch, ...summary(me, type, text, new Date().toISOString()) });
  b.set(entryId ? doc(db(), REQ, rid, 'updates', entryId) : doc(collection(db(), REQ, rid, 'updates')), entry(me, type, text, meta));
  return queued(b.commit());
}
export function newId(): string { return doc(collection(db(), REQ)).id; }
export function create(id: string, rec: Record<string, unknown>, me: string, meta: Record<string, unknown>, items: string[]): Promise<void> {
  const b = writeBatch(db()), now = new Date().toISOString();
  b.set(rq(id), rec);
  b.set(doc(db(), REQ, id, 'updates', 'created'), entry(me, 'created', null, meta));
  items.forEach((t, i) => b.set(doc(collection(db(), REQ, id, 'items')), itemRec(me, t, i + 1, now)));
  return queued(b.commit());
}
const itemRec = (me: string, text: string, order: number, nowIso: string) =>
  ({ text: text.slice(0, 200), done: false, order, createdByUid: me, createdAt: nowIso, doneByUid: null, doneAt: null, updatedByUid: me, updatedAt: nowIso });
export function addItems(rid: string, me: string, lines: string[], top: number, giveChecklist: boolean): Promise<void> {
  const b = writeBatch(db()), now = new Date().toISOString();
  lines.forEach((t, i) => b.set(doc(collection(db(), REQ, rid, 'items')), itemRec(me, t, top + i + 1, now)));
  if (giveChecklist) b.update(rq(rid), { hasChecklist: true, updatedAt: now });
  return queued(b.commit());
}
export const updateItem = (rid: string, iid: string, patch: Record<string, unknown>) => queued(updateDoc(doc(db(), REQ, rid, 'items', iid), patch));
export const deleteItem = (rid: string, iid: string) => queued(deleteDoc(doc(db(), REQ, rid, 'items', iid)));
export function deleteItems(rid: string, ids: string[]): Promise<void> {
  const b = writeBatch(db());
  ids.slice(0, 400).forEach((iid) => b.delete(doc(db(), REQ, rid, 'items', iid)));
  return queued(b.commit());
}
// read up to here: quiet if refused, as on the web (it's only a mark)
export const markRead = (rid: string, me: string, at: string) => updateDoc(rq(rid), { ['readAt.' + me]: at }).catch(() => {});
export const setPinned = (rid: string, pinned: boolean) => queued(updateDoc(rq(rid), { pinned, updatedAt: new Date().toISOString() }));
export function softDelete(rid: string, me: string, hadAction: boolean): Promise<void> {
  const b = writeBatch(db()), now = new Date().toISOString();
  b.update(rq(rid), { deletedAt: now, deletedByUid: me, updatedAt: now });
  b.set(doc(db(), REQ, rid, 'updates', 'deleted'), entry(me, 'deleted', null, { hadAction }));
  return queued(b.commit());
}
// a daily list is made with the first thing added to it, in the same write
export function dailyAdd(rid: string, listRec: Record<string, unknown> | null, me: string, lines: string[], top: number): Promise<void> {
  const b = writeBatch(db()), now = new Date().toISOString();
  if (listRec) b.set(rq(rid), listRec);
  lines.forEach((t, i) => b.set(doc(collection(db(), REQ, rid, 'items')), itemRec(me, t, top + i + 1, now)));
  return queued(b.commit());
}

// taken onto his day: one Action, and the request told where it went, if it's still his to take
export async function accept(rid: string, me: string, dateStr: string, action: Record<string, unknown>): Promise<'ok' | 'deleted' | 'taken' | 'failed'> {
  const ref = rq(rid), aid = doc(collection(db(), 'ledger_commitments')).id, now = new Date().toISOString();
  try {
    await runTransaction(db(), async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists() ? (snap.data() as HomeReq) : null;
      if (!cur || cur.deletedAt) throw new Error('deleted');
      if (cur.status !== 'requested' || cur.assigneeUid !== me) throw new Error('taken');
      tx.set(doc(db(), 'ledger_commitments', aid), action);
      tx.update(ref, { status: 'planned', plannedDate: dateStr, linkedActionId: aid, linkedByUid: me, processedAt: now, ...summary(me, 'planned', null, now) });
      tx.set(doc(collection(db(), REQ, rid, 'updates')), entry(me, 'planned', null, { toDate: dateStr }));
    });
    return 'ok';
  } catch (e) {
    const m = (e as Error).message;
    return m === 'deleted' || m === 'taken' ? m : 'failed';
  }
}
export async function claim(rid: string, me: string): Promise<'ok' | 'deleted' | 'taken' | 'failed'> {
  const ref = rq(rid), now = new Date().toISOString();
  try {
    await runTransaction(db(), async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists() ? (snap.data() as HomeReq) : null;
      if (!cur || cur.deletedAt) throw new Error('deleted');
      if (cur.assigneeUid) throw new Error('taken');
      const parts = [...(cur.participants || [])];
      if (!parts.includes(me)) parts.push(me);
      tx.update(ref, { assigneeUid: me, participants: parts, ...summary(me, 'claimed', null, now) });
      tx.set(doc(db(), REQ, rid, 'updates', 'claimed'), entry(me, 'claimed', null, {}));
    });
    return 'ok';
  } catch (e) {
    const m = (e as Error).message;
    return m === 'deleted' || m === 'taken' ? m : 'failed';
  }
}
// one request brought back in step with his Action, checked again inside the transaction
export async function reconcile(rid: string, me: string, plan: (cur: HomeReq) => { patch: Record<string, unknown>; events: [string, Record<string, unknown>][] } | null): Promise<void> {
  const ref = rq(rid);
  await runTransaction(db(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists() || (snap.data() as HomeReq).deletedAt) return;
    const w = plan({ ...(snap.data() as HomeReq), id: rid });
    if (!w) return;
    tx.update(ref, { ...w.patch, ...summary(me, w.events[w.events.length - 1][0], null, new Date().toISOString()) });
    w.events.forEach((e, i) => tx.set(doc(collection(db(), REQ, rid, 'updates')), entry(me, e[0], null, { order: i, ...e[1] })));
  });
}
// the week's meals: a merge into its record, made with its people the first time
export function mealsWrite(homeId: string, ws: string, me: string, exists: boolean, people: { id: string; name: string }[], patch: Record<string, unknown>): Promise<void> {
  const now = new Date().toISOString();
  const base: Record<string, unknown> = { homeId, weekStart: ws, updatedAt: now, updatedByUid: me };
  if (!exists) { base.createdAt = now; if (!patch.people) base.people = people; }
  return queued(setDoc(doc(db(), 'ledger_home_meals', homeId + '_' + ws), { ...base, ...patch }, { merge: true }));
}
// an update on an ongoing task (ogPost): a comment, or no longer waiting (with its patch)
export function ongoingPost(oid: string, me: string, type: string, text: string | null, meta: Record<string, unknown> = {}, patch: Record<string, unknown> = {}): Promise<void> {
  const b = writeBatch(db()), now = new Date().toISOString();
  const sum = type === 'comment' ? String(text || '') : (type === 'waiting' ? 'Waiting on ' : 'No longer waiting on ') + String(meta.on || '');
  b.update(doc(db(), 'ledger_home_ongoing', oid), {
    ...patch, latestUpdateAt: now, latestUpdateByUid: me, latestUpdateType: type, latestUpdateText: sum.slice(0, 140), updatedAt: now, updatedByUid: me,
  });
  b.set(doc(collection(db(), 'ledger_home_ongoing', oid, 'updates')), entry(me, type, text, meta));
  return queued(b.commit());
}
// finished, or reopened (ogWrite; an admin's)
export const ongoingStatus = (oid: string, me: string, done: boolean) =>
  queued(updateDoc(doc(db(), 'ledger_home_ongoing', oid), { status: done ? 'done' : 'active', doneAt: done ? new Date().toISOString() : null, updatedAt: new Date().toISOString(), updatedByUid: me }));
// a step passed to someone new: they see the ongoing task it's part of (ogWrite; an admin's)
export const ongoingPeople = (oid: string, me: string, participants: string[]) =>
  queued(updateDoc(doc(db(), 'ledger_home_ongoing', oid), { participants, updatedAt: new Date().toISOString(), updatedByUid: me }));
// his Action, asked of the server (not on today's list or the unfinished ones): the record,
// null when it's gone, undefined when the server couldn't say
export async function actionFromServer(id: string): Promise<Record<string, unknown> | null | undefined> {
  try {
    const d = await getDocFromServer(doc(db(), 'ledger_commitments', id));
    return d.exists() ? ({ ...(d.data() as object), id: d.id }) : null;
  } catch { return undefined; }
}
