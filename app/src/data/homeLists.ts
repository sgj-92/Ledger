// Home's lists, daily-task setup, several-at-once, checklist moves, watches and photos (index.html
// openListNew, dailySave, openDailyRepeat, hbSubmit, hrMoveItemsToDay, hrSetWatch, photoSection).
// Each write sends the keys its rule in firestore.rules allows; history entries take the
// server's time. core/homeLists.ts builds the records.
import {
  collection, deleteDoc, doc, getDocFromServer, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from '@react-native-firebase/firestore';

import { db, queued } from './firebase';
import type { HomeItem, HomeReq } from '../core/home';
import { itemDoc } from '../core/home';
import type { Repeat } from '../core/homeLists';
import { movedItemDoc, moveTargetDoc, sortRepeats, watchDoc, watchDocId, watchKey } from '../core/homeLists';
import type { ActionPhoto } from '../core/media';
import { photosOf } from '../core/media';

type Stop = () => void;
const REQ = 'ledger_home_requests', DAILY = 'ledger_home_daily';
const rq = (id: string) => doc(db(), REQ, id);
const entry = (me: string, type: string, text: string | null, meta: Record<string, unknown>) =>
  ({ type, actorUid: me, text: text || null, createdAt: serverTimestamp(), metadata: meta || {} });

// ---- a list for everyone: the list and what's on it, in one write (no entry: it tells nobody) ----
export const newListId = () => 'L' + doc(collection(db(), REQ)).id.slice(0, 30);
export function createList(id: string, rec: Record<string, unknown>, me: string, lines: string[]): Promise<void> {
  const b = writeBatch(db()), now = new Date().toISOString();
  b.set(rq(id), rec);
  lines.slice(0, 60).forEach((t, i) => b.set(doc(collection(db(), REQ, id, 'items')), itemDoc(me, t, i + 1, now)));
  return queued(b.commit());
}

// ---- daily tasks' setup and repeats ----
export function saveDailyCfg(uid: string, w: { mode: 'update' | 'set'; data: Record<string, unknown> }): Promise<void> {
  const ref = doc(db(), DAILY, uid);
  return queued(w.mode === 'update' ? updateDoc(ref, w.data) : setDoc(ref, w.data));
}
export function watchRepeats(uid: string, cb: (l: Repeat[]) => void): Stop {
  return onSnapshot(collection(db(), DAILY, uid, 'repeats'),
    (s) => cb(sortRepeats(s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as Repeat))), () => cb([]));
}
export function saveRepeat(uid: string, repId: string | null, rec: Record<string, unknown>): Promise<void> {
  const ref = repId ? doc(db(), DAILY, uid, 'repeats', repId) : doc(collection(db(), DAILY, uid, 'repeats'));
  return queued(setDoc(ref, rec));
}
export const deleteRepeat = (uid: string, repId: string) => queued(deleteDoc(doc(db(), DAILY, uid, 'repeats', repId)));

