// Challenges: a port of index.html's CHALLENGE, CHALLENGE TASKS, WEEKLY TARGETS and "challenge
// tasks as Actions" (challengeState … reconcileChallengeActions), and the edits of
// openChallengeTaskSheet / openWeeklyTargetSheet (czApplyEdit, czRemoveTask, czwApplyEdit,
// czwRemove). A change to those rules in index.html should be made here too.
//
// A challenge is a named date range; Day 1 is its start date. Its record (ledger_challenges/<id>)
// holds its daily tasks and weekly targets. What happens on a day lives on that day's plan:
//   plan.challengeLog[cid][taskId] = { value, at }      (count: a number; check: true)
//   plan.challengeTaskEdits[cid][taskId] = patch         ("just this day")
//   plan.challengeActions[cid][taskId] = actionId        (the day's Action was made)
// A steps task stores nothing: it reads the day's Steps record.
//
// Everything here is pure. Writes come back as a new challenge record (built on the stored one)
// and plan patches (each field built on the day's plan), for data/challengeData.ts to save.
import type { Action, Plan } from './types';
import { addDays } from './dates';
import { daysBetween, dateRangeLabel, fmtSteps } from './me';
import { activeChallenge, challengeState } from './progress';

export { activeChallenge, challengeState };

export type CzKind = 'count' | 'check' | 'steps';
type Patch = Record<string, unknown>;
export interface CzTask {
  id: string; title: string; kind?: CzKind; target?: number | null; unit?: string | null; asAction?: boolean;
  fromDate?: string; untilDate?: string; versions?: { from: string; patch: Patch }[]; removed?: boolean; createdAt?: string;
  weeklyId?: string; fromWeekly?: boolean;
  [k: string]: unknown;
}
export interface CzWeekly {
  id: string; title: string; kind?: 'count' | 'steps'; target?: number | null; unit?: string | null; dailyGoal?: number | null;
  fromWeek?: number; untilWeek?: number; versions?: { fromWeek: number; patch: Patch }[]; weekEdits?: Record<string, Patch>;
  removed?: boolean; createdAt?: string;
  [k: string]: unknown;
}
export interface CzChallenge {
  id: string; title?: string; status?: string; startDate?: string; endDate?: string; notes?: string;
  tasks?: unknown[]; weeklyTargets?: unknown[];
  [k: string]: unknown;
}
// what the rules read: the challenge's plans (by date), the Steps record (by date), the Actions
export interface CzData { plans: Record<string, Plan | undefined>; steps: Record<string, { steps?: unknown; [k: string]: unknown } | undefined>; actions: Action[]; today: string }
// a change to save: the challenge record (or null) and plan patches by date
export interface CzWrites { challenge: CzChallenge | null; plans: Record<string, Patch> }

export const CZ_KIND_LABEL: Record<CzKind, string> = { count: 'Count', check: 'Yes / no', steps: 'Steps' };
export const CZ_FIELDS = ['title', 'target', 'unit', 'asAction'] as const;
export const CZW_FIELDS = ['title', 'target', 'unit', 'dailyGoal'] as const;

const sd = (c: CzChallenge) => String(c.startDate || '');
const ed = (c: CzChallenge) => String(c.endDate || '');
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const num = (v: unknown) => Number(v) || 0;
export const czUid = () => 'l' + Math.random().toString(36).slice(2, 10);

// ---- dates ----
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const NARROW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const d0 = (s: string) => new Date(s + 'T00:00:00');
// "Tue 15 Dec" (shortDayLabel)
export function shortDayLabel(ds: string): string { const d = d0(ds); return DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()]; }
export const narrowDay = (ds: string) => NARROW[d0(ds).getDay()];
export const shortWeekday = (ds: string) => DOW[d0(ds).getDay()];
export const czDayWord = (ds: string, today: string) => (ds === today ? 'today' : shortDayLabel(ds));

// ---- the challenge ----
export function challengeTotalDays(c: CzChallenge): number { return daysBetween(sd(c), ed(c)) + 1; }
export function challengeDayOn(c: CzChallenge, ds: string): number { return daysBetween(sd(c), ds) + 1; }
// a challenge's days that fall in [a, b], as "Days 13–19 of 75" — or null if none do
export function challengeSpanLabel(c: CzChallenge, a: string, b: string): string | null {
  const s0 = a > sd(c) ? a : sd(c), e0 = b < ed(c) ? b : ed(c);
  if (s0 > e0) return null;
  const d1 = challengeDayOn(c, s0), d2 = challengeDayOn(c, e0), tot = challengeTotalDays(c);
  return d1 === d2 ? 'Day ' + d1 + ' of ' + tot : 'Days ' + d1 + '–' + d2 + ' of ' + tot;
}
// the day the detail shows: no later than today or the end, no earlier than the start (clampDay)
export function clampDay(c: CzChallenge, day: string, today: string): string {
  const last = ed(c) < today ? ed(c) : today;
  let d = day > last ? last : day;
  if (d < sd(c)) d = sd(c);
  return d;
}
// "47 days · today is Day 13 of 47" under the dates, or the warning (openChallengeForm)
export function challengeDerived(start: string, end: string, today: string): { text: string; warn: boolean } {
  if (!start || !end || end < start) return { text: 'The end date must be on or after the start.', warn: true };
  const c = { id: '', startDate: start, endDate: end }, st = challengeState(c, today);
  return { text: challengeTotalDays(c) + ' days · ' + (st.phase === 'during' ? 'today is ' + st.label : st.phase === 'before' ? st.label.toLowerCase() : 'already ended'), warn: false };
}

