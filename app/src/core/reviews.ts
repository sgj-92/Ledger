// The weekly reviews (Friday business, Sunday personal) and the quarter review: a port of
// index.html's openWeekReviewSheet (REVIEW_FIELDS, reviewEvidence, saveWeekPatch, finish,
// reviewWithClaude) and openQuarterReviewSheet (underReview, the summary lines, closeQuarter).
// A change to those rules in index.html should be made here too. Counts only, never a score.
import type { Action, Plan } from './types';
import { addDays } from './dates';
import { actionOriginalDate } from './actions';
import { GOAL_AREAS, OUTCOME_RESULTS, WeekOutcome, weekOutcomes } from './plan';
import { Conv, MatterRec, convFollowUpDue, convIsActive, convIsWaiting } from './commsCentre';
import { Sess, TRAINING_TYPES, hasNutritionEvidence, nextQuarterOf, plural, quarterEnd, quarterLabel, quarterStart, weekStart } from './me';
import {
  GOAL_AREA_LABEL, GOAL_VALUES_MAX, GoalCtx, GoalRec, GoalValue, Line, WeekRec, actionArea, actionGoalIds, actionServesGoal, activeGoals, byGoalOrder,
  fmtMeasure, goalArea, goalHorizon, goalLineText, goalMeasure, goalPeriod, goalValues, measureLine, weekReview,
} from './goals';

// ---- the week ----
export const REVIEW_META: Record<string, { title: string; label: string; span: string }> = {
  business: { title: 'Friday review', label: 'Business', span: 'Monday to Friday' },
  personal: { title: 'Sunday review', label: 'Personal', span: 'The whole week' },
};
export const REVIEW_FIELDS = [
  { k: 'summary', label: 'The week in a few lines', ph: 'What happened, plainly', rows: 3 },
  { k: 'wins', label: 'Wins', ph: 'What went well', rows: 2 },
  { k: 'misses', label: 'What didn’t move, and why', ph: 'Honest, not harsh', rows: 2 },
  { k: 'patterns', label: 'Patterns', ph: 'Anything that keeps happening', rows: 2 },
  { k: 'next', label: 'Next week', ph: 'What you’ll do differently, or keep', rows: 2 },
];
export const REVIEW_MAX = 2000;
export type ReviewFields = Record<string, string>;
export type ReviewRec = Record<string, unknown> & { at?: string; draftedAt?: string };
// the whole stored week, everything kept (a review is saved on a deep copy of it)
export interface WeekDoc extends Record<string, unknown> {
  outcomes?: WeekOutcome[]; reviews?: Record<string, ReviewRec>; reviewDrafts?: Record<string, ReviewRec>; createdAt?: string; updatedAt?: string;
}

const dowOf = (ds: string) => new Date(ds + 'T00:00:00').getDay();
// the business review covers to that week's Friday, the personal one the whole week
export function reviewEnd(ws: string, area: string): string {
  if (area !== 'business') return addDays(ws, 6);
  for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (dowOf(d) === 5) return d; }
  return addDays(ws, 6);
}
export function weekDraft(week: WeekDoc | null | undefined, area: string): ReviewRec | null {
  const d = week && week.reviewDrafts && week.reviewDrafts[area];
  return d && typeof d === 'object' ? d : null;
}
// saved, else the draft, else empty
export function seedFields(saved: ReviewRec | null, draft: ReviewRec | null): ReviewFields {
  const out: ReviewFields = {};
  REVIEW_FIELDS.forEach((f) => { out[f.k] = String((saved && saved[f.k]) || (draft && draft[f.k]) || ''); });
  return out;
}
// a draft that arrives while the sheet is open fills the fields still empty
export function fillFromDraft(fields: ReviewFields, draft: ReviewRec): ReviewFields {
  const out = { ...fields };
  REVIEW_FIELDS.forEach((f) => { if (!String(out[f.k] || '').trim() && draft[f.k]) out[f.k] = String(draft[f.k]); });
  return out;
}
export function reviewText(fields: ReviewFields): ReviewFields {
  const out: ReviewFields = {};
  REVIEW_FIELDS.forEach((f) => { out[f.k] = String(fields[f.k] || '').trim().slice(0, REVIEW_MAX); });
  return out;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// "12 – 18 December 2026", "28 September – 4 October 2026" (index.html dateRangeLabel(…, true))
export function longRangeLabel(a: string, b: string): string {
  const x = new Date(a + 'T00:00:00'), y = new Date(b + 'T00:00:00');
  const same = x.getFullYear() === y.getFullYear();
  const tail = ' ' + y.getFullYear();
  if (same && x.getMonth() === y.getMonth()) return x.getDate() + ' – ' + y.getDate() + ' ' + MONTH[y.getMonth()] + tail;
  return x.getDate() + ' ' + MONTH[x.getMonth()] + (same ? '' : ' ' + x.getFullYear()) + ' – ' + y.getDate() + ' ' + MONTH[y.getMonth()] + tail;
}
// "Tue 15 Dec", from a timestamp, in local time
export function stampDay(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()];
}
export const reviewSub = (area: string, ws: string) => REVIEW_META[area].label + ' · ' + longRangeLabel(ws, reviewEnd(ws, area));
export const approvedText = (at: string) => 'Approved ' + stampDay(at) + '. You can still edit it.';

