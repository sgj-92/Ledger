// Catch-up's rules (index.html "catch-up flow"): a close-out layer over a past day, not a second
// copy of it. Everything here is derived from what Ledger already holds for that date; the sheet
// only adds the judgements no record can infer (overall status, the journal). The day record is
// ledger_day_status/<date>, merged into, never rebuilt (saveDayStatus).
import { addDays } from './dates';
import { actionExecState } from './actions';
import { Sess, TRAINING_TYPES, hasNutritionEvidence, nutritionFor } from './me';
import type { Action, Plan } from './types';

export type DayRec = Record<string, unknown>;

// ---- day labels ----
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// day-first, as everywhere else in Ledger: "Tue 15 Dec"
export function shortDayLabel(ds: string): string {
  const d = new Date(ds + 'T00:00:00');
  return WD[d.getDay()] + ' ' + d.getDate() + ' ' + MO[d.getMonth()];
}
// "21:40" from a stamp (mpTimeLabel)
export function timeLabel(iso: unknown): string {
  const d = new Date(String(iso || ''));
  if (isNaN(d.getTime())) return '';
  return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
}
// where a review moves what is still open: the day after it, never into the past
export function reviewMoveTarget(ds: string, today: string): string {
  const next = addDays(ds, 1);
  return next > today ? next : today;
}
export function reviewDayWord(ds: string, today: string): string {
  return ds === today ? 'today' : ds === addDays(today, 1) ? 'tomorrow' : shortDayLabel(ds);
}
export const capFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export function plural(n: number, one: string): string { return n + ' ' + one + (n === 1 ? '' : 's'); }

// ---- Actions ----
export const isWaiting = (c: Action) => { const s = actionExecState(c); return s === 'waiting' || s === 'blocked'; };
export const cuActionOpen = (c: Action) => c.status === 'planned' || (c.status !== 'completed' && isWaiting(c));
// every Action of the day: open ones first, then those marked not finished, then the done ones
export function cuListActs(actions: Action[]): Action[] {
  const open = actions.filter(cuActionOpen);
  const rest = actions.filter((c) => !cuActionOpen(c) && c.status !== 'completed');
  const done = actions.filter((c) => c.status === 'completed');
  return [...open, ...rest, ...done];
}
export const COMMITMENT_STATUS_LABEL: Record<string, string> = { planned: 'Planned', completed: 'Completed', partial: 'Partially completed', disrupted: 'Disrupted', not_done: 'Not done' };

// ---- the day record ----
// A day is reviewed (closed) however it was reached; returns when, 'yes' when only a status says
// so, or null. A "finish later" draft is not a review (dayReviewedAt).
export function dayReviewedAt(rec: DayRec | null | undefined): string | null {
  const wd = rec && (rec.windDown as { completedAt?: string } | undefined);
  if (!rec || rec.draft) return (wd && wd.completedAt) || null;
  return (rec.caughtUpAt as string) || (wd && wd.completedAt) || (rec.status ? String(rec.closedAt || rec.updatedAt || 'yes') : null);
}
export function dayResolved(rec: DayRec | null | undefined): boolean {
  if (!rec) return false;
  const wd = rec.windDown as { completedAt?: string } | undefined;
  return !!(wd && wd.completedAt) || !!rec.caughtUpAt || (!!rec.status && !rec.draft);
}
// the days Catch-up waits on: the last seven, with a plan or an Action, not yet closed; oldest first
export function computeCatchUpDates(today: string, plans: Record<string, Plan | null | undefined>, actions: Action[], recs: Record<string, DayRec>): string[] {
  const out: string[] = [];
  for (let i = 1; i <= 7; i++) {
    const ds = addDays(today, -i);
    const has = !!plans[ds] || actions.some((c) => c.date === ds);
    if (has && !dayResolved(recs[ds])) out.push(ds);
  }
  return out.sort();
}

