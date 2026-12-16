// Home's lists, daily tasks, several-at-once and a checklist's moves (index.html openListNew,
// openDailySetup, openDailyRepeat, openHomeBulk, hrMoveItemsToDay, hrSetWatch): the records as
// Ledger writes them, key for key, so the same Firestore rules accept them.
import type { HomeCtx, HomeItem, HomeMember, HomeReq, Schedule } from './home';
import { dayWord, isDue, isOpen, isListEditor, itemDoc, shortDay, uniq } from './home';
import { addDays } from './dates';

// ---- standing lists ----
export const LIST_IDEAS = ['Food shopping', 'Food plan for the week'];
export function listIdeas(lists: HomeReq[]): string[] {
  const have = lists.map((r) => String(r.text || '').toLowerCase());
  return LIST_IDEAS.filter((t) => !have.includes(t.toLowerCase()));
}
// a list for everyone: asked by nobody, so making one tells nobody
export function newListDoc(homeId: string, me: string, text: string, pinned: boolean, nowIso: string): Record<string, unknown> {
  return {
    homeId, text: text.replace(/\s+/g, ' ').trim().slice(0, 80), note: null, requestedTiming: 'none', requestedDate: null,
    requesterUid: me, assigneeUid: me, createdByUid: me, participants: [me], visibility: 'home', status: 'requested',
    createdAt: nowIso, updatedAt: nowIso, latestUpdateAt: nowIso, latestUpdateByUid: me, latestUpdateType: 'created', readAt: { [me]: nowIso },
    hasChecklist: true, kind: 'list', pinned,
  };
}

// ---- daily tasks ----
export const DAILY_TIMES: (string | null)[] = [null, '07:00', '08:00', '09:00', '10:00'];
export const dailyTimeLabel = (t: string | null) => (t ? String(Number(t.slice(0, 2))) + ':00' : 'Off');
// the setup, built on the record as it is: an update to one that exists, else the whole record
export function dailyCfgWrite(exists: boolean, homeId: string, uid: string, me: string, tz: string, nowIso: string, patch: Record<string, unknown>):
  { mode: 'update' | 'set'; data: Record<string, unknown> } {
  if (exists) return { mode: 'update', data: { updatedAt: nowIso, updatedByUid: me, ...patch } };
  return {
    mode: 'set',
    data: { homeId, uid, status: 'active', notifyTime: '08:00', timezone: tz, createdByUid: me, createdAt: nowIso, updatedAt: nowIso, updatedByUid: me, ...patch },
  };
}
export const dailyNote = (c: HomeCtx, uid: string, notifyTime: string | null | undefined, name: string) =>
  notifyTime ? 'Each morning, one notification says what’s on ' + (uid === c.me ? 'your' : name + '’s') + ' list.' : 'No morning notification.';

export interface Repeat { id: string; text: string; schedule?: Schedule; starred?: boolean; createdByUid?: string; createdAt?: string }
export const RC_WEEK = [1, 2, 3, 4, 5, 6, 0];          // Monday first
export const RC_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function repeatDays(rep: Repeat | null): number[] {
  if (!rep || !rep.schedule) return RC_WEEK.slice();
  return rep.schedule.freq === 'daily' ? RC_WEEK.slice() : (rep.schedule.days || []).slice();
}
export function repeatDoc(rep: Repeat | null, text: string, days: number[], starred: boolean, me: string, nowIso: string, today: string): Record<string, unknown> {
  const start = rep && rep.schedule && rep.schedule.startDate ? rep.schedule.startDate : today;
  const schedule = days.length === 7 ? { freq: 'daily', startDate: start } : { freq: 'weekdays', days: days.slice().sort(), startDate: start };
  const made = rep ? { createdByUid: rep.createdByUid, createdAt: rep.createdAt } : { createdByUid: me, createdAt: nowIso };
  return { ...made, text: text.replace(/\s+/g, ' ').trim().slice(0, 200), schedule, starred, updatedAt: nowIso, updatedByUid: me };
}
export const sortRepeats = (l: Repeat[]) => [...l].sort((a, b) => ((a.createdAt || '') < (b.createdAt || '') ? -1 : 1));
// a day still to come: the repeating tasks it will bring that aren't on it yet
export function comingRepeats(reps: Repeat[], items: HomeItem[], date: string, today: string): Repeat[] {
  if (date <= today) return [];
  const have = new Set(items.map((x) => x.repeatId).filter(Boolean));
  return reps.filter((x) => !have.has(x.id) && isDue(x.schedule, date));
}

