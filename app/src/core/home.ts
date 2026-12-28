// Home (index.html "Home: Shaun, Abi and the people who help at home"). Pure: who's who,
// where a request stands and when it's due, what each list shows, the words for its history,
// and the records a change writes. The data layer adds the server timestamp to history entries.
//
// Home is a shared namespace with its own rules (firestore.rules ledger_home_*): every write
// here sends exactly the keys its rule allows. Everything in it may have been written by
// someone else, so it is shown as text and never put into markup.
import { addDays, fmtDate } from './dates';
import type { Action } from './types';

export interface HomeMember { uid: string; homeId: string; role: 'admin' | 'member'; status: 'active' | 'removed'; displayName?: string; label?: string | null }
export interface HomeReq {
  id: string; homeId: string; text: string; note?: string | null; why?: string | null;
  requestedTiming?: string; requestedDate?: string | null; requestedTime?: string | null;
  requesterUid: string; assigneeUid: string | null; createdByUid?: string; participants?: string[]; visibility?: string;
  status: string; plannedDate?: string | null; linkedActionId?: string | null; linkedByUid?: string | null; processedAt?: string | null;
  cantDoReason?: string | null; createdAt?: string; updatedAt?: string;
  latestUpdateAt?: string; latestUpdateByUid?: string; latestUpdateType?: string;
  latestCommentAt?: string; latestCommentByUid?: string; latestCommentText?: string | null;
  readAt?: Record<string, string>; hasChecklist?: boolean; kind?: 'daily' | 'list'; dailyUid?: string; dailyDate?: string;
  pinned?: boolean; recurringId?: string | null; occurrenceDate?: string | null; ongoingId?: string | null;
  hiddenFor?: Record<string, unknown>; deletedAt?: string | null;
}
export interface HomeItem {
  id: string; text: string; done: boolean; order: number; createdByUid?: string; createdAt?: string; doneByUid?: string | null; doneAt?: string | null;
  updatedByUid?: string; updatedAt?: string; starred?: boolean; carriedFrom?: string | null; repeatId?: string; shop?: string | null;
  /** a standing list's: the recipes it's for (core/homeRecipes.ts) */
  recipes?: string[];
}
export interface HomeEntry { id?: string; type: string; actorUid: string; text?: string | null; at: Date; metadata?: Record<string, unknown> }
export interface Schedule { freq: string; days?: number[]; monthDay?: number; every?: number; startDate?: string; endDate?: string | null; time?: string | null }
export interface Template {
  id: string; title: string; note?: string | null; why?: string | null; createdByUid?: string; mode?: string; assigneeUid?: string | null;
  visibility?: string; schedule?: Schedule; status?: string; blocked?: string | null; checklist?: string[];
}
export interface Ongoing {
  id: string; title: string; note?: string | null; why?: string | null; createdByUid?: string; visibility?: string; participants?: string[];
  status: string; stepOrder?: string[]; createdAt?: string; doneAt?: string | null; waiting?: { on: string; since?: string; chaseBy?: string | null; byUid?: string } | null;
}
export interface DailyCfg { uid: string; status?: string; notifyTime?: string | null }
export interface MealsDoc { people?: { id: string; name: string }[]; days?: Record<string, { meals?: Record<string, Record<string, string>>; note?: string; cooks?: Record<string, string> }> }

// who is looking, who's at Home, and what day it is: what every word below depends on
export interface HomeCtx { me: string; members: HomeMember[]; today: string; startsOn?: 'monday' | 'sunday'; admin: boolean }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const cap = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const dayDiff = (a: string, b: string) => Math.round((new Date(a + 'T00:00:00').getTime() - new Date(b + 'T00:00:00').getTime()) / 86400000);
export function shortDay(d: string): string { const x = new Date(d + 'T00:00:00'); return DAYS[x.getDay()] + ' ' + x.getDate() + ' ' + MONTHS[x.getMonth()]; }
const dayOf = (iso: string) => fmtDate(new Date(iso));

// ---- people ----
export const member = (c: HomeCtx, uid: string | null | undefined) => c.members.find((m) => m.uid === uid) || null;
export const activeMembers = (c: HomeCtx) => c.members.filter((m) => m.status === 'active');
export const nameOf = (c: HomeCtx, uid: string | null | undefined) => { const m = member(c, uid); return (m && m.displayName) || 'Someone'; };
export const who = (c: HomeCtx, uid: string | null | undefined) => (uid === c.me ? 'You' : nameOf(c, uid));
export const whose = (c: HomeCtx, uid: string) => (uid === c.me ? 'your' : nameOf(c, uid) + '’s');
export const ownIdea = (r: HomeReq | null) => !!r && !!r.assigneeUid && r.requesterUid === r.assigneeUid && r.createdByUid === r.assigneeUid;
export function meFirst(c: HomeCtx, list: HomeMember[]): HomeMember[] {
  return [...list].sort((a, b) => (a.uid === c.me ? -1 : 0) - (b.uid === c.me ? -1 : 0) || String(a.displayName || '').localeCompare(String(b.displayName || '')));
}
export function uniq(list: (string | null | undefined)[]): string[] { const out: string[] = []; list.forEach((u) => { if (u && !out.includes(u)) out.push(u); }); return out; }