// ---- daily tasks ----
export function challengeTasks(c: CzChallenge | null): CzTask[] {
  return c && Array.isArray(c.tasks) ? (c.tasks as CzTask[]).filter((t) => t && t.id && t.title) : [];
}
function planOf(d: CzData, ds: string): Record<string, unknown> { return obj(d.plans[ds]); }
export function czDayEdits(d: CzData, c: CzChallenge, ds: string): Record<string, Patch> {
  return obj(obj(planOf(d, ds).challengeTaskEdits)[c.id]) as Record<string, Patch>;
}
// the task as it stands on a date, or null when it does not apply that day
// (withRemoved: its shape even on a day it was taken off)
export function challengeTaskOn(d: CzData, c: CzChallenge, t: CzTask, ds: string, withRemoved?: boolean): CzTask | null {
  if (t.fromDate && ds < t.fromDate) return null;
  if (t.untilDate && ds > t.untilDate) return null;
  const e: Record<string, unknown> = {};
  Object.keys(t).forEach((k) => { if (k !== 'versions') e[k] = t[k]; });
  (t.versions || []).slice().sort((a, b) => (a.from < b.from ? -1 : 1)).forEach((v) => {
    if (v.from <= ds) Object.assign(e, v.patch || {});
  });
  Object.assign(e, czDayEdits(d, c, ds)[t.id] || {});
  return e.removed && !withRemoved ? null : (e as CzTask);
}
export function challengeTasksOn(d: CzData, c: CzChallenge, ds: string): CzTask[] {
  const own = challengeTasks(c).map((t) => challengeTaskOn(d, c, t, ds)).filter((t): t is CzTask => !!t);
  return own.concat(czWeeklyDailyTasks(d, c, ds, own));
}
// a weekly target's daily goal is also one of the day's tasks (not when the challenge already
// has its own daily steps task — one steps line a day)
export function czWeeklyDailyTasks(d: CzData, c: CzChallenge, ds: string, own: CzTask[]): CzTask[] {
  const hasSteps = own.some((t) => t.kind === 'steps');
  return czWeeklyOnDate(c, ds).filter((t) => num(t.dailyGoal) > 0 && !(t.kind === 'steps' && hasSteps)).map((t) => ({
    id: 'wg-' + t.id, weeklyId: t.id, fromWeekly: true, title: t.title, kind: t.kind,
    target: Number(t.dailyGoal), unit: t.kind === 'count' ? (t.unit || 'reps') : null, asAction: false,
  }));
}
// the day's own Action for a task, wherever it has since been moved
export function czLinkedAction(d: CzData, c: CzChallenge, t: CzTask, ds: string): Action | null {
  return d.actions.find((x) => x.challengeTaskId === t.id && x.challengeId === c.id && x.czDate === ds) || null;
}
function stepsOn(d: CzData, ds: string): number | null {
  const r = d.steps[ds];
  return r ? parseInt(String(r.steps), 10) : null;
}
export function challengeTaskValue(d: CzData, c: CzChallenge, t: CzTask, ds: string): number | boolean | null {
  if (t.kind === 'steps') return stepsOn(d, ds);
  const e = obj(obj(obj(planOf(d, ds).challengeLog)[c.id])[t.weeklyId || t.id]);
  return 'value' in e ? (e.value as number | boolean | null) : null;
}
function metByValue(t: CzTask, v: number | boolean | null): boolean {
  return t.kind === 'check' ? v === true : v != null && (num(t.target) > 0 ? Number(v) >= num(t.target) : Number(v) > 0);
}
// t: the task as it stands that day. Completing its Action counts for a count or a yes/no;
// steps are evidence and only the Steps record can meet them.
export function challengeTaskMet(d: CzData, c: CzChallenge, t: CzTask, ds: string): boolean {
  const met = metByValue(t, challengeTaskValue(d, c, t, ds));
  if (met || t.kind === 'steps') return met;
  const a = czLinkedAction(d, c, t, ds);
  return !!(a && a.status === 'completed');
}
export function challengeTaskUnit(t: { kind?: string; unit?: string | null }): string { return t.kind === 'steps' ? 'steps' : t.unit || 'reps'; }
const kFmt = (n: number) => (n >= 1000 ? Math.round(n / 100) / 10 + 'k' : String(n));
// "8,420 / 10,000", "30 / 50 reps", "Done" — a day's result against the daily target
export function challengeTaskProgress(d: CzData, c: CzChallenge, t: CzTask, ds: string, short?: boolean): string {
  const v = challengeTaskValue(d, c, t, ds);
  const viaAction = t.kind !== 'steps' && challengeTaskMet(d, c, t, ds) && !metByValue(t, v);
  if (t.kind === 'check') return v === true || viaAction ? 'Done' : short ? '' : 'Not yet';
  if (viaAction && short) return 'Done';
  let fmt: (n: number) => string = t.kind === 'steps' ? (n) => fmtSteps(n) : (n) => String(n);
  const target = num(t.target) > 0 ? num(t.target) : null;
  if (short && t.kind === 'steps') fmt = kFmt;
  const shown = v == null ? (short ? '0' : '—') : fmt(Number(v));
  return (target ? shown + ' / ' + fmt(target) + (short || t.kind === 'steps' ? '' : ' ' + challengeTaskUnit(t))
    : shown + (short ? '' : ' ' + challengeTaskUnit(t))) + (viaAction ? ' · done in Actions' : '');
}
export function challengeDayResult(d: CzData, c: CzChallenge, ds: string): { met: number; total: number } {
  const ts = challengeTasksOn(d, c, ds);
  return { met: ts.filter((t) => challengeTaskMet(d, c, t, ds)).length, total: ts.length };
}
// "Today · 2 of 3 done" on the tile, while the challenge runs and has tasks today
export function challengeTodayLine(d: CzData, c: CzChallenge): { text: string; all: boolean } | null {
  if (challengeState(c, d.today).phase !== 'during') return null;
  const r = challengeDayResult(d, c, d.today);
  return r.total ? { text: 'Today · ' + r.met + ' of ' + r.total + ' done', all: r.met === r.total } : null;
}
export function czTargetLabel(t: CzTask): string {
  if (t.kind === 'check') return 'Every day';
  return num(t.target) > 0 ? (t.kind === 'steps' ? fmtSteps(num(t.target)) + ' steps' : t.target + ' ' + challengeTaskUnit(t)) + ' a day' : 'Logged daily';
}
// the meta line under a task in the detail
export function czTaskMeta(d: CzData, c: CzChallenge, t: CzTask, ds: string, started: boolean): string {
  const prog = started ? challengeTaskProgress(d, c, t, ds) : czTargetLabel(t);
  return prog + (t.fromWeekly ? ' · daily goal of the weekly target' : t.kind === 'steps' ? ' · linked to Steps' : '') +
    (t.asAction && !(started && /in Actions$/.test(prog)) ? ' · in Actions' : '');
}
// a task taken off just this day stays in reach, so it can be brought back
export function czOffOn(d: CzData, c: CzChallenge, ds: string): CzTask[] {
  return challengeTasks(c).filter((t) => {
    const e = czDayEdits(d, c, ds)[t.id];
    return e && e.removed && (!t.fromDate || ds >= t.fromDate) && (!t.untilDate || ds <= t.untilDate);
  });
}
// Writes on top of the day's plan. null clears.
export function czLogPatch(plan: Plan | null | undefined, cid: string, tid: string, value: number | boolean | null, at: string): Patch {
  const log = { ...obj(obj(plan).challengeLog) };
  const mine = { ...obj(log[cid]) };
  if (value == null) delete mine[tid];
  else mine[tid] = { value, at };
  log[cid] = mine;
  return { challengeLog: log };
}
// the daily target steps carry while the challenge has a steps task that day
export function challengeStepsTarget(d: CzData, c: CzChallenge | null, ds: string): number | null {
  if (!c || ds < sd(c) || ds > ed(c)) return null;
  const t = challengeTasksOn(d, c, ds).find((x) => x.kind === 'steps' && num(x.target) > 0);
  if (t) return num(t.target);
  const w = czWeeklyOnDate(c, ds).find((x) => x.kind === 'steps' && num(x.dailyGoal) > 0);
  return w ? num(w.dailyGoal) : null;
}
// "How the days have gone": the last seven challenge days and the running count
export function czDaysComplete(d: CzData, c: CzChallenge): { days: { date: string; met: number; total: number; cls: 'all' | 'some' | 'none' }[]; complete: number; n: number } {
  const last = ed(c) < d.today ? ed(c) : d.today;
  let from = addDays(last, -6);
  if (from < sd(c)) from = sd(c);
  const days: { date: string; met: number; total: number; cls: 'all' | 'some' | 'none' }[] = [];
  for (let x = from; x <= last; x = addDays(x, 1)) {
    const r = challengeDayResult(d, c, x);
    days.push({ date: x, ...r, cls: !r.total ? 'none' : r.met === r.total ? 'all' : r.met ? 'some' : 'none' });
  }
  let complete = 0, n = 0;
  for (let x = sd(c); x <= last; x = addDays(x, 1)) {
    const r = challengeDayResult(d, c, x);
    if (r.total) { n++; if (r.met === r.total) complete++; }
  }
  return { days, complete, n };
}

