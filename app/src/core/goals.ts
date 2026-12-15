// Goals (ledger_priorities): a year goal, or a 90-day goal under one, in an area. A port of
// index.html's goal model (goalHorizon … goalLineText, prioritySignals, goalEffortWeeks, the
// reviews' due rules): a change to those rules in index.html should be made there too.
// Counts, dates and the gap only, never a score (decided 2026-09-29).
import type { Action } from './types';
import { addDays } from './dates';
import { OUTCOME_RESULTS, WeekOutcome, weekOutcomes } from './plan';
import {
  Sess, StartsOn, dailySteps, dailyWeights, daysBetween, evidenceMatches, fmtSteps, inRolling, latestWeight, plural, prevQuarterOf,
  quarterEnd, quarterLabel, quarterOf, quarterStart, sameMonth, shortDate, stepsAverage, weekStart, weightGap,
} from './me';

export interface GoalValue { date: string; value: number | string; note?: string | null }
export interface GoalRec {
  id: string; title?: string; why?: string | null; note?: string | null; area?: string | null; horizon?: string; period?: string; parentId?: string | null;
  status?: string; closedAt?: string | null; evidenceType?: string | null; measure?: { kind?: string; unit?: string | null; start?: number | string | null; target?: number | string | null } | null;
  values?: GoalValue[]; carriedFrom?: string | null; createdAt?: string;
}
export interface WeekRec { id?: string; outcomes?: WeekOutcome[]; reviews?: Record<string, { at?: string; summary?: string; wins?: string; misses?: string; next?: string; patterns?: string }> }
export interface Line { text: string; quiet?: boolean }
export interface GoalCtx {
  goals: GoalRec[]; actions: Action[]; sessions: Sess[]; weeks: Record<string, WeekRec>; targetWeightKg: number | null; today: string; so: StartsOn;
}

export const GOAL_AREA_LABEL: Record<string, string> = { business: 'Business', personal: 'Personal' };
export const GOAL_VALUES_MAX = 60;
export const goalHorizon = (p: GoalRec | null | undefined) => (p && p.horizon === 'quarter' ? 'quarter' : 'year');
export const goalStatus = (p: GoalRec | null | undefined) => (p && (p.status === 'achieved' || p.status === 'dropped') ? p.status : 'active');
export const goalPeriod = (p: GoalRec, today: string) => p.period || (goalHorizon(p) === 'quarter' ? quarterOf(today) : today.slice(0, 4));
export const goalById = (c: { goals: GoalRec[] }, id: string | null | undefined) => (id && c.goals.find((p) => p.id === id)) || null;
export function goalArea(c: { goals: GoalRec[] }, p: GoalRec | null): string | null {
  if (!p) return null;
  if (p.area === 'business' || p.area === 'personal') return p.area;
  const parent = goalHorizon(p) === 'quarter' ? goalById(c, p.parentId) : null;
  return parent && (parent.area === 'business' || parent.area === 'personal') ? parent.area : null;
}
export const activeGoals = (goals: GoalRec[]) => goals.filter((p) => goalStatus(p) === 'active');
export const byGoalOrder = (today: string) => (a: GoalRec, b: GoalRec) => {
  const pa = goalPeriod(a, today), pb = goalPeriod(b, today);
  if (pa !== pb) return pa < pb ? -1 : 1;
  return String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1;
};
export const goalChildren = (c: { goals: GoalRec[]; today: string }, p: GoalRec) =>
  activeGoals(c.goals).filter((q) => goalHorizon(q) === 'quarter' && q.parentId === p.id).sort(byGoalOrder(c.today));