// ---- what the week shows ----
export interface CommsCounts { needs: number; waiting: number; due: number }
export interface Evidence {
  end: string; acts: Action[]; done: Action[]; open: Action[]; carried: Action[];
  comms?: CommsCounts; trainingDays?: number; weight?: { first: number; last: number; n: number } | null; foodDays?: number; prime?: { done: number; days: number };
}
export function commsCounts(convs: Conv[], matters: MatterRec[], today: string, only: (v: Conv) => boolean): CommsCounts {
  const active = convs.filter((v) => convIsActive(v, matters) && only(v));
  return {
    needs: active.filter((v) => v.attentionState === 'needs_me').length,
    waiting: active.filter(convIsWaiting).length,
    due: active.filter((v) => convFollowUpDue(v, matters, today)).length,
  };
}
export function reviewEvidence(c: GoalCtx, ws: string, area: string, x: { plans: Record<string, Plan>; convs: Conv[]; matters: MatterRec[] }): Evidence {
  const end = reviewEnd(ws, area), t = c.today;
  const acts = c.actions.filter((a) => a.date >= ws && a.date <= end && a.category !== 'roadblock' && actionArea(c, a) === area);
  const ev: Evidence = {
    end, acts,
    done: acts.filter((a) => a.status === 'completed'),
    open: acts.filter((a) => a.status !== 'completed' && a.date <= t),
    carried: acts.filter((a) => (actionOriginalDate(a) || '') < ws),
  };
  if (area === 'business') {
    ev.comms = commsCounts(x.convs, x.matters, t, (v) => v.category !== 'personal');
    return ev;
  }
  const inWeek = (s: Sess) => s.date >= ws && s.date <= end;
  ev.trainingDays = new Set(c.sessions.filter((s) => inWeek(s) && TRAINING_TYPES.includes(s.type)).map((s) => s.date)).size;
  const wts = c.sessions.filter((s) => inWeek(s) && s.type === 'weight' && s.weightKg).sort((a, b) => (a.date < b.date ? -1 : 1));
  ev.weight = wts.length ? { first: Number(wts[0].weightKg), last: Number(wts[wts.length - 1].weightKg), n: wts.length } : null;
  ev.foodDays = c.sessions.filter((s) => inWeek(s) && s.type === 'nutrition' && hasNutritionEvidence(s)).length;
  let days = 0, primed = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i);
    if (d > t) break;
    days++;
    const mp = x.plans[d] && x.plans[d].morningPrime;
    if (mp && mp.completedAt && !(mp as { skippedDay?: unknown }).skippedDay) primed++;
  }
  ev.prime = { done: primed, days };
  return ev;
}
export interface Tile { n: string; of: number | null; l: string }
export function evidenceTiles(c: GoalCtx, ev: Evidence, area: string): Tile[] {
  const moving = ev.acts.filter((a) => actionGoalIds(c, a).length > 0).length;
  const has = ev.acts.length > 0;
  const tiles: Tile[] = [{ n: has ? String(ev.done.length) : '–', of: has ? ev.acts.length : null, l: 'Actions done' }];
  if (area === 'business') {
    tiles.push({ n: has ? String(moving) : '–', of: has ? ev.acts.length : null, l: 'moved a goal' });
    tiles.push(ev.comms ? { n: String(ev.comms.waiting), of: null, l: 'waiting on others' + (ev.comms.needs ? ' · ' + ev.comms.needs + ' need you' : '') } : { n: '–', of: null, l: 'Comms' });
  } else {
    const td = ev.trainingDays || 0, pr = ev.prime || { done: 0, days: 0 };
    tiles.push({ n: String(td), of: null, l: td === 1 ? 'training day' : 'training days' });
    tiles.push({ n: String(pr.done), of: pr.days, l: 'Morning Primes' });
  }
  return tiles;
}
export function evidenceNotes(c: GoalCtx, ev: Evidence, ws: string, area: string, outcomes: number): string[] {
  const notes: string[] = [];
  const gl = goalLineText(c, ws, area);
  if (gl && gl.idle) notes.push(gl.idle);
  if (!outcomes) notes.push('No outcomes were set');
  if (area === 'personal') {
    notes.push('Food logged on ' + plural(ev.foodDays || 0, 'day'));
    const w = ev.weight;
    notes.push(w ? (w.n > 1 ? 'Weight ' + w.first + ' → ' + w.last + 'kg' : 'Weight ' + w.last + 'kg') : 'No weight logged');
  }
  if (area === 'business' && ev.comms && ev.comms.due) notes.push(ev.comms.due + ' follow-up' + (ev.comms.due === 1 ? '' : 's') + ' due');
  return notes;
}
export const openToggleText = (ev: Evidence) => ev.open.length + ' still open' + (ev.carried.length ? ' · ' + ev.carried.length + ' from earlier weeks' : '');