// ---- weekly targets (the challenge's own weeks, Week 1 from its start date) ----
export function czWeekOf(c: CzChallenge, ds: string): number { return Math.floor(daysBetween(sd(c), ds) / 7) + 1; }
export function czWeekCount(c: CzChallenge): number { return Math.ceil(challengeTotalDays(c) / 7); }
export function czWeekRange(c: CzChallenge, w: number): { start: string; end: string } {
  const start = addDays(sd(c), (w - 1) * 7), end = addDays(start, 6);
  return { start, end: end > ed(c) ? ed(c) : end };
}
export function czWeekDays(c: CzChallenge, w: number): string[] {
  const r = czWeekRange(c, w), out: string[] = [];
  for (let x = r.start; x <= r.end; x = addDays(x, 1)) out.push(x);
  return out;
}
export function czWeeklyTargets(c: CzChallenge | null): CzWeekly[] {
  return c && Array.isArray(c.weeklyTargets) ? (c.weeklyTargets as CzWeekly[]).filter((t) => t && t.id && t.title) : [];
}
export function czWeeklyOn(c: CzChallenge, t: CzWeekly, w: number, withRemoved?: boolean): CzWeekly | null {
  if (t.fromWeek && w < t.fromWeek) return null;
  if (t.untilWeek && w > t.untilWeek) return null;
  const e: Record<string, unknown> = {};
  Object.keys(t).forEach((k) => { if (k !== 'versions' && k !== 'weekEdits') e[k] = t[k]; });
  (t.versions || []).slice().sort((a, b) => a.fromWeek - b.fromWeek).forEach((v) => {
    if (v.fromWeek <= w) Object.assign(e, v.patch || {});
  });
  Object.assign(e, (t.weekEdits || {})[w] || {});
  return e.removed && !withRemoved ? null : (e as CzWeekly);
}
export function czWeeklyListOn(c: CzChallenge, w: number): CzWeekly[] {
  return czWeeklyTargets(c).map((t) => czWeeklyOn(c, t, w)).filter((t): t is CzWeekly => !!t);
}
export function czWeeklyOnDate(c: CzChallenge | null, ds: string): CzWeekly[] {
  if (!c || ds < sd(c) || ds > ed(c)) return [];
  return czWeeklyListOn(c, czWeekOf(c, ds));
}
export function czWeeklyOff(c: CzChallenge, w: number): CzWeekly[] {
  return czWeeklyTargets(c).filter((t) => {
    const e = (t.weekEdits || {})[w];
    return e && e.removed && (!t.fromWeek || w >= t.fromWeek) && (!t.untilWeek || w <= t.untilWeek);
  });
}
export function czWeeklyDayValue(d: CzData, c: CzChallenge, t: CzWeekly, ds: string): number | null {
  if (t.kind === 'steps') return stepsOn(d, ds);
  const e = obj(obj(obj(planOf(d, ds).challengeLog)[c.id])[t.id]);
  return 'value' in e ? num(e.value) : null;
}
export interface CzWeekStatus { total: number; target: number | null; met: boolean; remaining: number | null; daysLeft: number; perDay: number | null; goal: number | null; atGoal: number; days: number; logged: number }
// where a week stands: its total, what is left, and how much a day would finish it
export function czWeeklyStatus(d: CzData, c: CzChallenge, t: CzWeekly, w: number): CzWeekStatus {
  const days = czWeekDays(c, w);
  let total = 0, atGoal = 0, logged = 0;
  const goal = num(t.dailyGoal) > 0 ? num(t.dailyGoal) : null;
  days.forEach((x) => {
    const v = czWeeklyDayValue(d, c, t, x);
    if (v == null) return;
    logged++; total += v;
    if (goal && v >= goal) atGoal++;
  });
  const target = num(t.target) > 0 ? num(t.target) : null;
  const left = days.filter((x) => x >= d.today).length;
  const remaining = target ? Math.max(0, target - total) : null;
  return { total, target, met: !!(target && total >= target), remaining, daysLeft: left,
    perDay: remaining && left ? Math.ceil(remaining / left) : null, goal, atGoal, days: days.length, logged };
}
export function czWeeklyFmt(t: { kind?: string }, n: number): string { return t.kind === 'steps' ? fmtSteps(n) : String(n); }
export function czWeeklyUnit(t: { kind?: string; unit?: string | null }): string { return t.kind === 'steps' ? 'steps' : t.unit || 'reps'; }
// "120 / 350", short; the long form adds what is left and the daily goal
export function czWeeklyProgress(d: CzData, c: CzChallenge, t: CzWeekly, w: number, short?: boolean): string {
  const st = czWeeklyStatus(d, c, t, w);
  const k = (n: number) => (t.kind === 'steps' && short && n >= 1000 ? Math.round(n / 100) / 10 + 'k' : czWeeklyFmt(t, n));
  const head = st.target ? k(st.total) + ' / ' + k(st.target) : k(st.total);
  if (short) return head;
  const bits = [head + ' ' + czWeeklyUnit(t)];
  if (st.met) bits.push('done for the week');
  else if (st.remaining != null && st.perDay && st.daysLeft > 1) bits.push(czWeeklyFmt(t, st.remaining) + ' to go · about ' + czWeeklyFmt(t, st.perDay) + ' a day');
  else if (st.remaining != null && st.daysLeft === 1) bits.push(czWeeklyFmt(t, st.remaining) + ' to go today');
  else if (st.remaining) bits.push(czWeeklyFmt(t, st.remaining) + ' short');
  if (st.goal) bits.push(st.atGoal + (st.atGoal === 1 ? ' day' : ' days') + ' at ' + (t.kind === 'steps' && st.goal >= 1000 ? st.goal / 1000 + 'k' : czWeeklyFmt(t, st.goal)));
  return bits.join(' · ');
}
export function czWeeklyTargetLabel(t: CzWeekly): string {
  let s = num(t.target) > 0 ? czWeeklyFmt(t, num(t.target)) + ' ' + czWeeklyUnit(t) + ' a week' : 'Totalled weekly';
  if (num(t.dailyGoal) > 0) s += ' · aim for ' + czWeeklyFmt(t, num(t.dailyGoal)) + ' a day';
  return s;
}
export function czWeekLabel(c: CzChallenge, w: number): string {
  const r = czWeekRange(c, w);
  return 'Week ' + w + ' of ' + czWeekCount(c) + ' · ' + dateRangeLabel(r.start, r.end);
}