// ---- gluten exposure and symptoms ----
export function exposureForDate(sessions: Sess[], ds: string): Sess | null {
  return sessions.find((s) => s.type === 'nutrition' && s.date === ds && s.glutenExposure) || null;
}
export function exposureLabel(s: Sess | null): string {
  if (!s) return '';
  const bits: string[] = [];
  if (s.glutenSource) bits.push(String(s.glutenSource));
  if (s.glutenTime) bits.push(String(s.glutenTime));
  return bits.join(' · ') || 'Suspected exposure';
}
export const symptomsForDate = (sessions: Sess[], ds: string) => sessions.filter((s) => s.type === 'symptom' && s.date === ds);
// recent exposures a symptom episode could plausibly relate to, most recent first: the three days before
export function candidateExposures(sessions: Sess[], onset: string): Sess[] {
  if (!onset) return [];
  const from = addDays(onset, -3);
  return sessions.filter((s) => s.type === 'nutrition' && s.glutenExposure && s.date <= onset && s.date >= from)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

// ---- the snapshot ----
export interface Snapshot {
  date: string; rec: DayRec; actions: Action[]; actionsTotal: number; actionsCompleted: number; actionsOpen: number; actionsWaiting: number;
  trainingSessions: Sess[]; trainingLogged: boolean; trainingState: string | null; plannedOpen: string[]; plannedDetails: Record<string, Record<string, unknown>>;
  nutrition: Sess | null; nutritionState: string; exposure: Sess | null; symptomsNextDay: Sess[]; status: string | null; notes: string; windDownAt: string | null;
}
export function catchUpSnapshot(ds: string, rec: DayRec | null | undefined, plan: Plan | null, allActions: Action[], sessions: Sess[]): Snapshot {
  const r = rec || {};
  const dayActions = allActions.filter((c) => c.date === ds && c.category !== 'roadblock');
  const trainingSessions = sessions.filter((s) => s.date === ds && TRAINING_TYPES.includes(s.type));
  const nutrition = nutritionFor(sessions, ds);
  let nutritionState = (r.nutritionState as string) || '';
  if (nutrition && nutrition.closed) nutritionState = 'closed';
  else if (nutrition && hasNutritionEvidence(nutrition)) nutritionState = 'in_progress';
  else if (!nutritionState) nutritionState = 'unknown';
  let trainingState = (r.trainingState as string) || null;
  if (trainingSessions.length) trainingState = 'logged';
  else if (!trainingState) trainingState = plan && plan.restDay ? 'none' : null;
  const details = ((plan && plan.trainingDetails) || {}) as Record<string, Record<string, unknown>>;
  const types = (plan && !plan.restDay && Array.isArray(plan.trainingTypes) ? plan.trainingTypes : []) as string[];
  const at = dayReviewedAt(r);
  return {
    date: ds, rec: r, actions: dayActions, actionsTotal: dayActions.length,
    actionsCompleted: dayActions.filter((c) => c.status === 'completed').length,
    actionsOpen: dayActions.filter(cuActionOpen).length,
    actionsWaiting: dayActions.filter((c) => cuActionOpen(c) && isWaiting(c)).length,
    trainingSessions, trainingLogged: trainingSessions.length > 0, trainingState,
    // planned that day, not rested, and neither logged nor ticked on the plan
    plannedOpen: types.filter((t) => !trainingSessions.some((x) => x.type === t) && !(details[t] && details[t].completed)),
    plannedDetails: details,
    nutrition, nutritionState, exposure: exposureForDate(sessions, ds), symptomsNextDay: symptomsForDate(sessions, addDays(ds, 1)),
    status: (r.status as string) || null, notes: String(r.notes || ''),
    windDownAt: at === 'yes' ? null : at,
  };
}
// the Actions line: "All 4 reviewed · 3 completed", "2 of 4 completed · 1 waiting · 1 still open"
export function actionsLine(s: Snapshot): { resolved: boolean; text: string } {
  if (s.actionsTotal && !s.actionsOpen) return { resolved: true, text: 'All ' + s.actionsTotal + ' reviewed · ' + s.actionsCompleted + ' completed' };
  if (!s.actionsTotal) return { resolved: false, text: 'No actions recorded for this day' };
  const still = s.actionsOpen - s.actionsWaiting;
  return { resolved: false, text: s.actionsCompleted + ' of ' + s.actionsTotal + ' completed' + (s.actionsWaiting ? ' · ' + s.actionsWaiting + ' waiting' : '') + (still ? ' · ' + still + ' still open' : '') };
}
// a planned session's seed for a log: the plan's details, without the plan's own marks
export function plannedSeed(details: Record<string, Record<string, unknown>>, t: string, ds: string): Record<string, unknown> {
  const det: Record<string, unknown> = { ...(details[t] || {}) };
  ['completed', 'completedAt', 'sessionId', 'id'].forEach((k) => { delete det[k]; });
  return { ...det, type: t, date: ds, notes: det.notes || '', activityTime: det.activityTime || '' };
}

// ---- what the review writes ----
export interface Answers { status: string | null; notes: string; trainingState: string | null; nutritionState: string | null }
export function currentPatch(a: Answers, s: Snapshot): DayRec {
  return {
    status: a.status, notes: a.notes, trainingState: a.trainingState, nutritionState: a.nutritionState,
    actionsCompleted: s.actionsCompleted, actionsTotal: s.actionsTotal,
    trainingSessionIds: s.trainingSessions.map((t) => t.id), nutritionSessionId: s.nutrition ? s.nutrition.id : null,
  };
}
export function closePatch(a: Answers, s: Snapshot, nowIso: string): DayRec {
  return { ...currentPatch(a, s), status: a.status || 'unknown', draft: false, caughtUpAt: nowIso, closedAt: (s.rec.closedAt as string) || nowIso };
}
export const laterPatch = (a: Answers, s: Snapshot): DayRec => ({ ...currentPatch(a, s), draft: true });
// skipped: its overall day is Unknown unless one was already chosen; everything answered stays
export function skipPatch(rec: DayRec | null | undefined, answered: DayRec, nowIso: string): DayRec {
  const status = (answered.status as string) || (rec && (rec.status as string)) || 'unknown';
  return { ...answered, status, draft: false, caughtUpAt: nowIso, skippedAt: nowIso, closedAt: (rec && (rec.closedAt as string)) || nowIso };
}
// saveDayStatus: built on the stored record
export function mergeDayRecord(existing: DayRec | null | undefined, patch: DayRec, nowIso: string): DayRec {
  const out: DayRec = { ...(existing || {}), ...patch, updatedAt: nowIso };
  delete out.date;
  return out;
}
// live evidence always wins over a stored judgement
export function liveTraining(s: Snapshot, chosen: string | null): string | null { return s.trainingLogged ? 'logged' : chosen; }
export function liveNutrition(s: Snapshot, chosen: string | null): string | null {
  if (s.nutrition && s.nutrition.closed) return 'closed';
  if (s.nutrition && hasNutritionEvidence(s.nutrition) && chosen !== 'closed') return 'in_progress';
  return chosen;
}

// ---- the journal ----
export const CU_JOURNAL_PROMPTS = [
  { label: 'Went well', starter: 'Went well:' },
  { label: 'Got in the way', starter: 'Got in the way:' },
  { label: 'Grateful for', starter: 'Grateful for:' },
  { label: 'For tomorrow', starter: 'Tomorrow:' },
];
// a prompt starts its own line at the end
export function addPrompt(notes: string, starter: string): string {
  const v = notes.replace(/\s+$/, '');
  return (v ? v + '\n' : '') + starter + ' ';
}

// ---- the facts beside life context (dayMisses) ----
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export interface Miss { area: string; text: string; one: boolean }
export function dayMisses(ds: string, plan: Plan | null, sessions: Sess[], actions: Action[]): Miss[] {
  const out: Miss[] = [];
  const p = plan || ({} as Plan);
  const planned = ((Array.isArray(p.trainingTypes) ? p.trainingTypes : []) as string[]).filter((t) => TRAINING_TYPES.includes(t));
  const logged = sessions.filter((s) => s.date === ds && TRAINING_TYPES.includes(s.type)).map((s) => s.type);
  if (!p.restDay && planned.length && planned.some((t) => !logged.includes(t))) out.push({ area: 'training', text: 'Training', one: true });
  const open = actions.filter((c) => c.date === ds && c.category !== 'roadblock' && c.status === 'planned').length;
  if (open) out.push({ area: 'actions', text: open === 1 ? 'one Action' : (NUM[open] || String(open)) + ' Actions', one: open === 1 });
  return out;
}
export function dayMissesSentence(ms: Miss[]): string {
  if (!ms.length) return '';
  const t = ms.map((m) => m.text);
  const s = t.length === 1 ? t[0] : t.slice(0, -1).join(', ') + ' and ' + t[t.length - 1];
  return capFirst(s) + (ms.length === 1 && ms[0].one ? ' wasn’t' : ' weren’t') + ' completed.';
}