// ---- outcomes ----
export const OUTCOME_CHOICES = OUTCOME_RESULTS.filter((r) => r.value);
export function reviewOutcomes(c: GoalCtx, week: WeekRec | null | undefined, area: string): WeekOutcome[] {
  return weekOutcomes(week).filter((o) => outcomeAreaOf(c, o) === area);
}
function outcomeAreaOf(c: GoalCtx, o: WeekOutcome): string | null {
  const g = o.goalId ? c.goals.find((p) => p.id === o.goalId) || null : null;
  return goalArea(c, g) || (o.area === 'personal' || o.area === 'business' ? o.area : null);
}
// the goal's title · "N actions, M done" (index.html outcomeMetaText)
export function outcomeMetaText(c: GoalCtx, o: WeekOutcome): string {
  const bits: string[] = [];
  const g = o.goalId ? c.goals.find((p) => p.id === o.goalId) : null;
  if (g && g.title) bits.push(g.title);
  const acts = c.actions.filter((a) => a.outcomeId === o.id && a.category !== 'roadblock');
  if (acts.length) {
    const done = acts.filter((a) => a.status === 'completed').length;
    bits.push(plural(acts.length, 'action') + (done ? ', ' + done + ' done' : ''));
  }
  return bits.join(' · ');
}

// ---- measures: this week's value, saved with the review on today's date ----
export const measureGoals = (c: GoalCtx, area: string) => activeGoals(c.goals).filter((p) => goalArea(c, p) === area && !!goalMeasure(p));
export function measureLabel(p: GoalRec): string {
  const m = goalMeasure(p)!, vals = goalValues(p), last = vals[vals.length - 1];
  return (p.title || '') + ' · ' + (last ? 'last ' + fmtMeasure(Number(last.value), m.unit) : 'target ' + fmtMeasure(Number(m.target), m.unit));
}
export function measurePlaceholder(p: GoalRec): string {
  const m = goalMeasure(p);
  return 'This week’s value' + (m && m.unit ? ' (' + m.unit + ')' : '');
}
// each goal built on its stored record, with today's value replacing any other today's
export function measureWrites(goals: GoalRec[], measures: Record<string, string>, today: string): GoalRec[] {
  const out: GoalRec[] = [];
  Object.keys(measures).forEach((id) => {
    const v = String(measures[id]).trim(), g = goals.find((p) => p.id === id);
    if (!g || v === '' || !isFinite(Number(v))) return;
    const vals: GoalValue[] = [...goalValues(g).filter((x) => x.date !== today), { date: today, value: Number(v), note: 'Weekly review' }]
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(-GOAL_VALUES_MAX);
    out.push({ ...g, values: vals });
  });
  return out;
}