// ---- editing a daily task: one day, this day onwards, or every day (czApplyEdit) ----
export type CzScope = 'day' | 'forward' | 'all';
export function czSaveTask(c: CzChallenge, task: CzTask, now: string): CzChallenge {
  const list = challengeTasks(c).slice();
  const i = list.findIndex((x) => x.id === task.id);
  if (i > -1) list[i] = task; else list.push(task);
  return { ...c, tasks: list, updatedAt: now };
}
export function czApplyEdit(d: CzData, c: CzChallenge, t: CzTask, ds: string, scopeIn: CzScope, patch: Patch, now: string): CzWrites {
  let scope = scopeIn;
  const first = t.fromDate && t.fromDate > sd(c) ? t.fromDate : sd(c);
  if (scope === 'forward' && ds <= first && !t.fromDate) scope = 'all';
  const widen = (scope === 'all' && (t.fromDate || t.untilDate)) || (scope === 'forward' && t.untilDate);
  if (!Object.keys(patch).length && !widen) return { challenge: null, plans: {} };
  if (scope === 'day') {
    const all = { ...obj(planOf(d, ds).challengeTaskEdits) };
    const mine = { ...obj(all[c.id]) };
    mine[t.id] = { ...obj(mine[t.id]), ...patch };
    all[c.id] = mine;
    return { challenge: null, plans: { [ds]: { challengeTaskEdits: all } } };
  }
  const next: CzTask = { ...t };
  delete next.untilDate;
  if (scope === 'all') delete next.fromDate;
  let versions = (t.versions || []).map((v) => ({ from: v.from, patch: { ...v.patch } }));
  if (scope === 'forward') {
    versions.forEach((v) => { if (v.from > ds) Object.assign(v.patch, patch); });
    const own = versions.find((v) => v.from === ds);
    if (own) Object.assign(own.patch, patch); else versions.push({ from: ds, patch: { ...patch } });
  } else {
    Object.assign(next, patch);
    versions.forEach((v) => { Object.keys(patch).forEach((k) => { delete v.patch[k]; }); });
    versions = versions.filter((v) => Object.keys(v.patch).length);
  }
  // the same fields as one-day exceptions in range give way
  const plans: Record<string, Patch> = {};
  Object.keys(d.plans).forEach((date) => {
    const ex0 = obj(obj(obj(planOf(d, date).challengeTaskEdits)[c.id])[t.id]);
    if (!Object.keys(ex0).length || !(scope === 'all' || date >= ds)) return;
    const ex = { ...ex0 };
    let hit = false;
    Object.keys(patch).forEach((k) => { if (k in ex) { delete ex[k]; hit = true; } });
    if (!hit) return;
    const allE = { ...obj(planOf(d, date).challengeTaskEdits) }, mineE = { ...obj(allE[c.id]) };
    if (Object.keys(ex).length) mineE[t.id] = ex; else delete mineE[t.id];
    allE[c.id] = mineE;
    plans[date] = { challengeTaskEdits: allE };
  });
  next.versions = versions;
  return { challenge: czSaveTask(c, next, now), plans };
}
export function czRemoveTask(d: CzData, c: CzChallenge, t: CzTask, ds: string, scopeIn: CzScope, now: string): CzWrites {
  let scope = scopeIn;
  const first = t.fromDate && t.fromDate > sd(c) ? t.fromDate : sd(c);
  if (scope === 'forward' && ds <= first) scope = 'all';
  if (scope === 'day') return czApplyEdit(d, c, t, ds, 'day', { removed: true }, now);
  if (scope === 'forward') {
    return { challenge: czSaveTask(c, { ...t, untilDate: addDays(ds, -1), versions: (t.versions || []).filter((v) => v.from < ds) }, now), plans: {} };
  }
  return { challenge: { ...c, tasks: challengeTasks(c).filter((x) => x.id !== t.id), updatedAt: now }, plans: {} };
}
// what changed from this day's shape — and, for a wider scope, any name or target that differs
// somewhere in it, so "every day: 40" means 40 on every day
export function czTaskPatch(d: CzData, c: CzChallenge, task: CzTask, shown: CzTask, vals: Patch, scope: CzScope, ds: string, offDay: boolean): Patch {
  const patch: Patch = {};
  const norm = (v: unknown) => (v == null ? null : v);
  CZ_FIELDS.forEach((k) => {
    const a = k === 'asAction' ? !!shown[k] : norm(shown[k]), b = k === 'asAction' ? !!vals[k] : norm(vals[k]);
    if (a !== b) patch[k] = vals[k];
  });
  if (scope !== 'day') (['title', 'target', 'unit'] as const).forEach((k) => {
    if (k in patch) return;
    const differs = norm(task[k]) !== norm(vals[k]) ||
      (task.versions || []).some((v) => k in v.patch && norm(v.patch[k]) !== norm(vals[k])) ||
      Object.keys(d.plans).some((date) => {
        const e = obj(obj(obj(planOf(d, date).challengeTaskEdits)[c.id])[task.id]);
        return k in e && (scope === 'all' || date >= ds) && norm(e[k]) !== norm(vals[k]);
      });
    if (differs) patch[k] = vals[k];
  });
  if (offDay && scope === 'day') patch.removed = false;
  return patch;
}
// a new daily task: a one-off for the day, or every day from it
export function czNewTask(c: CzChallenge, kind: CzKind, vals: Patch, scope: CzScope, ds: string, now: string): CzTask {
  const t: CzTask = { id: czUid(), title: String(vals.title || ''), createdAt: now, kind, versions: [], ...vals };
  if (scope === 'day') { t.fromDate = ds; t.untilDate = ds; } else if (ds > sd(c)) t.fromDate = ds;
  return t;
}

