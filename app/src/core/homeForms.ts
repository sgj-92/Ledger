// Home's recurring and ongoing forms (index.html openHomeTemplate, openHomeRecurring,
// openOngoingForm, openOngoingSteps, openOngoingWaiting): the words, the checks and the exact
// records each one writes. The server (functions/recur.js) makes the requests from a template;
// these only write what the web writes.
import type { HomeCtx, HomeMember, HomeReq, Ongoing, Schedule, Template } from './home';
import { cap, dayWord, nameOf, nextDue, scheduleLabel, shortDay, templateWho, uniq } from './home';
import { addDays } from './dates';

export const RC_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const RC_WEEK = [1, 2, 3, 4, 5, 6, 0];
export const RC_FREQ: [string, string][] = [['daily', 'Daily'], ['weekdays', 'Chosen days'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['interval', 'Every few days']];
export const weekdayOf = (s: string) => new Date(s + 'T12:00:00').getDay();
const dayCap = (d: string, today: string) => cap(dayWord(d, today));

// ---- one responsibility ----
export const canEditTemplate = (c: HomeCtx, t: Template | null) => !!t && (t.createdByUid === c.me || c.admin);
export const templateKicker = (c: HomeCtx, t: Template) => 'Recurring · ' + (t.createdByUid === c.me ? 'set up by you' : 'from ' + nameOf(c, t.createdByUid));
export function templateState(t: Template, today: string): string {
  if (t.status === 'ended') return 'Ended';
  if (t.status === 'paused') return 'Paused';
  if (t.blocked === 'assignee_removed') return 'Needs someone new';
  const next = nextDue(t.schedule, today);
  return next ? 'Next ' + dayCap(next, today) : 'No more dates';
}
export function templateDetail(c: HomeCtx, t: Template): string {
  const sc = t.schedule;
  return [scheduleLabel(sc), templateWho(c, t), sc && sc.endDate ? 'until ' + shortDay(sc.endDate) : '', t.note ? '“' + t.note + '”' : ''].filter(Boolean).join(' · ');
}
export const statusToast = (st: string) => (st === 'paused' ? 'Paused — nothing new until you resume it' : st === 'active' ? 'Resumed' : 'Ended');
export function statusPatch(me: string, st: 'active' | 'paused' | 'ended', nowIso: string): Record<string, unknown> {
  const p: Record<string, unknown> = { status: st, updatedAt: nowIso, updatedByUid: me };
  if (st === 'ended') p.endedAt = nowIso;
  return p;
}

// ---- the form ----
export interface RcForm { mode: string; assignee: string | null; shared: boolean; shareTouched: boolean; sc: Schedule }
export function rcStart(c: HomeCtx, people: HomeMember[], t: Template | null): RcForm {
  const helpers = people.filter((m) => m.role === 'member' && m.uid !== c.me);
  const sc: Schedule = t && t.schedule ? { ...t.schedule }
    : { freq: 'weekly', days: [weekdayOf(c.today)], monthDay: Number(c.today.slice(8)), every: 2, startDate: c.today, endDate: null, time: null };
  return {
    mode: t && t.mode === 'anyone' ? 'anyone' : 'assigned',
    assignee: t ? t.assigneeUid || null : !c.admin ? c.me : helpers.length === 1 ? helpers[0].uid : null,
    shared: t ? t.visibility === 'home' : false, shareTouched: !!t, sc,
  };
}
// your own is shared, unless you say; anyone at Home always is
export const rcShared = (c: HomeCtx, f: RcForm) => f.mode === 'anyone' || (f.shareTouched ? f.shared : f.mode === 'assigned' && f.assignee === c.me);
export function pickFreq(sc: Schedule, v: string, today: string): Schedule {
  const n = { ...sc, freq: v };
  if (v === 'weekdays' && (!sc.days || sc.days.length < 2)) n.days = [1, 2, 3, 4, 5];
  if (v === 'weekly') n.days = [sc.days && sc.days.length ? sc.days[0] : weekdayOf(today)];
  return n;
}
export function pickDay(sc: Schedule, d: number): Schedule {
  if (sc.freq === 'weekly') return { ...sc, days: [d] };
  const days = [...(sc.days || [])];
  const i = days.indexOf(d);
  if (i > -1) days.splice(i, 1); else days.push(d);
  return { ...sc, days };
}
export const dayOn = (sc: Schedule, d: number) => (sc.freq === 'weekly' ? (sc.days || [])[0] === d : (sc.days || []).includes(d));
// what is saved, as the web reads its fields (readSchedule)
export function readSchedule(sc: Schedule, monthDay: string, every: string, today: string): Schedule {
  const start = sc.startDate || today;
  const out: Schedule = {
    freq: sc.freq, days: [...(sc.days || [])].sort(), monthDay: Math.max(1, Math.min(31, Number(monthDay) || 1)),
    every: Math.max(2, Math.min(365, Number(every) || 2)), startDate: start, endDate: sc.endDate || null, time: sc.time || null,
  };
  if (out.freq === 'weekly') out.days = [out.days && out.days.length ? out.days[0] : weekdayOf(start)];
  return out;
}
export function rcPreview(sc: Schedule, today: string): string {
  const next = nextDue(sc, today), label = scheduleLabel(sc);
  return label ? label + (next ? ' · first ' + dayCap(next, today) : ' · no dates in that range') : '';
}
export function rcError(title: string, f: RcForm, sc: Schedule, today: string): string {
  if (!title.trim()) return 'Say what needs doing.';
  if (f.mode === 'assigned' && !f.assignee) return 'Choose who it’s for — or Anyone at Home.';
  if (sc.freq === 'weekdays' && !(sc.days || []).length) return 'Choose at least one day.';
  if (sc.endDate && sc.startDate && sc.endDate < sc.startDate) return 'It ends before it starts.';
  if (!nextDue(sc, today)) return 'There’s no date in that range.';
  return '';
}
export interface RcText { title: string; note: string; why: string; list: string[] }
export function rcFields(c: HomeCtx, f: RcForm, sc: Schedule, x: RcText, editing: Template | null, timezone: string, nowIso: string): Record<string, unknown> {
  const note = x.note.trim(), why = x.why.trim();
  const fields: Record<string, unknown> = {
    title: x.title.trim().slice(0, 280), note: note ? note.slice(0, 500) : null, mode: f.mode, assigneeUid: f.mode === 'assigned' ? f.assignee : null,
    visibility: rcShared(c, f) ? 'home' : 'private', schedule: sc, timezone,
    checklist: x.list.slice(0, 40).map((s) => s.slice(0, 200)), updatedAt: nowIso, updatedByUid: c.me,
  };
  if (why || (editing && editing.why)) fields.why = why ? why.slice(0, 300) : null;   // only when used: older rules don't know the field
  return fields;
}
export const rcNewDoc = (homeId: string, me: string, fields: Record<string, unknown>, nowIso: string) =>
  ({ homeId, createdByUid: me, status: 'active', createdAt: nowIso, ...fields });
export function rcSavedToast(sc: Schedule, editing: boolean, today: string): string {
  if (editing) return 'Saved — from the next one';
  const next = nextDue(sc, today);
  return 'Set up · ' + (next === today ? 'the first is today' : 'first ' + dayCap(next || today, today));
}
export const endedCount = (ts: Template[]) => ts.filter((t) => t.status === 'ended').length;

// ---- ongoing: start one, edit it, or move a request into it ----
export const ogTitle = (editing: boolean, fromReq: boolean) => (editing ? 'Edit ongoing task' : fromReq ? 'Move to Ongoing' : 'New ongoing task');
export const ogSaveLabel = (editing: boolean, fromReq: boolean) => (editing ? 'Save' : fromReq ? 'Move to Ongoing' : 'Start it');
export const canMoveToOngoing = (c: HomeCtx, r: HomeReq) => c.admin && ['requested', 'planned', 'in_progress'].includes(r.status) && !r.ongoingId && !r.recurringId && !r.kind;
export function ogFromNote(c: HomeCtx, r: HomeReq, actionDate: string | null): string {
  return '“' + r.text + '” becomes its first step, with no date of its own' + (actionDate ? ' (it comes off your day, ' + shortDay(actionDate) + ')' : '') +
    ' — the steps you add carry the dates.' + (r.requesterUid !== c.me ? ' It’s still ' + nameOf(c, r.requesterUid) + '’s request, and they see where it stands.' : '');
}
export function ogFields(title: string, why: string, note: string, shared: boolean): Record<string, unknown> {
  const n = note.trim(), w = why.trim();
  return { title: title.trim().slice(0, 280), note: n ? n.slice(0, 500) : null, why: w ? w.slice(0, 300) : null, visibility: shared ? 'home' : 'private' };
}
export function ogNewDoc(homeId: string, me: string, fields: Record<string, unknown>, fromReq: HomeReq | null, nowIso: string): Record<string, unknown> {
  return {
    homeId, createdByUid: me, participants: uniq([me, ...(fromReq ? fromReq.participants || [] : [])]), status: 'active', stepOrder: fromReq ? [fromReq.id] : [],
    fromRequestId: fromReq ? fromReq.id : null, createdAt: nowIso, updatedAt: nowIso, updatedByUid: me, ...fields,
  };
}
export const fromReqPatch = (ogId: string, nowIso: string) => ({ ongoingId: ogId, requestedTiming: 'none', requestedDate: null, updatedAt: nowIso });
export const ogSavedToast = (editing: boolean, fromReq: boolean) => (editing ? 'Saved' : fromReq ? 'Moved to Ongoing' : 'Started — now add its steps');

// ---- when: Today, Tomorrow, Choose date, No date (hbWhenChips, hbTiming) ----
export interface When { kind: 'today' | 'date' | 'none'; date?: string; chosen?: boolean }
export const WHEN_OPTS: [string, string][] = [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['date', 'Choose date'], ['none', 'No date']];
export const whenKind = (w: When, today: string) => (w.kind === 'date' && w.date === addDays(today, 1) && !w.chosen ? 'tomorrow' : w.kind);
export function pickWhen(k: string, date: string, today: string): When {
  if (k === 'tomorrow') return { kind: 'date', date: addDays(today, 1) };
  if (k === 'date') return { kind: 'date', date: date || addDays(today, 1), chosen: true };
  return { kind: k as 'today' | 'none' };
}
export function timingOf(w: When): { requestedTiming: string; requestedDate: string | null } {
  if (w.kind === 'today') return { requestedTiming: 'today', requestedDate: null };
  if (w.kind === 'none') return { requestedTiming: 'none', requestedDate: null };
  return { requestedTiming: 'date', requestedDate: w.date || null };
}

// ---- steps: each an ordinary request, in the ongoing task ----
export const stepsButton = (n: number) => (n > 1 ? 'Add ' + Math.min(n, 40) + ' steps' : 'Add step');
export function stepDoc(homeId: string, me: string, text: string, to: string, w: When, o: Ongoing, nowIso: string): Record<string, unknown> {
  const tm = timingOf(w);
  return {
    homeId, text: text.slice(0, 280), note: null, requestedTiming: tm.requestedTiming, requestedDate: tm.requestedDate,
    requesterUid: me, assigneeUid: to, createdByUid: me, participants: uniq([me, to]), visibility: o.visibility === 'home' ? 'home' : 'private',
    status: 'requested', plannedDate: null, linkedActionId: null, createdAt: nowIso, updatedAt: nowIso,
    latestUpdateAt: nowIso, latestUpdateByUid: me, latestUpdateType: 'created', readAt: { [me]: nowIso }, ongoingId: o.id,
  };
}
export function stepMeta(w: When, o: Ongoing, batchId: string | null): Record<string, unknown> {
  const tm = timingOf(w);
  const m: Record<string, unknown> = { timing: tm.requestedTiming, date: tm.requestedDate, ongoingId: o.id };
  if (batchId) m.batchId = batchId;
  return m;
}
export function stepsOgPatch(o: Ongoing, ids: string[], to: string, me: string, nowIso: string): Record<string, unknown> {
  return { stepOrder: [...(o.stepOrder || []), ...ids].slice(-100), participants: uniq([...(o.participants || []), to]), updatedAt: nowIso, updatedByUid: me };
}
export function stepsToast(c: HomeCtx, n: number, to: string): string {
  if (n === 1) return to === c.me ? 'Step added' : 'Step added for ' + nameOf(c, to);
  return n + ' steps added' + (to === c.me ? '' : ' for ' + nameOf(c, to));
}

// ---- waiting on someone ----
export function waitingNext(prev: Ongoing['waiting'], who: string, chase: string | null, me: string, today: string) {
  return { on: who, since: prev && prev.on === who && prev.since ? prev.since : today, chaseBy: chase, byUid: me };
}
export const waitingUnchanged = (prev: Ongoing['waiting'], who: string, chase: string | null, note: string) =>
  !!prev && prev.on === who && (prev.chaseBy || null) === chase && !note;
export function waitingToast(who: string, chase: string | null, today: string): string {
  return 'Waiting on ' + who + (chase ? ' · ' + (chase < today ? 'chase was due ' : 'chase ') + dayWord(chase, today) : '');
}
// "Chase Tara — Kitchen refit", an Action on today, once
export const chaseTitle = (o: Ongoing) => ('Chase ' + (o.waiting ? o.waiting.on : '') + ' — ' + o.title).slice(0, 280);