// ---- days and times, as Ledger says them ----
export function dayWord(d: string | null | undefined, today: string): string {
  if (!d) return '';
  const diff = dayDiff(d, today);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  if (diff > 1 && diff < 7) return DAYS_LONG[new Date(d + 'T00:00:00').getDay()];
  return shortDay(d);
}
export function ago(iso: string | undefined, now: Date, today: string): string {
  if (!iso) return '';
  const mins = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + 'm';
  if (mins < 24 * 60) return Math.round(mins / 60) + 'h';
  const d = dayOf(iso);
  return d === addDays(today, -1) ? 'yesterday' : shortDay(d);
}
const two = (n: number) => (n < 10 ? '0' : '') + n;
export function whenLabel(at: Date, today: string): string {
  const day = fmtDate(at), t = two(at.getHours()) + ':' + two(at.getMinutes());
  if (day === today) return 'Today, ' + t;
  if (day === addDays(today, -1)) return 'Yesterday, ' + t;
  const diff = dayDiff(today, day);
  if (diff > 0 && diff < 7) return DAYS[at.getDay()] + ', ' + t;
  return shortDay(day) + ', ' + t;
}
export function timingLabel(r: HomeReq, today: string): string {
  if (r.requestedTiming === 'today') { const d = r.createdAt ? dayOf(r.createdAt) : today; return d === today ? 'For today' : 'For ' + shortDay(d); }
  if (r.requestedTiming === 'week') return 'This week';
  if (r.requestedTiming === 'date' && r.requestedDate) return 'For ' + shortDay(r.requestedDate);
  if (r.requestedTiming === 'later') return 'No rush';
  return '';
}
export function requestedWhen(r: HomeReq, today: string): string {
  if (!r.createdAt) return 'Requested';
  const d = dayOf(r.createdAt);
  return 'Requested ' + (d === today ? 'today' : d === addDays(today, -1) ? 'yesterday' : shortDay(d));
}

// ---- a request's state ----
export const isOpen = (r: HomeReq) => ['requested', 'planned', 'in_progress'].includes(r.status);
export function statusLabel(r: HomeReq, today: string): string {
  if (r.status === 'done') return 'Done ✓';
  if (r.status === 'missed') return 'Missed';
  if (isOpen(r) && !r.assigneeUid) return 'Anyone can take it';
  if (r.status === 'cant_do') return 'Can’t do';
  if (r.status === 'withdrawn') return 'Withdrawn';
  if (r.status === 'dismissed') return 'Set aside';
  if (r.status === 'in_progress') return 'In progress';
  if (r.status === 'planned') return r.plannedDate ? (r.plannedDate < today ? 'On the list' : 'Planned ' + dayWord(r.plannedDate, today)) : 'Accepted';
  return r.requestedTiming === 'later' ? 'Upcoming' : 'Requested';
}
export function unread(c: HomeCtx, r: HomeReq): boolean {
  return (r.participants || []).includes(c.me) && !!r.latestCommentByUid && r.latestCommentByUid !== c.me && (r.latestCommentAt || '') > ((r.readAt || {})[c.me] || '');
}
export function kicker(c: HomeCtx, r: HomeReq): string {
  if (ownIdea(r)) return r.assigneeUid === c.me ? 'Your task' : nameOf(c, r.assigneeUid) + '’s task';
  if (!r.assigneeUid) return r.requesterUid === c.me ? 'For anyone at Home' : 'From ' + nameOf(c, r.requesterUid) + ' · for anyone at Home';
  let s = r.assigneeUid === c.me ? 'From ' + nameOf(c, r.requesterUid)
    : r.requesterUid === c.me ? 'For ' + nameOf(c, r.assigneeUid) : nameOf(c, r.requesterUid) + ' → ' + nameOf(c, r.assigneeUid);
  if (r.createdByUid && r.createdByUid !== r.requesterUid) s += ' · added by ' + (r.createdByUid === c.me ? 'you' : nameOf(c, r.createdByUid));
  return s;
}