// ---- editing a weekly target: one week, this week on, or every week ----
export type CzwScope = 'week' | 'forward' | 'all';
export function czwSave(c: CzChallenge, t: CzWeekly, now: string): CzChallenge {
  const list = czWeeklyTargets(c).slice();
  const i = list.findIndex((x) => x.id === t.id);
  if (i > -1) list[i] = t; else list.push(t);
  return { ...c, weeklyTargets: list, updatedAt: now };
}
export function czwApplyEdit(c: CzChallenge, t: CzWeekly, w: number, scopeIn: CzwScope, patch: Patch, now: string): CzChallenge {
  let scope = scopeIn;
  const first = t.fromWeek && t.fromWeek > 1 ? t.fromWeek : 1;
  if (scope === 'forward' && w <= first && !t.fromWeek) scope = 'all';
  const next: CzWeekly = { ...t };
  const edits: Record<string, Patch> = {};
  Object.keys(t.weekEdits || {}).forEach((k) => { edits[k] = { ...(t.weekEdits as Record<string, Patch>)[k] }; });
  let versions = (t.versions || []).map((v) => ({ fromWeek: v.fromWeek, patch: { ...v.patch } }));
  if (scope === 'week') {
    edits[w] = { ...(edits[w] || {}), ...patch };
  } else {
    delete next.untilWeek;
    if (scope === 'all') delete next.fromWeek;
    if (scope === 'forward') {
      versions.forEach((v) => { if (v.fromWeek > w) Object.assign(v.patch, patch); });
      const own = versions.find((v) => v.fromWeek === w);
      if (own) Object.assign(own.patch, patch); else versions.push({ fromWeek: w, patch: { ...patch } });
    } else {
      Object.assign(next, patch);
      versions.forEach((v) => { Object.keys(patch).forEach((k) => { delete v.patch[k]; }); });
      versions = versions.filter((v) => Object.keys(v.patch).length);
    }
    Object.keys(edits).forEach((k) => {
      if (scope === 'forward' && Number(k) < w) return;
      Object.keys(patch).forEach((f) => { delete edits[k][f]; });
      if (!Object.keys(edits[k]).length) delete edits[k];
    });
  }
  next.versions = versions;
  next.weekEdits = edits;
  return czwSave(c, next, now);
}
export function czwRemove(c: CzChallenge, t: CzWeekly, w: number, scopeIn: CzwScope, now: string): CzChallenge {
  let scope = scopeIn;
  const first = t.fromWeek && t.fromWeek > 1 ? t.fromWeek : 1;
  if (scope === 'forward' && w <= first) scope = 'all';
  if (scope === 'week') return czwApplyEdit(c, t, w, 'week', { removed: true }, now);
  if (scope === 'forward') {
    const edits: Record<string, Patch> = {};
    Object.keys(t.weekEdits || {}).forEach((k) => { if (Number(k) < w) edits[k] = (t.weekEdits as Record<string, Patch>)[k]; });
    return czwSave(c, { ...t, untilWeek: w - 1, weekEdits: edits, versions: (t.versions || []).filter((v) => v.fromWeek < w) }, now);
  }
  return { ...c, weeklyTargets: czWeeklyTargets(c).filter((x) => x.id !== t.id), updatedAt: now };
}
export function czwPatch(target: CzWeekly, shown: CzWeekly, vals: Patch, scope: CzwScope, w: number, offWeek: boolean): Patch {
  const patch: Patch = {};
  const norm = (v: unknown) => (v == null ? null : v);
  CZW_FIELDS.forEach((k) => { if (norm(shown[k]) !== norm(vals[k])) patch[k] = vals[k]; });
  if (scope !== 'week') CZW_FIELDS.forEach((k) => {
    if (k in patch) return;
    const differs = norm(target[k]) !== norm(vals[k]) ||
      (target.versions || []).some((v) => k in v.patch && norm(v.patch[k]) !== norm(vals[k])) ||
      Object.keys(target.weekEdits || {}).some((wk) => {
        const e = (target.weekEdits as Record<string, Patch>)[wk];
        return k in e && (scope === 'all' || Number(wk) >= w) && norm(e[k]) !== norm(vals[k]);
      });
    if (differs) patch[k] = vals[k];
  });
  if (offWeek && scope === 'week') patch.removed = false;
  return patch;
}
// whether a weekly edit writes anything (a wider scope also carries it past an end it had)
export function czwChanges(target: CzWeekly, scope: CzwScope, patch: Patch): boolean {
  return !!(Object.keys(patch).length || (scope !== 'week' && (target.untilWeek || (scope === 'all' && target.fromWeek))));
}
export function czwNew(kind: 'count' | 'steps', vals: Patch, scope: CzwScope, w: number, now: string): CzWeekly {
  const t: CzWeekly = { id: czUid(), title: String(vals.title || ''), createdAt: now, kind, versions: [], weekEdits: {}, ...vals };
  if (scope === 'week') { t.fromWeek = w; t.untilWeek = w; } else if (w > 1) t.fromWeek = w;
  return t;
}