// ---- a checklist's items to another day ----
async function topOf(rid: string): Promise<number> {
  try {
    const s = await getDocs(collection(db(), REQ, rid, 'items'));
    return s.docs.reduce((m, d) => Math.max(m, Number((d.data() as { order?: number }).order) || 0), 0);
  } catch { return 0; }
}
// into that day's list between the same two people (target), or a new one like this one; the
// items leave this list in the same write. A daily list moves into that person's day.
export async function moveItems(r: HomeReq, its: HomeItem[], date: string, me: string, target: HomeReq | null, dailyRec: Record<string, unknown> | null): Promise<boolean> {
  const now = new Date().toISOString(), b = writeBatch(db());
  let tid: string, top = 0;
  if (r.kind === 'daily') {
    tid = 'D' + r.dailyUid + date.replace(/-/g, '');
    if (dailyRec) b.set(rq(tid), dailyRec);
    else top = await topOf(tid);
  } else if (target) {
    tid = target.id; top = await topOf(tid);
  } else {
    const ref = doc(collection(db(), REQ));
    tid = ref.id;
    b.set(ref, moveTargetDoc(r, me, date, now));
    b.set(doc(db(), REQ, tid, 'updates', 'created'), entry(me, 'created', null, { timing: 'date', date, onBehalf: r.requesterUid !== me }));
  }
  its.forEach((it, i) => {
    b.set(doc(collection(db(), REQ, tid, 'items')), movedItemDoc(it, top + i + 1, me, now, r.kind === 'daily' ? String(r.dailyDate || '') : null));
    b.delete(doc(db(), REQ, r.id, 'items', it.id));
  });
  try { await b.commit(); return true; } catch { return false; }
}
// a request's own items, read once (a sheet that moves them)
export function watchItemsOnce(rid: string, cb: (l: HomeItem[]) => void): Stop {
  return onSnapshot(collection(db(), REQ, rid, 'items'), (s) => cb(s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as HomeItem)), () => cb([]));
}

// ---- several at once: requests and their "created" entries, a chunk at a time ----
export const newReqId = () => doc(collection(db(), REQ)).id;
export const newBatchId = () => doc(collection(db(), 'ledger_home_batches')).id;
export async function writeChunk(me: string, rows: { id: string; rec: Record<string, unknown>; meta: Record<string, unknown> }[]): Promise<boolean> {
  const b = writeBatch(db());
  rows.forEach((x) => {
    b.set(rq(x.id), x.rec);
    b.set(doc(db(), REQ, x.id, 'updates', 'created'), entry(me, 'created', null, x.meta));
  });
  try { await b.commit(); return true; } catch { return false; }
}
// after a failed or unknown write: which of these exist (so nothing is made twice)
export async function exists(id: string): Promise<boolean> {
  try { return (await getDocFromServer(rq(id))).exists(); } catch { return false; }
}
// one summary per list, so the server sends each person one notification
export function announce(docId: string, rec: Record<string, unknown>): Promise<void> {
  return setDoc(doc(db(), 'ledger_home_batches', docId), rec).catch(() => {});
}

// ---- tell me when it's ticked / done: mine only ----
export function watchMyWatches(me: string, homeId: string, cb: (keys: Record<string, true>) => void): Stop {
  return onSnapshot(query(collection(db(), 'ledger_home_watches'), where('uid', '==', me), where('homeId', '==', homeId)), (s) => {
    const o: Record<string, true> = {};
    s.docs.forEach((d) => { const w = d.data() as { requestId?: string; itemId?: string | null }; o[watchKey(String(w.requestId), w.itemId || null)] = true; });
    cb(o);
  }, () => cb({}));
}
export async function setWatch(me: string, homeId: string, rid: string, iid: string | null, on: boolean): Promise<boolean> {
  const ref = doc(db(), 'ledger_home_watches', watchDocId(me, rid, iid));
  try {
    if (on) await setDoc(ref, watchDoc(me, homeId, rid, iid, new Date().toISOString()));
    else await deleteDoc(ref);
    return true;
  } catch { return false; }
}

// ---- photos on a request ----
export function watchReqPhotos(rid: string, cb: (l: ActionPhoto[]) => void): Stop {
  return onSnapshot(query(collection(db(), REQ, rid, 'photos'), orderBy('createdAt')),
    (s) => cb(photosOf(s.docs.map((d) => ({ ...(d.data() as object), id: d.id })))), () => cb([]));
}
export const addReqPhoto = (rid: string, me: string, data: string) =>
  queued(setDoc(doc(collection(db(), REQ, rid, 'photos')), { data, mediaType: 'image/jpeg', byUid: me, createdAt: new Date().toISOString() }));
export const deleteReqPhoto = (rid: string, pid: string) => queued(deleteDoc(doc(db(), REQ, rid, 'photos', pid)));