// ---- saving: a deep copy of the stored week, changed, stamped (index.html saveWeekPatch) ----
export function patchedDoc<D extends Record<string, unknown>>(stored: D | null | undefined, fn: (rec: D) => void, nowIso: string): D {
  const rec = JSON.parse(JSON.stringify(stored || {})) as D;
  delete (rec as Record<string, unknown>).id;
  fn(rec);
  (rec as Record<string, unknown>).updatedAt = nowIso;
  if (!rec.createdAt) (rec as Record<string, unknown>).createdAt = nowIso;
  return rec;
}
export function approvedWeek(stored: WeekDoc | null | undefined, area: string, text: ReviewFields, measuresUpdated: number, nowIso: string): WeekDoc {
  return patchedDoc<WeekDoc>(stored, (rec) => {
    rec.reviews = rec.reviews || {};
    const prev = rec.reviews[area] || {};
    rec.reviews[area] = {
      ...prev, ...text, at: prev.at || nowIso, editedAt: prev.at ? nowIso : null, measuresUpdated: (Number(prev.measuresUpdated) || 0) + measuresUpdated,
    };
    if (rec.reviewDrafts) delete rec.reviewDrafts[area];
  }, nowIso);
}
export function draftedWeek(stored: WeekDoc | null | undefined, area: string, text: ReviewFields, nowIso: string): WeekDoc {
  return patchedDoc<WeekDoc>(stored, (rec) => {
    rec.reviewDrafts = rec.reviewDrafts || {};
    rec.reviewDrafts[area] = { ...(rec.reviewDrafts[area] || {}), ...text, savedAt: nowIso };
  }, nowIso);
}
export function reviewClaudeMessage(area: string, ws: string): string {
  const R = REVIEW_META[area], l = R.label.toLowerCase();
  return 'Draft my ' + R.title.toLowerCase() + ' (' + l + ') for the week starting ' + ws + '. Read the week and my ' + l
    + ' goals, then propose the review draft, a result for any outcome still open, next week’s ' + l + ' outcomes, and what to do with stale Actions.';
}

// ---- the quarter ----
export interface QuarterGoal { id: string; title?: string; horizon?: string; area?: string | null; result?: string }
export interface QuarterDoc extends Record<string, unknown> {
  at?: string; goals?: QuarterGoal[]; notes?: string; editedAt?: string; createdAt?: string; updatedAt?: string;
  draft?: { results?: Record<string, string>; notes?: string; savedAt?: string };
}
export const QR_RESULTS = [{ v: 'achieved', l: 'Achieved' }, { v: 'carried', l: 'Carry over' }, { v: 'dropped', l: 'Drop' }];
export const qName = (q: string) => 'Q' + Number(q.slice(6));
export const quarterReviewed = (rec: QuarterDoc | null | undefined) => (rec && rec.at ? rec : null);
export const quarterOpenGoals = (c: GoalCtx, q: string) => activeGoals(c.goals).filter((p) => goalHorizon(p) === 'quarter' && goalPeriod(p, c.today) === q);
// the goals it decides: the quarter's open 90-day goals, and in Q4 the year's
export function underReview(c: GoalCtx, q: string): GoalRec[] {
  const list = quarterOpenGoals(c, q);
  if (q.slice(6) !== '4') return list;
  return [...list, ...activeGoals(c.goals).filter((p) => goalHorizon(p) === 'year' && goalPeriod(p, c.today) === q.slice(0, 4))];
}
export function quarterSub(q: string, today: string): string {
  return quarterLabel(q, today) + (q.slice(0, 4) === today.slice(0, 4) ? ' ' + q.slice(0, 4) : '') + '. Close out the quarter’s goals, then set the next one’s.';
}
export const closedText = (at: string) => 'Closed ' + stampDay(at) + '.';
export const carryLabel = (p: GoalRec, q: string) => (goalHorizon(p) === 'year' ? 'Carry into ' + (Number(q.slice(0, 4)) + 1) : 'Carry over');