// ---- a number he updates ----
const CURRENCY = ['£', '$', '€'];
const finite = (v: unknown) => v !== null && v !== '' && v !== undefined && isFinite(Number(v));
export function goalMeasure(p: GoalRec) { const m = p.measure; return m && m.kind === 'number' && finite(m.target) ? m : null; }
export function goalValues(p: GoalRec): GoalValue[] {
  return (Array.isArray(p.values) ? p.values : []).filter((x) => x && x.date && isFinite(Number(x.value)))
    .slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
export function fmtMeasure(n: number, unit?: string | null): string {
  const num = Number(n), abs = Math.abs(num);
  const s = abs >= 1000 ? String(Math.round(abs)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : String(Math.round(abs * 100) / 100);
  const sign = num < 0 ? '-' : '';
  if (!unit) return sign + s;
  return CURRENCY.includes(unit) ? sign + unit + s : sign + s + ' ' + unit;
}
export function measureLine(p: GoalRec): Line | null {
  const m = goalMeasure(p);
  if (!m) return null;
  const vals = goalValues(p), last = vals[vals.length - 1], target = Number(m.target);
  if (!last) return { text: 'Target ' + fmtMeasure(target, m.unit) + ' · no value entered yet', quiet: true };
  const cur = Number(last.value);
  const up = !finite(m.start) || target >= Number(m.start);
  const gap = up ? target - cur : cur - target;
  return { text: fmtMeasure(cur, m.unit) + ' of ' + fmtMeasure(target, m.unit) + ' · ' + (gap <= 0 ? 'target reached' : fmtMeasure(gap, m.unit) + ' to go') };
}
// today's value replaces any other today's; the last 60 kept
export function valuesWith(p: GoalRec, value: number, today: string): GoalValue[] {
  return [...goalValues(p).filter((v) => v.date !== today), { date: today, value, note: null }]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(-GOAL_VALUES_MAX);
}

// ---- where it stands in time ----
export function goalBounds(p: GoalRec, today: string) {
  const per = goalPeriod(p, today);
  if (goalHorizon(p) === 'quarter') return { start: quarterStart(per), end: quarterEnd(per), name: 'Q' + per.slice(6), quarter: true };
  return { start: per + '-01-01', end: per + '-12-31', name: per, quarter: false };
}
export function goalTimeText(p: GoalRec, today: string, short: boolean): string {
  const b = goalBounds(p, today);
  if (today < b.start) return 'Starts ' + shortDate(b.start);
  if (today > b.end) return 'Ended ' + shortDate(b.end);
  const left = daysBetween(today, b.end) + 1;
  const span = left > 90 ? Math.round(left / 30.4) + ' months' : left > 13 ? Math.round(left / 7) + ' weeks' : plural(left, 'day');
  if (b.quarter) {
    const total = Math.round((daysBetween(b.start, b.end) + 1) / 7), wk = Math.min(total, Math.floor(daysBetween(b.start, today) / 7) + 1);
    return 'Week ' + wk + ' of ' + total + ' · ' + span + ' left';
  }
  return span + ' left' + (short ? '' : ' in ' + b.name);
}
export interface Series { kind: 'number' | 'weight'; unit: string; target: number | null; start: number | null; points: { date: string; value: number; note: string | null }[] }
export function goalSeries(c: GoalCtx, p: GoalRec): Series | null {
  const m = goalMeasure(p);
  if (m) {
    return { kind: 'number', unit: m.unit || '', target: Number(m.target), start: finite(m.start) ? Number(m.start) : null,
      points: goalValues(p).map((v) => ({ date: v.date, value: Number(v.value), note: v.note || null })) };
  }
  if (p.evidenceType === 'weight') {
    return { kind: 'weight', unit: 'kg', start: null, target: c.targetWeightKg, points: dailyWeights(c.sessions).map((w) => ({ date: w.date, value: w.kg, note: null })) };
  }
  return null;
}
export const fmtSeries = (v: number, s: Series) => (s.kind === 'weight' ? Math.round(v * 10) / 10 + 'kg' : fmtMeasure(v, s.unit));
// what counts as time on it: training sessions or on-track food days, from it and its 90-day goals
export function goalRecordKeys(c: GoalCtx, p: GoalRec): string[] {
  const gs = [p, ...(goalHorizon(p) === 'year' ? c.goals.filter((q) => q.parentId === p.id && goalStatus(q) === 'active') : [])];
  return gs.map((g) => String(g.evidenceType || '')).filter((k, i, a) => k && k !== 'weight' && k !== 'actions' && k !== 'steps' && a.indexOf(k) === i);
}
export function goalRecordsIn(c: GoalCtx, p: GoalRec, from: string, to: string): Sess[] | null {
  const keys = goalRecordKeys(c, p);
  if (!keys.length) return null;
  return c.sessions.filter((x) => x.date && x.date >= from && x.date <= to
    && keys.some((k) => (k === 'nutrition' ? x.type === 'nutrition' && x.dayRating === 'good' : evidenceMatches(k, x))));
}
export function goalRecordNoun(c: GoalCtx, p: GoalRec, n: number): string {
  const keys = goalRecordKeys(c, p);
  return keys.length === 1 && keys[0] === 'nutrition' ? plural(n, 'on-track day') : plural(n, 'session');
}

// ---- which Actions serve a goal ----
export function outcomeById(weeks: Record<string, WeekRec>, id: string): WeekOutcome | null {
  for (const ws of Object.keys(weeks)) { const o = (weeks[ws].outcomes || []).find((x) => x && x.id === id); if (o) return o; }
  return null;
}
export function actionGoalIds(c: GoalCtx, a: Action): string[] {
  const ids: string[] = [];
  const add = (id: unknown) => {
    const g = goalById(c, id as string);
    if (!g || ids.includes(g.id)) return;
    ids.push(g.id);
    if (goalHorizon(g) === 'quarter' && g.parentId && !ids.includes(g.parentId) && goalById(c, g.parentId)) ids.push(g.parentId);
  };
  add(a.priorityId);
  const o = a.outcomeId ? outcomeById(c.weeks, String(a.outcomeId)) : null;
  if (o) add(o.goalId);
  return ids;
}
export const actionServesGoal = (c: GoalCtx, a: Action, p: GoalRec) => actionGoalIds(c, a).includes(p.id);
const CATEGORY_AREA: Record<string, string> = { work: 'business', success: 'business', communicate: 'business', family: 'personal', personal: 'personal', training: 'personal' };
export function actionArea(c: GoalCtx, a: Action): string | null {
  for (const id of actionGoalIds(c, a)) { const ar = goalArea(c, goalById(c, id)); if (ar) return ar; }
  return CATEGORY_AREA[String(a.category || '')] || null;
}

export function goalMovementText(c: GoalCtx, p: GoalRec): string | null {
  const b = goalBounds(p, c.today), to = c.today < b.end ? c.today : b.end;
  if (c.today < b.start) return null;
  const s = goalSeries(c, p);
  if (s) {
    let before: Series['points'][number] | null = null;
    const inP: Series['points'] = [];
    s.points.forEach((x) => { if (x.date < b.start) before = x; else if (x.date <= to) inP.push(x); });
    if (!inP.length) return null;
    let from: number | null = before ? (before as Series['points'][number]).value : s.start;
    if (from == null) { if (inP.length < 2) return null; from = inP[0].value; }
    const fromText = s.kind === 'weight' ? String(Math.round(from * 10) / 10) : CURRENCY.includes(s.unit) ? fmtSeries(from, s) : fmtMeasure(from, '');
    return b.name + ': ' + fromText + ' → ' + fmtSeries(inP[inP.length - 1].value, s);
  }
  const recs = goalRecordsIn(c, p, b.start, to);
  if (recs) return b.name + ': ' + goalRecordNoun(c, p, recs.length);
  const n = c.actions.filter((a) => a.status === 'completed' && a.date >= b.start && a.date <= to && a.category !== 'roadblock' && actionServesGoal(c, a, p)).length;
  return n ? b.name + ': ' + plural(n, 'Action') + ' done for it' : null;
}
export function goalLastMoved(c: GoalCtx, p: GoalRec): string | null {
  let best = '';
  c.actions.forEach((a) => { if (a.status === 'completed' && a.date && a.date <= c.today && a.date > best && a.category !== 'roadblock' && actionServesGoal(c, a, p)) best = a.date; });
  goalValues(p).forEach((v) => { if (v.date <= c.today && v.date > best) best = v.date; });
  (goalRecordsIn(c, p, '0000-00-00', c.today) || []).forEach((x) => { if (x.date > best) best = x.date; });
  return best || null;
}
export function goalLastMovedLine(c: GoalCtx, p: GoalRec): Line {
  const d = goalLastMoved(c, p);
  if (!d) return { text: 'Nothing done for it yet', quiet: true };
  const n = daysBetween(d, c.today);
  if (n <= 0) return { text: 'Time on it today' };
  if (n === 1) return { text: 'Time on it yesterday' };
  if (n <= 7) return { text: 'Last time on it ' + n + ' days ago' };
  return { text: 'No time on it for ' + n + ' days' };
}
export const resultLabel = (r: string | null | undefined) => (OUTCOME_RESULTS.find((x) => x.value === (r || '')) || { label: 'Open' }).label;
export function goalWeekOutcomeLine(c: GoalCtx, p: GoalRec): Line | null {
  const ids = [p.id, ...(goalHorizon(p) === 'year' ? c.goals.filter((q) => q.parentId === p.id).map((q) => q.id) : [])];
  const outs = weekOutcomes(c.weeks[weekStart(c.today, c.so)]).filter((o) => o.goalId && ids.includes(o.goalId));
  if (!outs.length) return null;
  return { text: 'This week: ' + outs[0].text + ' · ' + resultLabel(outs[0].result) + (outs.length > 1 ? ' (+' + (outs.length - 1) + ' more)' : '') };
}

// what its records say (prioritySignals); [] when there's nothing to say
export function prioritySignals(c: GoalCtx, p: GoalRec): Line[] {
  const key = String(p.evidenceType || '');
  const lines: Line[] = [];
  const doneThisMonth = () => c.actions.filter((a) => actionServesGoal(c, a, p) && a.status === 'completed' && a.date && sameMonth(a.date, c.today)).length;
  if (key === 'weight') {
    const latest = latestWeight(dailyWeights(c.sessions)), target = c.targetWeightKg;
    if (latest == null) lines.push({ text: 'No weight logged yet', quiet: true });
    else if (target == null) lines.push({ text: 'Latest ' + latest + 'kg · no target weight set' });
    else lines.push({ text: latest + 'kg → ' + target + 'kg · ' + weightGap(latest, target) });
  } else if (key === 'steps') {
    const map = dailySteps(c.sessions), avg = stepsAverage(map, c.today), t = map[c.today];
    lines.push(avg == null ? { text: 'No steps logged in the last 7 days', quiet: true } : { text: '7-day average ' + fmtSteps(avg) + (t ? ' · today ' + fmtSteps(Number(t.steps)) : '') });
  } else if (key === 'nutrition') {
    const month = c.sessions.filter((s) => s.type === 'nutrition' && sameMonth(s.date, c.today));
    const good = month.filter((s) => s.dayRating === 'good').length;
    lines.push(month.length ? { text: plural(good, 'on-track day') + ' this month · ' + month.length + ' logged' } : { text: 'No nutrition days logged this month', quiet: true });
  } else if (key === 'actions') {
    const linked = c.actions.filter((a) => actionServesGoal(c, a, p));
    const open = linked.filter((a) => a.status === 'planned').length;
    lines.push(linked.length ? { text: plural(doneThisMonth(), 'linked action') + ' completed this month' + (open ? ' · ' + open + ' open' : '') } : { text: 'No actions linked yet', quiet: true });
  } else if (key) {
    const m = c.sessions.filter((s) => evidenceMatches(key, s));
    const wk = m.filter((s) => inRolling(s.date, 7, c.today)).length, mo = m.filter((s) => sameMonth(s.date, c.today)).length;
    lines.push(wk || mo ? { text: plural(wk, 'session') + ' in the last 7 days · ' + mo + ' this month' } : { text: 'No sessions logged this month', quiet: true });
  }
  if (key !== 'actions') { const n = doneThisMonth(); if (n) lines.push({ text: plural(n, 'linked action') + ' completed this month' }); }
  return lines;
}
export function goalMainLine(c: GoalCtx, p: GoalRec): Line | null {
  const ml = measureLine(p);
  if (ml) return ml;
  return prioritySignals(c, p).filter((l) => p.evidenceType === 'actions' || !/linked action/.test(l.text))[0] || null;
}
export function goalSignals(c: GoalCtx, p: GoalRec): Line[] {
  const out: Line[] = [];
  const main = goalMainLine(c, p);
  if (main) out.push(main);
  const per = [goalMovementText(c, p), goalTimeText(p, c.today, true)].filter(Boolean).join(' · ');
  if (per) out.push({ text: per, quiet: true });
  out.push(goalWeekOutcomeLine(c, p) || goalLastMovedLine(c, p));
  return out;
}

// ---- the goal line: does the week's work move a goal? ----
export function weekTargetGoals(c: GoalCtx, ws: string): GoalRec[] {
  const q = quarterOf(ws), y = ws.slice(0, 4), act = activeGoals(c.goals);
  const quarters = act.filter((p) => goalHorizon(p) === 'quarter' && goalPeriod(p, c.today) === q);
  const years = act.filter((p) => goalHorizon(p) === 'year' && goalPeriod(p, c.today) === y && !quarters.some((x) => x.parentId === p.id));
  return [...quarters, ...years].sort(byGoalOrder(c.today));
}
export function goalLineText(c: GoalCtx, ws: string, area: string | null): { main: string; idle: string } | null {
  const end = addDays(ws, 6);
  const acts = c.actions.filter((a) => a.date >= ws && a.date <= end && a.category !== 'roadblock' && (!area || actionArea(c, a) === area));
  const moving = acts.filter((a) => actionGoalIds(c, a).length > 0).length;
  const goals = weekTargetGoals(c, ws).filter((p) => !area || goalArea(c, p) === area);
  const idle = goals.filter((p) => !acts.some((a) => actionServesGoal(c, a, p)));
  const past = end < c.today;
  if (!goals.length && !moving) return null;
  const main = acts.length ? moving + ' of ' + plural(acts.length, 'Action') + (past ? ' moved' : ' this week move') + ' a goal' : past ? 'No Actions that week' : 'No Actions yet this week';
  const both = !area && ['business', 'personal'].every((k) => idle.some((p) => goalArea(c, p) === k));
  const names = idle.slice(0, 3).map((p) => {
    let t = String(p.title || '').trim(); if (t.length > 32) t = t.slice(0, 31).trim() + '…';
    const a = goalArea(c, p);
    return (both && a ? (a === 'business' ? 'Business: ' : 'Personal: ') : '') + t;
  });
  const idleText = idle.length
    ? (past ? 'No time: ' : 'No time yet: ') + names.join(', ') + (idle.length > 3 ? ' and ' + (idle.length - 3) + ' more' : '')
    : goals.length ? (past ? 'Every goal got time' : 'Every goal has time this week') : '';
  return { main, idle: idleText };
}

// ---- effort by week ----
export interface EffortWeek { ws: string; done: number; recs: number; open: number }
export function goalEffortWeeks(c: GoalCtx, p: GoalRec, n: number): EffortWeek[] {
  const ws0 = weekStart(c.today, c.so), counts = goalRecordKeys(c, p).length > 0, out: EffortWeek[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const ws = addDays(ws0, -7 * i), end = addDays(ws, 6);
    const acts = c.actions.filter((a) => a.date >= ws && a.date <= end && a.category !== 'roadblock' && actionServesGoal(c, a, p));
    out.push({ ws, done: acts.filter((a) => a.status === 'completed').length, recs: counts ? (goalRecordsIn(c, p, ws, end) || []).length : 0,
      open: i === 0 ? acts.filter((a) => a.status === 'planned').length : 0 });
  }
  return out;
}
export function effortCaption(c: GoalCtx, p: GoalRec, wks: EffortWeek[]): string {
  const counts = goalRecordKeys(c, p).length > 0;
  const recs = wks.reduce((a, w) => a + w.recs, 0), done = wks.reduce((a, w) => a + w.done, 0);
  const none = wks.filter((w) => !w.recs && !w.done).length;
  const what = [recs ? goalRecordNoun(c, p, recs) : '', done ? plural(done, 'Action') : ''].filter(Boolean).join(' and ');
  if (!what) return counts ? 'Nothing logged for it in the last 8 weeks' : 'No Actions done for it in the last 8 weeks';
  return what + (counts ? '' : ' done for it') + ' in 8 weeks' + (none ? ' · none in ' + none + ' of them' : ' · every week');
}

// ---- the goals list (renderPriorities) ----
export interface GoalRow { g: GoalRec; child: boolean }
export function areaRows(c: { goals: GoalRec[]; today: string }, area: string): GoalRow[] {
  const act = activeGoals(c.goals), ord = byGoalOrder(c.today), rows: GoalRow[] = [];
  const years = act.filter((p) => goalHorizon(p) === 'year' && goalArea(c, p) === area).sort(ord);
  years.forEach((y) => { rows.push({ g: y, child: false }); goalChildren(c, y).forEach((q) => rows.push({ g: q, child: true })); });
  act.filter((p) => goalHorizon(p) === 'quarter' && goalArea(c, p) === area && !rows.some((r) => r.g.id === p.id)).sort(ord).forEach((q) => rows.push({ g: q, child: false }));
  return rows;
}
export const closedGoals = (goals: GoalRec[]) => goals.filter((p) => goalStatus(p) !== 'active');
export function goalKicker(c: { goals: GoalRec[]; today: string }, p: GoalRec): string {
  const st = goalStatus(p), bits: string[] = [];
  if (st !== 'active') bits.push(st === 'achieved' ? 'Achieved' : 'Dropped');
  const per = goalPeriod(p, c.today);
  if (goalHorizon(p) === 'quarter') bits.push(quarterLabel(per, c.today));
  else if (per !== c.today.slice(0, 4)) bits.push(per);
  if (st !== 'active') { const a = goalArea(c, p); if (a) bits.push(GOAL_AREA_LABEL[a]); }
  return bits.join(' · ');
}

// ---- the edit sheet's save (openPrioritySheet), built on the stored record ----
export interface GoalForm {
  title: string; why: string; area: string; horizon: 'year' | 'quarter'; quarter: string; parentId: string | null; measureKind: 'none' | 'number' | 'records';
  unit: string; start: string; target: string; newValue: string; evidence: string;
}
const num = (s: string) => { const t = String(s).replace(/,/g, '').trim(); return t !== '' && isFinite(Number(t)) ? Number(t) : null; };
export function goalFromForm(existing: GoalRec | null, f: GoalForm, today: string, nowIso: string): Omit<GoalRec, 'id'> {
  const quarter = f.horizon === 'quarter';
  const target = num(f.target);
  let values = existing ? goalValues(existing) : [];
  const nv = num(f.newValue);
  if (f.measureKind === 'number' && target != null && nv != null) values = valuesWith({ id: '', values }, nv, today);
  const { id: _drop, ...base } = (existing || {}) as GoalRec;
  return {
    ...base,
    title: f.title.trim().slice(0, 200), why: f.why.trim() || null, note: null, area: f.area, horizon: f.horizon,
    period: quarter ? f.quarter : (existing && goalHorizon(existing) === 'year' && existing.period) || today.slice(0, 4),
    parentId: quarter ? f.parentId || null : null, status: goalStatus(existing),
    evidenceType: f.measureKind === 'records' ? f.evidence || null : null,
    measure: f.measureKind === 'number' && target != null ? { kind: 'number', unit: f.unit.trim().slice(0, 16) || null, start: num(f.start), target } : null,
    values, createdAt: existing && existing.createdAt ? existing.createdAt : nowIso,
  };
}
export function goalStatusPatch(status: 'active' | 'achieved' | 'dropped', nowIso: string): Partial<GoalRec> {
  return { status, closedAt: status === 'active' ? null : nowIso };
}

// ---- the reviews: done, and due (the reviews themselves are Ledger's) ----
export const REVIEWS: Record<string, { title: string; dow: number; hour: number }> = {
  business: { title: 'Friday review', dow: 5, hour: 15 }, personal: { title: 'Sunday review', dow: 0, hour: 17 },
};
const dowOf = (ds: string) => new Date(ds + 'T00:00:00').getDay();
function weekDayOf(ws: string, dow: number): string { for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (dowOf(d) === dow) return d; } return addDays(ws, 6); }
export function reviewWeekFor(area: string, ds: string, so: StartsOn): string {
  let ws = weekStart(ds, so);
  if (area === 'personal' && ws === ds && dowOf(ds) === 0) ws = weekStart(addDays(ds, -1), so);
  return ws;
}
export const weekReview = (weeks: Record<string, WeekRec>, ws: string, area: string) => {
  const w = weeks[ws]; const r = w && w.reviews && w.reviews[area];
  return r && r.at ? r : null;
};
export function personalReviewWeek(weeks: Record<string, WeekRec>, today: string, so: StartsOn): string {
  if (dowOf(today) === 1) { const last = reviewWeekFor('personal', addDays(today, -1), so); if (!weekReview(weeks, last, 'personal')) return last; }
  return reviewWeekFor('personal', today, so);
}
export function reviewsDue(weeks: Record<string, WeekRec>, today: string, hour: number, so: StartsOn): { area: string; ws: string }[] {
  const out: { area: string; ws: string }[] = [];
  const wsB = weekStart(today, so), fri = weekDayOf(wsB, 5);
  if ((today > fri || (today === fri && hour >= 15)) && !weekReview(weeks, wsB, 'business')) out.push({ area: 'business', ws: wsB });
  const dow = dowOf(today);
  let wsP: string | null = null;
  if (dow === 0 && hour >= 17) wsP = reviewWeekFor('personal', today, so);
  if (dow === 1) wsP = reviewWeekFor('personal', addDays(today, -1), so);
  if (wsP && !weekReview(weeks, wsP, 'personal')) out.push({ area: 'personal', ws: wsP });
  return out;
}
export function quarterDue(goals: GoalRec[], quarters: { id: string; at?: string }[], today: string): string | null {
  const q = quarterOf(today), reviewed = (id: string) => quarters.some((x) => x.id === id && !!x.at);
  if (addDays(quarterEnd(q), -6) <= today && !reviewed(q) && activeGoals(goals).length) return q;
  const pq = prevQuarterOf(q);
  const open = activeGoals(goals).filter((p) => goalHorizon(p) === 'quarter' && goalPeriod(p, today) === pq);
  if (today <= addDays(quarterStart(q), 13) && !reviewed(pq) && open.length) return pq;
  return null;
}

// ---- the goal page: its chart's points, history and quarter results ----
export function goalChartPoints(c: GoalCtx, p: GoalRec, s: Series): Series['points'] {
  if (s.kind !== 'weight') return s.points;
  const b = goalBounds(p, c.today);
  let before: Series['points'][number] | null = null;
  const inP: Series['points'] = [];
  s.points.forEach((x) => { if (x.date < b.start) before = x; else if (x.date <= b.end) inP.push(x); });
  return [...(before ? [before] : []), ...inP].slice(-120);
}
const REVIEW_KEYS = ['summary', 'wins', 'misses', 'patterns', 'next'] as const;
export interface HistWeek { ws: string; outs: WeekOutcome[]; revs: { area: string; r: NonNullable<ReturnType<typeof weekReview>> }[] }
// a week shows if it has outcomes for the goal (or its 90-day goals), or a review that names it
export function goalHistory(c: GoalCtx, p: GoalRec): HistWeek[] {
  const ids = [p.id, ...(goalHorizon(p) === 'year' ? c.goals.filter((q) => q.parentId === p.id).map((q) => q.id) : [])];
  const area = goalArea(c, p), title = String(p.title || '').trim().toLowerCase();
  return Object.keys(c.weeks).sort().reverse().map((ws) => {
    const outs = weekOutcomes(c.weeks[ws]).filter((o) => !!o.goalId && ids.includes(o.goalId));
    const revs: HistWeek['revs'] = [];
    ['business', 'personal'].forEach((a) => {
      const r = weekReview(c.weeks, ws, a);
      if (!r) return;
      const text = REVIEW_KEYS.map((k) => String(r[k] || '')).join(' ').toLowerCase();
      if ((outs.length && a === area) || (title.length >= 4 && text.includes(title))) revs.push({ area: a, r });
    });
    return { ws, outs, revs };
  }).filter((h) => h.outs.length || h.revs.length);
}
export const QR_RESULT_LABEL: Record<string, string> = { achieved: 'Achieved', carried: 'Carried over', dropped: 'Dropped' };
export function goalQuarterResults(quarters: { id: string; at?: string; goals?: { id: string; result?: string }[] }[], p: GoalRec): { q: string; result: string }[] {
  return quarters.slice().sort((a, b) => (a.id < b.id ? 1 : -1)).map((q) => {
    const hit = (q.goals || []).find((x) => x && x.id === p.id);
    return hit && q.at ? { q: q.id, result: String(hit.result || '') } : null;
  }).filter((x): x is { q: string; result: string } => !!x);
}
export function reviewExcerpt(r: { summary?: string; wins?: string; misses?: string; next?: string }): string {
  const t = String(r.summary || r.wins || r.misses || r.next || '').trim().replace(/\s+/g, ' ');
  return t.length > 180 ? t.slice(0, 179).trim() + '…' : t;
}
export function goalPageKicker(c: { goals: GoalRec[]; today: string }, p: GoalRec): string {
  const area = goalArea(c, p), per = goalPeriod(p, c.today);
  return [area ? GOAL_AREA_LABEL[area] : null,
    goalHorizon(p) === 'quarter' ? '90 days · ' + quarterLabel(per, c.today) : 'This year' + (per !== c.today.slice(0, 4) ? ' · ' + per : '')].filter(Boolean).join(' · ');
}