// ---- several at once ----
export const BULK_MAX = 40, BULK_CHUNK = 5;
export type BulkWhen = { kind: 'today' } | { kind: 'none' } | { kind: 'date'; date: string; chosen?: boolean };
export interface BulkRow { id: string; text: string; forUid: string | null; when: BulkWhen | null; saved: boolean }
// an admin writing for the one person who helps at home: them; anyone else's list starts as their own
export function bulkDefaultFor(c: HomeCtx, people: HomeMember[]): string | null {
  const others = people.filter((m) => m.uid !== c.me);
  if (!c.admin) return c.me;
  const helpers = others.filter((m) => m.role === 'member');
  if (helpers.length === 1) return helpers[0].uid;
  return others.length === 1 ? others[0].uid : null;
}
export const whenKind = (w: BulkWhen, today: string) => (w.kind === 'date' && w.date === addDays(today, 1) && !w.chosen ? 'tomorrow' : w.kind);
export function bulkWhenLabel(w: BulkWhen | null, today: string): string {
  if (!w || w.kind === 'none') return 'No date';
  if (w.kind === 'today') return 'Today';
  const d = dayWord(w.date, today);
  return d.charAt(0).toUpperCase() + d.slice(1);
}
export function bulkTiming(w: BulkWhen): { requestedTiming: string; requestedDate: string | null } {
  if (w.kind === 'today') return { requestedTiming: 'today', requestedDate: null };
  if (w.kind === 'none') return { requestedTiming: 'none', requestedDate: null };
  return { requestedTiming: 'date', requestedDate: w.date };
}
export function bulkRequestDoc(homeId: string, me: string, row: BulkRow, forAll: string, whenAll: BulkWhen, note: string, why: string, nowIso: string): Record<string, unknown> {
  const to = row.forUid || forAll, tm = bulkTiming(row.when || whenAll);
  const d: Record<string, unknown> = {
    homeId, text: row.text.trim().slice(0, 280), note: note ? note.slice(0, 500) : null, requestedTiming: tm.requestedTiming, requestedDate: tm.requestedDate,
    requesterUid: me, assigneeUid: to, createdByUid: me, participants: uniq([me, to]), visibility: to === me ? 'home' : 'private',
    status: 'requested', plannedDate: null, linkedActionId: null, createdAt: nowIso, updatedAt: nowIso,
    latestUpdateAt: nowIso, latestUpdateByUid: me, latestUpdateType: 'created', readAt: { [me]: nowIso },
  };
  if (why) d.why = why.slice(0, 300);
  return d;
}
export const bulkCreatedMeta = (row: BulkRow, whenAll: BulkWhen, batchId: string) => {
  const tm = bulkTiming(row.when || whenAll);
  return { timing: tm.requestedTiming, date: tm.requestedDate, batchId };
};
// "3 requests · “before school”", and the button's words
export function bulkSummary(me: string, rows: BulkRow[], forAll: string | null, note: string): { n: number; sub: string; save: string } {
  const live = rows.filter((r) => !r.saved && r.text.trim()), n = live.length;
  const tasks = n > 0 && live.every((r) => (r.forUid || forAll) === me);
  const word = tasks ? (n === 1 ? ' task' : ' tasks') : (n === 1 ? ' request' : ' requests');
  return { n, sub: n + word + (note ? ' · “' + note + '”' : ''), save: n ? (tasks ? 'Add ' : 'Create ') + n + word : 'Nothing to create' };
}
export function bulkDoneToast(c: HomeCtx, saved: BulkRow[], forAll: string, whoOf: (uid: string) => string): string {
  const names: string[] = [];
  saved.forEach((r) => { const w = whoOf(r.forUid || forAll); if (!names.includes(w)) names.push(w); });
  const n = saved.length;
  if (names.join() === 'You') return n + (n === 1 ? ' task' : ' tasks') + ' added to Home';
  return n + (n === 1 ? ' request' : ' requests') + ' sent to ' + names.join(' and ').replace('You', 'you');
}
export function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// ---- a checklist's items to another day ----
export function reqDay(r: HomeReq): string | null {
  if (r.requestedTiming === 'date') return r.requestedDate || null;
  if (r.requestedTiming === 'today' && r.createdAt) {
    const d = new Date(r.createdAt);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  return null;
}
// that day's list between the same two people, if there is one
export function listFor(c: HomeCtx, r: HomeReq, date: string, reqs: HomeReq[]): HomeReq | null {
  return reqs.find((x) => x.id !== r.id && !x.deletedAt && x.homeId === r.homeId && !!x.hasChecklist && reqDay(x) === date
    && x.requesterUid === r.requesterUid && x.assigneeUid === r.assigneeUid && isOpen(x) && isListEditor(c, x)) || null;
}
export function moveTargetDoc(r: HomeReq, me: string, date: string, nowIso: string): Record<string, unknown> {
  const d: Record<string, unknown> = {
    homeId: r.homeId, text: r.text, note: null, requestedTiming: 'date', requestedDate: date, requesterUid: r.requesterUid, assigneeUid: r.assigneeUid,
    createdByUid: me, participants: uniq([r.requesterUid, r.assigneeUid, me]), visibility: r.visibility === 'home' ? 'home' : 'private',
    status: 'requested', plannedDate: null, linkedActionId: null, createdAt: nowIso, updatedAt: nowIso, latestUpdateAt: nowIso, latestUpdateByUid: me,
    latestUpdateType: 'created', readAt: { [me]: nowIso }, hasChecklist: true,
  };
  if (r.why) d.why = r.why;
  return d;
}
// an item on its new day: its star kept; on a daily list, where it came from and its repeat
export function movedItemDoc(it: HomeItem, order: number, me: string, nowIso: string, fromDay: string | null): Record<string, unknown> {
  const d = itemDoc(me, it.text, order, nowIso);
  if (it.starred) d.starred = true;
  if (fromDay !== null) {
    if (it.repeatId) d.repeatId = it.repeatId;
    d.carriedFrom = it.carriedFrom || fromDay;
  }
  return d;
}
export const moveDayWord = (date: string, today: string) => (date === addDays(today, 1) ? 'tomorrow' : shortDay(date));
export function moveToast(n: number, daily: boolean, date: string, today: string): string {
  const what = daily ? (n === 1 ? '1 task' : n + ' tasks') : (n === 1 ? '1 item' : n + ' items');
  return what + ' moved to ' + moveDayWord(date, today);
}
export const moveComment = (names: string[], date: string, today: string) => ('Moved to ' + moveDayWord(date, today) + ': ' + names.join(', ')).slice(0, 500);
// "Move what's left (3) to tomorrow": a day's list not finished, not already tomorrow's
export function canMoveLeft(r: HomeReq, open: number, editor: boolean, today: string): boolean {
  return editor && open > 0 && r.kind !== 'list' && ['requested', 'planned', 'in_progress', 'missed'].includes(r.status) && reqDay(r) !== addDays(today, 1);
}
export const moveLeftLabel = (n: number) => 'Move what’s left (' + n + ') to tomorrow';
export const carriedLabel = (from: string, today: string) => 'From ' + (from === addDays(today, -1) ? 'yesterday' : shortDay(from));

// ---- tell me when it's ticked / done ----
export const watchKey = (rid: string, iid: string | null) => rid + '_' + (iid || 'all');
export const watchDocId = (me: string, rid: string, iid: string | null) => me + '_' + watchKey(rid, iid);
export const watchDoc = (me: string, homeId: string, rid: string, iid: string | null, nowIso: string) =>
  ({ uid: me, homeId, requestId: rid, itemId: iid || null, createdAt: nowIso });
export function watchToast(on: boolean, item: boolean): string {
  return on ? (item ? 'You’ll hear when it’s ticked' : 'You’ll hear when it’s done') : 'You won’t be told';
}