// the quarter in counts
export function quarterSummary(c: GoalCtx, q: string): Line[] {
  const qs = quarterStart(q), qe = quarterEnd(q), t = c.today;
  const wks: string[] = [];
  for (let w = weekStart(qs, c.so); w <= qe && w <= t; w = addDays(w, 7)) wks.push(w);
  const outs = wks.flatMap((w) => weekOutcomes(c.weeks[w]));
  const od = outs.filter((o) => o.result === 'done').length;
  const lines: Line[] = [];
  lines.push(outs.length ? { text: 'Outcomes: ' + od + ' of ' + outs.length + ' done' } : { text: 'No weekly outcomes were set this quarter', quiet: true });
  const rb = wks.filter((w) => weekReview(c.weeks, w, 'business')).length, rp = wks.filter((w) => weekReview(c.weeks, w, 'personal')).length;
  lines.push({ text: 'Friday reviews ' + rb + ' of ' + wks.length + ' · Sunday reviews ' + rp + ' of ' + wks.length });
  const acts = c.actions.filter((a) => a.date >= qs && a.date <= qe && a.status === 'completed' && a.category !== 'roadblock');
  const moving = acts.filter((a) => actionGoalIds(c, a).length > 0).length;
  lines.push(acts.length ? { text: moving + ' of ' + plural(acts.length, 'Action') + ' done moved a goal' } : { text: 'No Actions done this quarter', quiet: true });
  return lines;
}
export function quarterGoalKicker(c: GoalCtx, p: GoalRec): string {
  const a = goalArea(c, p);
  return [a ? GOAL_AREA_LABEL[a] : null, goalHorizon(p) === 'year' ? 'This year’s goal' : null].filter(Boolean).join(' · ');
}
export function quarterGoalMeta(c: GoalCtx, p: GoalRec, q: string): string {
  const qs = quarterStart(q), qe = quarterEnd(q), from = addDays(qs, -6);
  const bits: string[] = [];
  const ml = measureLine(p); if (ml) bits.push(ml.text);
  const po = Object.keys(c.weeks).filter((w) => w >= from && w <= qe).flatMap((w) => weekOutcomes(c.weeks[w]).filter((o) => o.goalId === p.id));
  if (po.length) bits.push(plural(po.length, 'outcome') + ', ' + po.filter((o) => o.result === 'done').length + ' done');
  const pa = c.actions.filter((a) => a.date >= qs && a.date <= qe && a.status === 'completed' && actionServesGoal(c, a, p)).length;
  bits.push(pa ? plural(pa, 'Action') + ' done for it' : 'No Actions done for it');
  return bits.join(' · ');
}
export function undecidedText(n: number): string {
  return plural(n, 'goal') + ' not decided yet: ' + (n === 1 ? 'it stays' : 'they stay') + ' as ' + (n === 1 ? 'it is' : 'they are') + '.';
}