// ---- when it's due ----
function weekEnd(made: string, startsOn: 'monday' | 'sunday' = 'monday'): string {
  const d = new Date(made + 'T00:00:00'), dow = startsOn === 'sunday' ? 0 : 1;
  return addDays(made, 6 - ((d.getDay() - dow + 7) % 7));
}
export function due(r: HomeReq, startsOn: 'monday' | 'sunday' = 'monday'): string | null {
  if (r.plannedDate) return r.plannedDate;
  if (r.requestedTiming === 'date' && r.requestedDate) return r.requestedDate;
  const made = r.createdAt ? dayOf(r.createdAt) : null;
  if (!made) return null;
  if (r.requestedTiming === 'today') return made;
  if (r.requestedTiming === 'week') return weekEnd(made, startsOn);
  return null;
}
export const overdue = (c: HomeCtx, r: HomeReq) => { const d = due(r, c.startsOn); return isOpen(r) && !!d && d < c.today; };
// as Ledger: a "this week" one shows in Today only once it's overdue (even planned for today)
export function forToday(c: HomeCtx, r: HomeReq): boolean {
  const d = due(r, c.startsOn);
  return isOpen(r) && (r.status === 'in_progress' || (!!d && d <= c.today && r.requestedTiming !== 'week') || (!!d && d < c.today));
}
export function dueLabel(c: HomeCtx, r: HomeReq): string {
  const d = due(r, c.startsOn);
  if (!isOpen(r) || !d) return '';
  if (d < c.today) return 'Overdue · ' + shortDay(d);
  if (r.requestedTiming === 'week' && !r.plannedDate) return 'This week';
  return cap(dayWord(d, c.today));
}
export const visible = (c: HomeCtx, reqs: HomeReq[]) => reqs.filter((r) => !(r.hiddenFor && r.hiddenFor[c.me]));
const upd = (r: HomeReq) => r.latestUpdateAt || r.updatedAt || r.createdAt || '';
export const byNewest = (a: HomeReq, b: HomeReq) => (upd(a) < upd(b) ? 1 : upd(a) > upd(b) ? -1 : 0);
export function byDue(startsOn: 'monday' | 'sunday' = 'monday') {
  return (a: HomeReq, b: HomeReq) => {
    const da = due(a, startsOn) || '9999', db = due(b, startsOn) || '9999';
    return da < db ? -1 : da > db ? 1 : (a.createdAt || '') < (b.createdAt || '') ? -1 : 1;
  };
}
export type HomeFilter = 'mine' | 'others' | 'overdue' | 'all';
export const FILTER_LABEL: Record<HomeFilter, string> = { mine: 'For me', others: 'Assigned to others', overdue: 'Overdue', all: 'All activity' };
export function counts(c: HomeCtx, reqs: HomeReq[], pending: Record<string, unknown> = {}) {
  const open = visible(c, reqs).filter((r) => isOpen(r) && !pending[r.id]);
  return {
    mine: open.filter((r) => r.assigneeUid === c.me).length,
    others: open.filter((r) => r.assigneeUid && r.assigneeUid !== c.me).length,
    overdue: open.filter((r) => overdue(c, r)).length,
  };
}
export function filtered(c: HomeCtx, reqs: HomeReq[], f: HomeFilter): HomeReq[] {
  const all = visible(c, reqs), sort = byDue(c.startsOn);
  if (f === 'mine') return all.filter((r) => isOpen(r) && r.assigneeUid === c.me).sort(sort);
  if (f === 'others') return all.filter((r) => isOpen(r) && r.assigneeUid && r.assigneeUid !== c.me).sort(sort);
  if (f === 'overdue') return all.filter((r) => overdue(c, r)).sort(sort);
  return [...all].sort(byNewest);
}
export const FILTER_EMPTY: Record<HomeFilter, string> = {
  mine: 'Nothing for you right now.', others: 'Nothing waiting on anyone else.', overdue: 'Nothing overdue.', all: 'Nothing at Home yet.',
};
export function attention(c: HomeCtx, reqs: HomeReq[]): number {
  return visible(c, reqs).filter((r) => (r.assigneeUid === c.me && r.status === 'requested' && !ownIdea(r) && !r.ongoingId) || unread(c, r)).length;
}
export const adminCanTick = (c: HomeCtx, r: HomeReq) => c.admin && !!r.assigneeUid && r.assigneeUid !== c.me && !r.linkedActionId
  && ['requested', 'planned', 'in_progress', 'cant_do'].includes(r.status);
export const canTick = (c: HomeCtx, r: HomeReq) => (r.assigneeUid === c.me && isOpen(r)) || adminCanTick(c, r);
export const canWatch = (c: HomeCtx, r: HomeReq) => !r.deletedAt && r.assigneeUid !== c.me;
export const isListEditor = (c: HomeCtx, r: HomeReq) => c.me === r.requesterUid || c.me === r.createdByUid || c.me === r.assigneeUid || c.admin;
export const isItemEditor = (c: HomeCtx, r: HomeReq) => (r.kind === 'list' ? true : isListEditor(c, r));
export const canPass = (c: HomeCtx, r: HomeReq) => (r.assigneeUid === c.me || c.admin) && ['requested', 'planned', 'in_progress', 'cant_do'].includes(r.status);
export const canEdit = (c: HomeCtx, r: HomeReq) => ((c.me === r.requesterUid || c.me === r.createdByUid) && r.status === 'requested') || (c.admin && (isOpen(r) || r.status === 'cant_do'));
export const isAsker = (c: HomeCtx, r: HomeReq) => c.me === r.requesterUid || c.me === r.createdByUid;
// who it can be passed to: anyone active but whoever has it (and the asker, unless that's me)
export function passTargets(c: HomeCtx, r: HomeReq): HomeMember[] {
  return meFirst(c, activeMembers(c).filter((m) => m.uid !== r.assigneeUid && (m.uid !== r.requesterUid || r.requesterUid === c.me)));
}