// ---- challenge tasks as Actions ----
// The day's Action is made when the day is opened (today or later) — never for days already
// past. Its id is fixed per task and day, and the day's plan remembers it was made, so an
// Action deleted by hand is not made again.
export function czActionId(c: CzChallenge, t: CzTask, ds: string): string { return 'cz-' + c.id + '-' + t.id + '-' + ds; }
export function czActionTitle(t: CzTask): string {
  const target = num(t.target) > 0 ? num(t.target) : null;
  if (t.kind === 'check' || !target) return t.title;
  return t.title + ' · ' + (t.kind === 'steps' ? fmtSteps(target) + ' steps' : target + ' ' + challengeTaskUnit(t));
}
export function czMadeOn(d: CzData, c: CzChallenge, ds: string): Record<string, string> {
  return obj(obj(planOf(d, ds).challengeActions)[c.id]) as Record<string, string>;
}
export function czMadePatch(plan: Plan | null | undefined, cid: string, made: Record<string, string>): Patch {
  return { challengeActions: { ...obj(obj(plan).challengeActions), [cid]: made } };
}
export type CzActionItem = Omit<Action, 'id'> & { id: string };
// the Actions a day still needs (ensureChallengeActions), and the day's "made" with them in
export function czEnsure(d: CzData, c: CzChallenge | null, ds: string, now: string): { made: Record<string, string>; items: CzActionItem[] } | null {
  if (!ds || ds < d.today || !c || ds < sd(c) || ds > ed(c)) return null;
  const made = czMadeOn(d, c, ds);
  const todo = challengeTasksOn(d, c, ds).filter((t) => t.asAction && !made[t.id]);
  if (!todo.length) return null;
  const next = { ...made };
  const items = todo.map((t) => {
    const id = czActionId(c, t, ds);
    next[t.id] = id;
    return {
      id, date: ds, originalDate: ds, title: czActionTitle(t), czTitle: czActionTitle(t),
      category: 'training', status: 'planned', priorityId: null, minVersion: null, disruptionReason: null,
      challengeId: c.id, challengeTaskId: t.id, czDate: ds, createdAt: now,
    } as CzActionItem;
  });
  return { made: next, items };
}
// After a task changes: today's and later Actions follow it. One no longer wanted goes (unless
// done) and is forgotten; one still wanted takes the new title unless renamed by hand.
export function czReconcile(d: CzData, c: CzChallenge, taskId?: string): { deletes: Action[]; retitles: { a: Action; title: string }[]; plans: Record<string, Patch> } {
  const today = d.today;
  const defs = challengeTasks(c);
  const madeBy: Record<string, Record<string, string>> = {};
  const madeFor = (ds: string) => (madeBy[ds] = madeBy[ds] || { ...czMadeOn(d, c, ds) });
  const deletes: Action[] = [], retitles: { a: Action; title: string }[] = [];
  d.actions.filter((x) => x.challengeId === c.id && x.czDate && String(x.czDate) >= today && (!taskId || x.challengeTaskId === taskId)).forEach((a) => {
    const ds = String(a.czDate);
    const def = defs.find((t) => t.id === a.challengeTaskId);
    const inRange = c.status === 'active' && ds >= sd(c) && ds <= ed(c);
    const t = def && inRange ? challengeTaskOn(d, c, def, ds) : null;
    if (!t || !t.asAction) {
      if (a.status === 'completed') return;
      deletes.push(a);
      delete madeFor(ds)[String(a.challengeTaskId)];
    } else if (a.status !== 'completed' && a.title === a.czTitle && a.title !== czActionTitle(t)) {
      retitles.push({ a, title: czActionTitle(t) });
    }
  });
  // a day whose Action was switched off and on again is made afresh
  const gone = new Set(deletes.map((a) => a.id));
  const made = madeFor(today);
  Object.keys(made).forEach((tid) => {
    if (!d.actions.some((x) => x.id === made[tid] && !gone.has(x.id))) {
      const def = defs.find((t) => t.id === tid);
      const t = def ? challengeTaskOn(d, c, def, today) : null;
      if (!t || !t.asAction) delete made[tid];
    }
  });
  const plans: Record<string, Patch> = {};
  Object.keys(madeBy).forEach((ds) => {
    if (JSON.stringify(madeBy[ds]) !== JSON.stringify(czMadeOn(d, c, ds))) plans[ds] = czMadePatch(d.plans[ds], c.id, madeBy[ds]);
  });
  return { deletes, retitles, plans };
}
// logging keeps the day's Action in step: met completes it, dropping below reopens it
export function czSyncStatus(d: CzData, c: CzChallenge, t: CzTask, ds: string, met: boolean): { a: Action; status: string } | null {
  const a = czLinkedAction(d, c, t, ds);
  if (!a) return null;
  if (met && a.status !== 'completed') return { a, status: 'completed' };
  if (!met && a.status === 'completed') return { a, status: 'planned' };
  return null;
}

// ---- applying writes to the data, so a later rule sees them ----
export function mergePlanPatches(...sets: Record<string, Patch>[]): Record<string, Patch> {
  const out: Record<string, Patch> = {};
  sets.forEach((s) => Object.keys(s).forEach((ds) => { out[ds] = { ...(out[ds] || {}), ...s[ds] }; }));
  return out;
}
export function withWrites(d: CzData, plans: Record<string, Patch>, gone: string[] = []): CzData {
  const next: Record<string, Plan | undefined> = { ...d.plans };
  Object.keys(plans).forEach((ds) => { next[ds] = { ...(next[ds] || { date: ds }), ...plans[ds] } as Plan; });
  const g = new Set(gone);
  return { ...d, plans: next, actions: g.size ? d.actions.filter((a) => !g.has(a.id)) : d.actions };
}