// next quarter's goals, under the year goals they serve, by area
export interface NextRow { title: string; tag: string }
export interface NextGroup { year: GoalRec | null; rows: NextRow[]; add: boolean }
export interface NextArea { key: string; label: string; groups: NextGroup[] }
export function nextQuarterPlan(c: GoalCtx, q: string, results: Record<string, string>, done: boolean): NextArea[] {
  const nq = nextQuarterOf(q), year = q.slice(0, 4), nYear = nq.slice(0, 4), isQ4 = q.slice(6) === '4';
  const act = activeGoals(c.goals);
  const carriedTag = (p: GoalRec) => (Array.isArray(p.carriedFrom) ? p.carriedFrom.length : p.carriedFrom ? 1 : 0) ? 'Carried over' : '';
  return GOAL_AREAS.map((a) => {
    const years = act.filter((p) => {
      if (goalHorizon(p) !== 'year' || goalArea(c, p) !== a.key) return false;
      const per = goalPeriod(p, c.today);
      if (per === nYear) return true;
      return per === year && (!isQ4 || results[p.id] === 'carried' || (!results[p.id] && !done));
    }).sort(byGoalOrder(c.today));
    const kids = (pid: string | null): NextRow[] => {
      const set = act.filter((p) => goalHorizon(p) === 'quarter' && goalPeriod(p, c.today) === nq && goalArea(c, p) === a.key && (p.parentId || null) === pid)
        .sort(byGoalOrder(c.today));
      const carry = done ? [] : quarterOpenGoals(c, q).filter((p) => results[p.id] === 'carried' && goalArea(c, p) === a.key && (p.parentId || null) === pid);
      return [...set.map((p) => ({ title: p.title || '', tag: carriedTag(p) })), ...carry.map((p) => ({ title: p.title || '', tag: 'Carrying over' }))];
    };
    const groups: NextGroup[] = years.map((y) => ({ year: y, rows: kids(y.id), add: true }));
    groups.push({ year: null, rows: kids(null), add: !years.length });
    return { key: a.key, label: a.label, groups };
  });
}
export function newQuarterGoal(title: string, area: string, nq: string, parentId: string | null, nowIso: string): Omit<GoalRec, 'id'> {
  return { title, why: null, area, horizon: 'quarter', period: nq, parentId, status: 'active', evidenceType: null, measure: null, values: [], createdAt: nowIso };
}

// closing: each decided goal recorded; a carried one moves to the next period (its history
// stays one record), the rest are marked achieved or dropped. Goals built on their records.
export function closeQuarterWrites(c: GoalCtx, q: string, results: Record<string, string>, nowIso: string): { list: QuarterGoal[]; goals: (Record<string, unknown> & { id: string })[] } {
  const nq = nextQuarterOf(q), ny = String(Number(q.slice(0, 4)) + 1);
  const list: QuarterGoal[] = [], goals: (Record<string, unknown> & { id: string })[] = [];
  underReview(c, q).forEach((g) => {
    const r = results[g.id];
    if (!r) return;
    const isYear = goalHorizon(g) === 'year';
    list.push({ id: g.id, title: String(g.title || '').slice(0, 200), horizon: goalHorizon(g), area: goalArea(c, g), result: r });
    if (r === 'carried') {
      const from = isYear ? goalPeriod(g, c.today) : q;
      const prev: unknown[] = Array.isArray(g.carriedFrom) ? g.carriedFrom : [];
      goals.push({ ...g, period: isYear ? ny : nq, carriedFrom: [...prev, from] });
    } else goals.push({ ...g, status: r, closedAt: nowIso });
  });
  return { list, goals };
}
export function closedQuarter(stored: QuarterDoc | null | undefined, list: QuarterGoal[], notes: string, nowIso: string): QuarterDoc {
  return patchedDoc<QuarterDoc>(stored, (rec) => {
    rec.at = rec.at || nowIso;
    rec.goals = [...(rec.goals || []).filter((x) => !list.some((y) => y.id === x.id)), ...list];
    rec.notes = String(notes || '').trim().slice(0, REVIEW_MAX);
    delete rec.draft;
  }, nowIso);
}
export function draftedQuarter(stored: QuarterDoc | null | undefined, results: Record<string, string>, notes: string, nowIso: string): QuarterDoc {
  return patchedDoc<QuarterDoc>(stored, (rec) => { rec.draft = { results, notes, savedAt: nowIso }; }, nowIso);
}
export function notedQuarter(stored: QuarterDoc | null | undefined, notes: string, nowIso: string): QuarterDoc {
  return patchedDoc<QuarterDoc>(stored, (rec) => { rec.notes = String(notes || '').trim().slice(0, REVIEW_MAX); rec.editedAt = nowIso; }, nowIso);
}