export function activityLine(c: HomeCtx, r: HomeReq, now: Date): string {
  const w = who(c, r.latestUpdateByUid || r.createdByUid), t = r.latestUpdateType || 'created';
  let verb: string;
  if (t === 'created') verb = ownIdea(r) ? 'added it' : 'asked';
  else if (t === 'comment') verb = 'added an update';
  else if (t === 'status') verb = r.status === 'done' ? 'completed it' : r.status === 'in_progress' ? 'started it' : 'reopened it';
  else if (t === 'planned') verb = 'planned it';
  else if (t === 'moved') verb = 'moved it';
  else if (t === 'cant_do') verb = 'can’t do it';
  else if (t === 'reassigned') verb = r.assigneeUid === r.latestUpdateByUid ? 'took it on' : 'passed it to ' + who(c, r.assigneeUid).replace('You', 'you');
  else if (t === 'withdrawn') verb = 'withdrew it';
  else if (t === 'claimed') verb = 'took it on';
  else if (t === 'missed') return 'Missed · ' + shortDay(String(r.occurrenceDate || r.requestedDate || c.today));
  else if (t === 'visibility') verb = r.visibility === 'home' ? 'shared it with Home' : 'made it private';
  else if (t === 'edited') verb = 'edited it';
  else verb = 'updated it';
  return w + ' ' + verb + ' · ' + ago(r.latestUpdateAt || r.createdAt, now, c.today);
}

// a history entry, said from the facts recorded
export function eventText(c: HomeCtx, e: HomeEntry, r: HomeReq): string {
  const m = (e.metadata || {}) as Record<string, string>, w = who(c, e.actorUid), you = (u: string) => (u === c.me ? 'you' : nameOf(c, u));
  if (e.type === 'created') {
    if (m.recurring) return 'Due ' + dayWord(m.occurrence, c.today) + ' · a regular one from ' + you(e.actorUid);
    if (ownIdea(r) && e.actorUid === r.createdByUid) return 'Added by ' + you(e.actorUid);
    if (r.createdByUid && r.createdByUid !== r.requesterUid && e.actorUid === r.createdByUid) return 'Created by ' + you(e.actorUid) + ' on ' + whose(c, r.requesterUid) + ' behalf';
    if (m.renewedFrom) return w + ' moved it to upcoming, after withdrawing it';
    return w === 'You' ? 'You asked' : 'Asked by ' + w;
  }
  if (e.type === 'renewed') return w + ' moved it to upcoming, as a new request';
  if (e.type === 'claimed') return w + ' took it on';
  if (e.type === 'missed') return 'Missed — the next one is due';
  if (e.type === 'planned') return 'Planned for ' + dayWord(m.toDate, c.today);
  if (e.type === 'moved') return 'Moved to ' + dayWord(m.toDate, c.today);
  if (e.type === 'dismissed') return 'Set aside';
  if (e.type === 'withdrawn') return w + ' withdrew it';
  if (e.type === 'cant_do') return w + ' can’t do it' + (e.text ? ': “' + e.text + '”' : '');
  if (e.type === 'reassigned') return m.toUid === e.actorUid ? w + ' took it on from ' + you(m.fromUid) : w + ' passed it to ' + you(m.toUid);
  if (e.type === 'visibility') return m.visibility === 'home' ? 'Shared with everyone at Home' : 'Made private to the people in it';
  if (e.type === 'edited') return w + ' edited it' + (m.fromText ? ' — it said “' + m.fromText + '”' : m.timing === 'none' ? ' — no date now' : '');
  if (e.type === 'deleted') return 'Deleted';
  if (e.type === 'status') {
    if (m.status === 'done' && m.forUid && m.forUid !== e.actorUid) return w + ' marked it done for ' + you(m.forUid) + ' ✓';
    if (m.status === 'done') return 'Done ✓';
    if (m.status === 'in_progress') return 'Started';
    if (m.status === 'planned') return 'Reopened';
    if (m.status === 'requested') return 'Back to requested';
  }
  return 'Updated';
}
export function sortEntries(list: HomeEntry[]): HomeEntry[] {
  return [...list].sort((a, b) => a.at.getTime() - b.at.getTime() || (Number((a.metadata || {}).order) || 0) - (Number((b.metadata || {}).order) || 0));
}

