// DESIGN PREVIEW ONLY. Metro uses this file instead of homeLists.ts when the app is bundled for
// the web (`npm run preview`). Lists, moves and several-at-once go through home.web.ts's
// in-memory Home (so the tab shows them); repeats, the daily setup, watches and photos are kept
// here, in memory. Never part of the iPhone app.
import * as hd from './home';
import type { HomeItem, HomeReq } from '../core/home';
import type { Repeat } from '../core/homeLists';
import { sortRepeats, watchKey } from '../core/homeLists';
import type { ActionPhoto } from '../core/media';
import { addDays, todayStr } from '../core/dates';

type Stop = () => void;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
function live(fn: () => void): Stop { const f = () => setTimeout(fn, 0); subs.add(f); f(); return () => { subs.delete(f); }; }
const id = () => 'w' + Date.now() + Math.random().toString(36).slice(2, 6);
const T0 = todayStr();

export const newListId = () => 'L' + id();
export async function createList(rid: string, rec: Record<string, unknown>, me: string, lines: string[]): Promise<void> {
  await hd.create(rid, rec, me, {}, lines.slice(0, 60));
}

const cfg: Record<string, Record<string, unknown>> = { magda: { uid: 'magda', status: 'active', notifyTime: '08:30' } };
export async function saveDailyCfg(uid: string, w: { mode: 'update' | 'set'; data: Record<string, unknown> }): Promise<void> {
  cfg[uid] = { ...(cfg[uid] || {}), ...w.data }; emit();
}
const repeats: Record<string, Repeat[]> = {
  magda: [
    { id: 'p1', text: 'Kids’ washing', schedule: { freq: 'daily', startDate: addDays(T0, -20) }, createdAt: '2026-11-01' },
    { id: 'p2', text: 'Change the beds', schedule: { freq: 'weekdays', days: [1, 4], startDate: addDays(T0, -20) }, starred: true, createdAt: '2026-11-02' },
  ],
};
export const watchRepeats = (uid: string, cb: (l: Repeat[]) => void) => live(() => cb(sortRepeats(repeats[uid] || [])));
export async function saveRepeat(uid: string, repId: string | null, rec: Record<string, unknown>): Promise<void> {
  const l = repeats[uid] || [];
  repeats[uid] = repId ? l.map((x) => (x.id === repId ? { ...(rec as unknown as Repeat), id: repId } : x)) : [...l, { ...(rec as unknown as Repeat), id: id() }];
  emit();
}
export async function deleteRepeat(uid: string, repId: string): Promise<void> { repeats[uid] = (repeats[uid] || []).filter((x) => x.id !== repId); emit(); }

// moves: through home.web.ts, as the app's own writes would land
function itemsOf(rid: string): Promise<HomeItem[]> {
  return new Promise((res) => { let stop: Stop | null = null; stop = hd.watchItems(rid, (l) => { res(l); setTimeout(() => stop && stop(), 0); }); });
}
export async function moveItems(r: HomeReq, its: HomeItem[], date: string, me: string, target: HomeReq | null, dailyRec: Record<string, unknown> | null): Promise<boolean> {
  let tid: string;
  if (r.kind === 'daily') {
    tid = 'D' + r.dailyUid + date.replace(/-/g, '');
    if (dailyRec) await hd.dailyAdd(tid, dailyRec, me, [], 0);
  } else if (target) tid = target.id;
  else {
    tid = hd.newId();
    const now = new Date().toISOString();
    await hd.create(tid, { ...r, id: undefined, requestedTiming: 'date', requestedDate: date, status: 'requested', createdAt: now, hasChecklist: true }, me, {}, []);
  }
  const have = await itemsOf(tid);
  const top = have.reduce((m, x) => Math.max(m, x.order || 0), 0);
  await hd.addItems(tid, me, its.map((x) => x.text), top, false);
  await hd.deleteItems(r.id, its.map((x) => x.id));
  return true;
}
export const watchItemsOnce = (rid: string, cb: (l: HomeItem[]) => void) => hd.watchItems(rid, cb);

export const newReqId = () => hd.newId();
export const newBatchId = () => id();
let failOnce = typeof window !== 'undefined' && /bulkfail/.test(window.location.search);
export async function writeChunk(me: string, rows: { id: string; rec: Record<string, unknown>; meta: Record<string, unknown> }[]): Promise<boolean> {
  if (failOnce) { failOnce = false; return false; }
  for (const x of rows) await hd.create(x.id, x.rec, me, x.meta, []);
  return true;
}
const made = new Set<string>();
export async function exists(rid: string): Promise<boolean> { return made.has(rid); }
export async function announce(): Promise<void> {}

const watches: Record<string, true> = {};
export const watchMyWatches = (_me: string, _h: string, cb: (k: Record<string, true>) => void) => live(() => cb({ ...watches }));
export async function setWatch(_me: string, _h: string, rid: string, iid: string | null, on: boolean): Promise<boolean> {
  if (on) watches[watchKey(rid, iid)] = true; else delete watches[watchKey(rid, iid)];
  emit(); return true;
}

const photos: Record<string, ActionPhoto[]> = {};
export const watchReqPhotos = (rid: string, cb: (l: ActionPhoto[]) => void) => live(() => cb([...(photos[rid] || [])]));
export async function addReqPhoto(rid: string, me: string, data: string): Promise<void> {
  photos[rid] = [...(photos[rid] || []), { id: id(), data, mediaType: 'image/jpeg', byUid: me, createdAt: new Date().toISOString() }]; emit();
}
export async function deleteReqPhoto(rid: string, pid: string): Promise<void> { photos[rid] = (photos[rid] || []).filter((x) => x.id !== pid); emit(); }