// ---- writes: what each change sends (the summary goes with every history entry) ----
export function summary(me: string, type: string, text: string | null, nowIso: string): Record<string, unknown> {
  const s: Record<string, unknown> = { latestUpdateAt: nowIso, latestUpdateByUid: me, latestUpdateType: type, updatedAt: nowIso };
  if (type === 'comment') { s.latestCommentAt = nowIso; s.latestCommentByUid = me; s.latestCommentText = text; s['readAt.' + me] = nowIso; }
  return s;
}
export interface NewRequest { forUid: string; byUid: string; text: string; why?: string; note?: string; timing: 'today' | 'week' | 'date' | 'none'; date?: string | null; shared: boolean; items?: string[] }
export function newRequestDoc(homeId: string, me: string, n: NewRequest, nowIso: string): Record<string, unknown> {
  const rec: Record<string, unknown> = {
    homeId, text: n.text.trim().slice(0, 280), note: n.note && n.note.trim() ? n.note.trim().slice(0, 500) : null,
    requestedTiming: n.timing, requestedDate: n.timing === 'date' ? n.date || null : null,
    requesterUid: n.byUid, assigneeUid: n.forUid, createdByUid: me, participants: uniq([n.byUid, n.forUid, me]),
    visibility: n.shared ? 'home' : 'private', status: 'requested', plannedDate: null, linkedActionId: null,
    createdAt: nowIso, updatedAt: nowIso, latestUpdateAt: nowIso, latestUpdateByUid: me, latestUpdateType: 'created', readAt: { [me]: nowIso },
  };
  if (n.items && n.items.length) rec.hasChecklist = true;
  if (n.why && n.why.trim()) rec.why = n.why.trim().slice(0, 300);
  return rec;
}
// the form's rules: a non-admin asks for themselves unless it's for them; nobody asks themselves for someone else
export function settleAsker(c: HomeCtx, forUid: string, byUid: string): string {
  let by = byUid;
  if (!c.admin && forUid !== c.me) by = c.me;
  if (forUid !== c.me && by === forUid) by = c.me;
  return by;
}
export function itemDoc(me: string, text: string, order: number, nowIso: string, done = false): Record<string, unknown> {
  return { text: text.slice(0, 200), done, order, createdByUid: me, createdAt: nowIso, doneByUid: done ? me : null, doneAt: done ? nowIso : null, updatedByUid: me, updatedAt: nowIso };
}
// a tick, as the rule wants it: done by me now, or undone with nobody
export function tickPatch(me: string, done: boolean, nowIso: string): Record<string, unknown> {
  return { done, doneByUid: done ? me : null, doneAt: done ? nowIso : null, updatedByUid: me, updatedAt: nowIso };
}
export function listLines(text: string): string[] {
  return String(text || '').split(/\r?\n/).map((line) => line
    .replace(/^\s*(?:[-*•·‣▪◦–—+>]+\s*)?(?:\[[ xX✓]?\]\s*)?(?:\(?\d{1,3}[.)\]:]\s+)?/, '')
    .replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// ---- checklists ----
export function sortItems(list: HomeItem[]): HomeItem[] {
  return [...list].sort((a, b) => ((b.starred ? 1 : 0) - (a.starred ? 1 : 0)) || (a.order - b.order) || ((a.createdAt || '') < (b.createdAt || '') ? -1 : 1));
}
export const topOrder = (list: HomeItem[]) => (list.length ? Math.max(...list.map((x) => x.order || 0)) : 0);
export function progress(items: HomeItem[] | undefined): { done: number; total: number } | null {
  if (!items) return null;
  return { done: items.filter((i) => i.done).length, total: items.length };
}
export function listMeta(items: HomeItem[] | undefined): string {
  if (!items) return '';
  const open = items.filter((i) => !i.done).length;
  if (!items.length) return 'Nothing on it yet';
  if (!open) return 'All ticked';
  return open === 1 ? '1 item' : open + ' items';
}
export const listPeek = (items: HomeItem[] | undefined) => sortItems((items || []).filter((i) => !i.done)).slice(0, 4).map((i) => i.text).join(', ');

// ---- the owner's own requests, kept in step with his Actions (rqWanted) ----
export const actionStatus = (a: Action) => (a.status === 'completed' ? 'done' : a.status === 'partial' ? 'in_progress' : 'planned');
export function wanted(r: HomeReq, a: Action | null): { patch: Record<string, unknown>; events: [string, Record<string, unknown>][] } | null {
  const events: [string, Record<string, unknown>][] = [];
  let patch: Record<string, unknown> = {};
  if (!a) {
    patch = { status: 'requested', plannedDate: null, linkedActionId: null };
    events.push(['status', { status: 'requested', fromDate: r.plannedDate || null }]);
  } else {
    if (a.date !== r.plannedDate) { patch.plannedDate = a.date; events.push(['moved', { fromDate: r.plannedDate || null, toDate: a.date }]); }
    const st = actionStatus(a);
    if (st !== r.status) { patch.status = st; events.push(['status', { status: st }]); }
  }
  return events.length ? { patch, events } : null;
}
// which of his requests to check: his, taken onto his day by him, and still following it
export const followsAction = (me: string, r: HomeReq) => r.assigneeUid === me && !!r.linkedActionId && r.linkedByUid === me && ['planned', 'in_progress', 'done'].includes(r.status);
export const missingSettled = (r: HomeReq, seen: boolean, now: number) => seen || !r.processedAt || now - new Date(r.processedAt).getTime() > 120000;
// the Action taking a request onto his day (hrAccept)
export function acceptAction(r: HomeReq, dateStr: string, requesterName: string, nowIso: string): Record<string, unknown> {
  const a: Record<string, unknown> = {
    date: dateStr, originalDate: dateStr, title: r.text, priorityId: null, minVersion: null, status: 'planned', disruptionReason: null,
    category: 'family', createdAt: nowIso, sourceType: 'home_request', sourceRequestId: r.id, sourceLabel: requesterName,
  };
  if (r.note) a.sourceNote = r.note;
  return a;
}

// ---- recurring responsibilities (mirrors functions/recur.js) ----
const toDays = (s: string) => { const p = s.split('-').map(Number); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 86400000); };
const fromDays = (n: number) => { const t = new Date(n * 86400000); return t.getUTCFullYear() + '-' + two(t.getUTCMonth() + 1) + '-' + two(t.getUTCDate()); };
const weekday = (s: string) => new Date(toDays(s) * 86400000).getUTCDay();
export function isDue(sc: Schedule | undefined, date: string): boolean {
  if (!sc || !sc.startDate || date < sc.startDate) return false;
  if (sc.endDate && date > sc.endDate) return false;
  const wd = weekday(date);
  if (sc.freq === 'daily') return true;
  if (sc.freq === 'weekdays') return (sc.days || []).includes(wd);
  if (sc.freq === 'weekly') return (sc.days || [])[0] === wd;
  if (sc.freq === 'monthly') {
    const p = date.split('-').map(Number), last = new Date(Date.UTC(p[0], p[1], 0)).getUTCDate();
    return p[2] === Math.min(Number(sc.monthDay) || 1, last);
  }
  if (sc.freq === 'interval') { const every = Math.max(2, Math.min(365, Number(sc.every) || 2)); return (toDays(date) - toDays(sc.startDate)) % every === 0; }
  return false;
}
export function nextDue(sc: Schedule | undefined, from: string): string | null {
  if (!sc || !sc.startDate) return null;
  let n = toDays(from > sc.startDate ? from : sc.startDate);
  for (let i = 0; i < 400; i++, n++) {
    const d = fromDays(n);
    if (sc.endDate && d > sc.endDate) return null;
    if (isDue(sc, d)) return d;
  }
  return null;
}
const ordinal = (n: number) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
export function scheduleLabel(sc: Schedule | undefined): string {
  if (!sc) return '';
  const t = sc.time ? ' at ' + sc.time : '';
  if (sc.freq === 'daily') return 'Every day' + t;
  if (sc.freq === 'weekly') return 'Every ' + DAYS_LONG[(sc.days || [0])[0]] + t;
  if (sc.freq === 'weekdays') {
    const d = [...(sc.days || [])].sort();
    if (d.join() === '1,2,3,4,5') return 'Weekdays' + t;
    if (d.join() === '0,6') return 'Weekends' + t;
    return d.map((x) => DAYS[x]).join(', ') + t;
  }
  if (sc.freq === 'monthly') return 'Monthly on the ' + ordinal(Number(sc.monthDay) || 1) + t;
  if (sc.freq === 'interval') return 'Every ' + (sc.every || 2) + ' days' + t;
  return '';
}
export const templateWho = (c: HomeCtx, t: Template) => (t.mode === 'anyone' ? 'Anyone at Home' : t.assigneeUid === c.me ? 'You' : nameOf(c, t.assigneeUid));
export function templateRows(c: HomeCtx, ts: Template[]) {
  return ts.filter((t) => t.status !== 'ended').map((t) => ({ t, next: nextDue(t.schedule, c.today) }))
    .sort((a, b) => (a.next || '9999') < (b.next || '9999') ? -1 : 1);
}
export function templateMeta(c: HomeCtx, t: Template, next: string | null): string {
  return [scheduleLabel(t.schedule), templateWho(c, t), next ? 'next ' + cap(dayWord(next, c.today)) : ''].filter(Boolean).join(' · ');
}
export const templatePill = (t: Template) => (t.blocked === 'assignee_removed' ? 'Needs someone new' : t.status === 'paused' ? 'Paused' : '');

// ---- ongoing tasks ----
export function steps(o: Ongoing, reqs: HomeReq[]): HomeReq[] {
  const order = o.stepOrder || [];
  return reqs.filter((r) => r.ongoingId === o.id && r.status !== 'withdrawn').sort((a, b) => {
    let ia = order.indexOf(a.id), ib = order.indexOf(b.id);
    if (ia === -1) ia = 9999;
    if (ib === -1) ib = 9999;
    return ia - ib || ((a.createdAt || '') < (b.createdAt || '') ? -1 : 1);
  });
}
export function stepsLabel(p: { done: number; total: number }): string { return p.total ? p.done + ' of ' + p.total + (p.total === 1 ? ' step' : ' steps') : 'No steps yet'; }
export const chaseWord = (d: string, today: string) => (d < today ? 'chase was due ' + dayWord(d, today) : 'chase ' + dayWord(d, today));
export const chaseDue = (o: Ongoing, today: string) => !!(o.status === 'active' && o.waiting && o.waiting.chaseBy && o.waiting.chaseBy <= today);
export function ongoingMeta(c: HomeCtx, o: Ongoing, reqs: HomeReq[]): string {
  const wait = o.waiting && o.status === 'active' ? 'Waiting on ' + o.waiting.on + (o.waiting.chaseBy ? ' · ' + chaseWord(o.waiting.chaseBy, c.today) : '') : '';
  const all = steps(o, reqs), open = all.filter(isOpen);
  let rest: string;
  if (!c.admin) {
    const mine = open.filter((r) => r.assigneeUid === c.me);
    const nx = mine.map((r) => due(r, c.startsOn)).filter((d): d is string => !!d).sort()[0];
    rest = [mine.length ? mine.length + ' for you' : 'Your part is done', nx ? (nx < c.today ? 'overdue' : 'next ' + dayWord(nx, c.today)) : ''].filter(Boolean).join(' · ');
  } else {
    const bits = [stepsLabel({ total: all.length, done: all.filter((r) => r.status === 'done').length })];
    const people = uniq(open.map((r) => r.assigneeUid)).sort((a, b) => (a === c.me ? -1 : 0) - (b === c.me ? -1 : 0)).map((u) => (u === c.me ? 'you' : nameOf(c, u)));
    if (people.length) bits.push('with ' + people.join(', '));
    const next = open.map((r) => due(r, c.startsOn)).filter((d): d is string => !!d).sort()[0];
    if (next) bits.push(next < c.today ? 'overdue' : 'next ' + dayWord(next, c.today));
    rest = bits.join(' · ');
  }
  return wait ? wait + (rest ? ' · ' + rest : '') : rest;
}
export function ongoingEventText(e: HomeEntry, today: string): string {
  const m = (e.metadata || {}) as Record<string, string>;
  if (e.type === 'waiting') return 'Waiting on ' + (m.on || 'someone') + (m.chaseBy ? ' · ' + chaseWord(m.chaseBy, today).replace('chase was due', 'chase by') : '');
  if (e.type === 'waiting_cleared') return 'No longer waiting on ' + (m.on || 'them');
  return '';
}

// ---- daily tasks ----
export const dailyId = (uid: string, date: string) => 'D' + uid + String(date).replace(/-/g, '');
export const dailyWhose = (c: HomeCtx, uid: string) => (uid === c.me ? 'Your tasks' : nameOf(c, uid));
export function dailyPeople(c: HomeCtx, cfgs: DailyCfg[]): string[] {
  return cfgs.filter((x) => x.status === 'active' && (member(c, x.uid) || { status: '' }).status === 'active' && (c.admin || x.uid === c.me)).map((x) => x.uid)
    .sort((a, b) => (b === c.me ? 1 : 0) - (a === c.me ? 1 : 0) || nameOf(c, a).localeCompare(nameOf(c, b)));
}
export const dailyCanAdd = (c: HomeCtx, uid: string) => uid === c.me || c.admin;
export function dailyDayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  if (date === addDays(today, -1)) return 'Yesterday';
  return shortDay(date);
}
export function dailyRowMeta(list: HomeReq | null, items: HomeItem[] | undefined): string {
  if (list && !items) return 'Today';
  const its = list ? items || [] : [];
  if (!its.length) return 'Today · nothing yet';
  const done = its.filter((x) => x.done).length, open = its.length - done, from = its.filter((x) => !x.done && x.carriedFrom).length;
  if (!open) return 'Today · all ' + its.length + ' done';
  return 'Today · ' + done + ' of ' + its.length + ' done' + (from ? ' · ' + from + ' from before' : '');
}
export function dailyDoc(homeId: string, me: string, uid: string, date: string, nowIso: string): Record<string, unknown> {
  return {
    homeId, text: 'Daily tasks', note: null, requestedTiming: 'date', requestedDate: date, requesterUid: uid, assigneeUid: uid, createdByUid: me,
    participants: uniq([uid, me]), visibility: 'private', status: 'requested', plannedDate: null, linkedActionId: null, createdAt: nowIso, updatedAt: nowIso,
    latestUpdateAt: nowIso, latestUpdateByUid: me, latestUpdateType: 'created', readAt: { [me]: nowIso }, hasChecklist: true, kind: 'daily', dailyUid: uid, dailyDate: date,
  };
}

// ---- the week's meals ----
export const MEAL_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const MEAL_SLOTS: [string, string][] = [['b', 'Breakfast'], ['l', 'Lunch'], ['d', 'Dinner']];
export const MEAL_COOK_OTHER: Record<string, string> = { out: 'Eating out', takeaway: 'Takeaway' };
export function mealsMonday(ds: string): string { const x = new Date(ds + 'T12:00:00'); return addDays(ds, -((x.getDay() + 6) % 7)); }
export const mealsWeeks = (today: string) => { const t = mealsMonday(today); return [t, addDays(t, 7)]; };
export const mealsDayOf = (date: string) => MEAL_DAYS[(new Date(date + 'T12:00:00').getDay() + 6) % 7];
export function mealsPeople(c: HomeCtx, meals: Record<string, MealsDoc | null>, ws: string, homeId: string) {
  const d = meals[ws];
  if (d && Array.isArray(d.people) && d.people.length) return d.people;
  const other = mealsWeeks(c.today).map((w) => meals[w]).find((x) => x && Array.isArray(x.people) && x.people.length);
  if (other && other.people) return other.people;
  const abi = activeMembers(c).find((m) => m.role === 'admin' && m.uid !== homeId);
  return [{ id: 'p1', name: (abi && abi.displayName) || 'Abi' }, { id: 'p2', name: 'Older son' }, { id: 'p3', name: 'Younger son' }];
}
export function mealsCell(d: MealsDoc | null | undefined, day: string, pid: string, slot: string): string {
  const v = d && d.days && d.days[day] && d.days[day].meals && d.days[day].meals![pid] && d.days[day].meals![pid][slot];
  return typeof v === 'string' ? v : '';
}
export const mealsNote = (d: MealsDoc | null | undefined, day: string) => { const x = d && d.days && d.days[day]; return x && typeof x.note === 'string' ? x.note : ''; };
export const mealsCook = (d: MealsDoc | null | undefined, day: string, slot: string) => { const x = d && d.days && d.days[day]; const v = x && x.cooks && x.cooks[slot]; return typeof v === 'string' ? v : ''; };
export function cookName(c: HomeCtx, v: string): string {
  if (!v) return '';
  if (MEAL_COOK_OTHER[v]) return MEAL_COOK_OTHER[v];
  return v === c.me ? 'You' : member(c, v) ? nameOf(c, v) : '';
}
export function mealsAny(d: MealsDoc | null | undefined, people: { id: string }[]): boolean {
  return MEAL_DAYS.some((day) => !!mealsNote(d, day) || MEAL_SLOTS.some(([s]) => !!mealsCook(d, day, s)) || people.some((p) => MEAL_SLOTS.some(([s]) => !!mealsCell(d, day, p.id, s))));
}
// the pin on Home: what's for the meal of the moment today, or that I'm cooking
export function mealsPin(c: HomeCtx, d: MealsDoc | null | undefined, people: { id: string; name: string }[], hour: number) {
  const day = mealsDayOf(c.today), slot = hour < 10 ? MEAL_SLOTS[0] : hour < 15 ? MEAL_SLOTS[1] : MEAL_SLOTS[2];
  const bits = people.map((p) => { const v = mealsCell(d, day, p.id, slot[0]); return v ? p.name + ': ' + v : ''; }).filter(Boolean);
  let meta = bits.length ? slot[1] + ' today' : mealsAny(d, people) ? 'Nothing for ' + slot[1].toLowerCase() + ' today' : 'Plan the week';
  const mine = MEAL_SLOTS.filter(([s]) => mealsCook(d, day, s) === c.me).map(([, l]) => l.toLowerCase());
  if (mine.length) meta = 'You’re cooking ' + mine.join(' and ') + ' today';
  return { meta, peek: bits.join(' · '), cooking: mine.length > 0 };
}
export function mealsRange(ws: string): string {
  const a = new Date(ws + 'T12:00:00'), z = new Date(addDays(ws, 6) + 'T12:00:00');
  return (a.getMonth() === z.getMonth() ? String(a.getDate()) : a.getDate() + ' ' + MONTHS[a.getMonth()]) + '–' + z.getDate() + ' ' + MONTHS[z.getMonth()];
}
// one cell, as a merge into the week's record: { days: { mon: { meals: { p1: { b: 'text' } } } } }
export function mealPatch(day: string, pid: string, slot: string, text: string) { return { days: { [day]: { meals: { [pid]: { [slot]: text.slice(0, 200) } } } } }; }
export const notePatch = (day: string, text: string) => ({ days: { [day]: { note: text.slice(0, 200) } } });
export const cookPatch = (day: string, slot: string, v: string) => ({ days: { [day]: { cooks: { [slot]: v } } } });
