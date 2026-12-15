// Me → Progress ("am I moving there?"): a port of index.html's renderFollowThrough, renderWeekBar,
// renderTrainingFrequency, renderStats / statCard, renderWeeklyBarChart, the weight and steps
// detail sheets and the Challenge zone tile. A change to those rules in index.html should be
// made here too. Counts and gaps, never a score (decided 2026-09-29); the padel win rate and a
// challenge's % through are the two numbers that predate the rule.
import type { Action } from './types';
import { addDays, fmtDate } from './dates';
import {
  DailyWeight, LifeContext, Period, Sess, StartsOn, TRAINING_TYPES, TYPE_LABEL, TrainingTarget, dailySteps, dailyWeights, daysBetween,
  dateRangeLabel, evidenceMatches, fmtSteps, hasNutritionEvidence, inRolling, lifeContextFor, nutritionFor, periodRange, rollingDays,
  sameMonth, sessionsOfTypeBetween, stepsAverage, shortDate, targetStatus, trainingDaysBetween, weekStart, weightAvgOn, weightCheckIn,
} from './me';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const d0 = (s: string) => new Date(s + 'T00:00:00');

// ---- Following through: what was planned, week by week, and what became of it ----
export const FT_WEEKS = 8;
export function actionOriginalDate(c: Action): string {
  return String(c.originalDate || (c.createdAt ? String(c.createdAt).slice(0, 10) : '') || c.date || '');
}
export const ftActions = (list: Action[]) => list.filter((c) => c.category !== 'roadblock' && c.sourceType !== 'prime' && c.sourceType !== 'sweep');
export function ftMovesOf(c: Action, moves: Record<string, number>): number {
  return Math.max(Number(c.moveCount) || 0, moves[c.id] || 0, actionOriginalDate(c) !== c.date ? 1 : 0);
}
export interface FtCounts { planned: number; onDay: number; later: number; moved: number; open: number; letGo: number }
export function ftCounts(list: Action[], moves: Record<string, number>): FtCounts {
  const o: FtCounts = { planned: 0, onDay: 0, later: 0, moved: 0, open: 0, letGo: 0 };
  list.forEach((c) => {
    const mv = ftMovesOf(c, moves);
    o.planned++;
    if (mv) o.moved++;
    if (c.status === 'completed') { if (mv) o.later++; else o.onDay++; }
    else if (c.status === 'disrupted' || c.status === 'not_done') o.letGo++;
    else o.open++;
  });
  return o;
}
export interface FtWeek { ws: string; counts: FtCounts; label: string }
const dm = (ds: string) => d0(ds).getDate() + ' ' + MON[d0(ds).getMonth()];
export function followThrough(all: Action[], moves: Record<string, number>, today: string, so: StartsOn): FtWeek[] {
  const thisWeek = weekStart(today, so), weeks: string[] = [];
  for (let i = FT_WEEKS - 1; i >= 0; i--) weeks.push(addDays(thisWeek, -7 * i));
  const by: Record<string, Action[]> = {};
  weeks.forEach((w) => { by[w] = []; });
  ftActions(all).forEach((c) => {
    const od = actionOriginalDate(c);
    if (!od || od < weeks[0] || od > today) return;
    const w = weekStart(od, so);
    if (by[w]) by[w].push(c);
  });
  return weeks.map((w, i) => ({
    ws: w, counts: ftCounts(by[w], moves),
    label: i === weeks.length - 1 ? 'Now' : i === 0 || w.slice(5, 7) !== weeks[i - 1].slice(5, 7) ? dm(w) : String(d0(w).getDate()),
  }));
}
export const ftWeekTitle = (ws: string, weeks: FtWeek[]) => (ws === weeks[weeks.length - 1].ws ? 'This week' : 'Week of ' + dm(ws));
// still open and moved three times or more, most moved first
export function ftStuck(all: Action[], moves: Record<string, number>): Action[] {
  return ftActions(all).filter((c) => c.status !== 'completed' && c.status !== 'disrupted' && c.status !== 'not_done' && ftMovesOf(c, moves) >= 3)
    .sort((a, b) => ftMovesOf(b, moves) - ftMovesOf(a, moves)).slice(0, 8);
}
export function ftStuckLine(c: Action, moves: Record<string, number>, today: string, rel: (ds: string, today: string) => string): string {
  return 'Moved ' + ftMovesOf(c, moves) + ' times · first planned ' + dm(actionOriginalDate(c)) + ' · now ' + rel(c.date, today);
}

// ---- Last 7 days: did I record it? ----
export type NutState = 'on' | 'off' | 'neutral' | 'partial' | null;
export function last7NutritionState(sessions: Sess[], ds: string): NutState {
  const n = nutritionFor(sessions, ds);
  if (!n || !hasNutritionEvidence(n)) return null;
  if (n.dayRating === 'good') return 'on';
  if (n.dayRating === 'off-track') return 'off';
  if (n.dayRating === 'neutral') return 'neutral';
  return 'partial';
}
export interface L7Day { ds: string; types: string[]; weight: DailyWeight | null; nutrition: NutState; training: 'done' | 'explained' | 'missed' | null; context: LifeContext[] }
export function last7(sessions: Sess[], plans: Record<string, { restDay?: unknown; trainingTypes?: unknown } | null | undefined>, life: LifeContext[], today: string): L7Day[] {
  const weights: Record<string, DailyWeight> = {};
  dailyWeights(sessions).forEach((w) => { weights[w.date] = w; });
  return rollingDays(7, today).map((ds) => {
    const types = TRAINING_TYPES.filter((t) => sessions.some((x) => x.date === ds && x.type === t));
    const plan = plans[ds] || {};
    const planned = !plan.restDay && (Array.isArray(plan.trainingTypes) ? plan.trainingTypes : []).some((t: unknown) => TRAINING_TYPES.includes(String(t)));
    return {
      ds, types, weight: weights[ds] || null, nutrition: last7NutritionState(sessions, ds),
      training: types.length ? 'done' : planned ? (lifeContextFor(life, ds, today, 'training').length ? 'explained' : 'missed') : null,
      context: lifeContextFor(life, ds, today),
    };
  });
}

// ---- Training frequency ----
export interface FreqRow { key: string; label: string; count: number; target: number | null; unit: [string, string]; status: string; met: boolean }
export function freqRows(sessions: Sess[], period: Period, today: string, so: StartsOn, tgt: TrainingTarget): { label: string; rows: FreqRow[] } {
  const r = periodRange(period, today, so);
  const key = period === 'week' ? 'weeklyTarget' : period === 'month' ? 'monthlyTarget' : null;
  const mk = (k: string, label: string, count: number, target: number | null, unit: [string, string]): FreqRow =>
    ({ key: k, label, count, target, unit, status: targetStatus(count, target, false), met: target != null && count >= target });
  const rows = [mk('training', 'Training days', trainingDaysBetween(sessions, r.start, r.end, tgt.types), period === 'week' ? tgt.daysPerWeek : null, ['day', 'days'])];
  TRAINING_TYPES.forEach((t) => rows.push(mk(t, TYPE_LABEL[t], sessionsOfTypeBetween(sessions, t, r.start, r.end), key ? tgt.modalities[t][key] : null, ['session', 'sessions'])));
  return { label: r.label, rows };
}

// ---- Health & training cards ----
export interface StatNum { val: string | number; lbl: string }
export interface StatCard { type: string; nums: StatNum[]; empty: boolean; spark?: number[] }
export const isEmptyCard = (nums: StatNum[]) => nums.every((n) => n.val === 0 || n.val === '0' || n.val === '—' || n.val === '' || n.val == null);
export function statCards(sessions: Sess[], today: string, photos: { month: number; all: number | null }): StatCard[] {
  const month = (s: Sess) => !!s.date && sameMonth(s.date, today);
  const week = (s: Sess) => inRolling(s.date, 7, today);
  const of = (t: string) => sessions.filter((s) => s.type === t);
  const byDateDesc = (a: Sess, b: Sess) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const mins = (l: Sess[]) => l.reduce((a, s) => a + (Number(s.durationMin) || 0), 0);
  const card = (type: string, nums: StatNum[], spark?: number[]): StatCard => ({ type, nums, empty: isEmptyCard(nums), spark });

  const padelM = of('padel').filter(month), matches = padelM.filter((s) => !s.padelType || s.padelType === 'match');
  const wins = matches.filter((s) => s.result === 'win').length;
  const lastBw = of('resistance').sort(byDateDesc).find((s) => !!s.bodyweight);
  const cardioM = of('cardio').filter(month), hiitM = of('hiit').filter(month), yoga = of('yoga');
  const daily = dailyWeights(sessions), latest = daily.length ? daily[daily.length - 1].kg : null, avg = weightAvgOn(today, daily);
  const nutM = of('nutrition').filter(month);
  const eps = of('symptom').filter(month), symCount: Record<string, number> = {};
  eps.forEach((ep) => (Array.isArray(ep.symptoms) ? ep.symptoms : []).forEach((x: unknown) => { const k = String(x); symCount[k] = (symCount[k] || 0) + 1; }));
  let top = '—', topN = 0;
  Object.keys(symCount).forEach((k) => { if (symCount[k] > topN) { topN = symCount[k]; top = k; } });
  return [
    card('padel', [{ val: padelM.length, lbl: 'Sessions this month' }, { val: matches.length ? Math.round((100 * wins) / matches.length) + '%' : '—', lbl: 'Match win rate' }]),
    card('resistance', [{ val: of('resistance').filter(week).length, lbl: 'Sessions, last 7 days' }, { val: lastBw ? lastBw.bodyweight + 'kg' : '—', lbl: 'Last logged bodyweight' }]),
    card('cardio', [{ val: cardioM.length, lbl: 'Sessions this month' }, { val: mins(cardioM), lbl: 'Minutes this month' }]),
    card('hiit', [{ val: hiitM.length, lbl: 'Sessions this month' }, { val: mins(hiitM), lbl: 'Minutes this month' }]),
    card('yoga', [{ val: yoga.filter(week).length, lbl: 'Sessions, last 7 days' }, { val: yoga.length, lbl: 'All-time sessions' }]),
    card('weight', [{ val: latest != null ? latest + 'kg' : '—', lbl: 'Latest weight' }, { val: avg != null ? avg.toFixed(1) + 'kg' : '—', lbl: '7-day average' }],
      daily.length > 1 ? daily.slice(-14).map((x) => x.kg) : undefined),
    card('photo', [{ val: photos.month, lbl: 'Photos this month' }, { val: photos.all == null ? '—' : photos.all, lbl: 'All-time photos' }]),
    card('nutrition', [
      { val: nutM.filter((s) => s.dayRating === 'good').length, lbl: 'On-track days this month' },
      { val: nutM.filter((s) => !!s.glutenFree).length, lbl: 'Gluten-free days' },
      { val: nutM.filter((s) => !!s.sufficientWater).length, lbl: 'Hydrated days' },
    ]),
    card('gluten', [
      { val: nutM.filter((s) => !!s.glutenExposure).length, lbl: 'Suspected exposures this month' },
      { val: eps.length, lbl: 'Symptom episodes' },
      { val: top, lbl: 'Most common symptom' },
      { val: eps.filter((ep) => !!ep.possibleExposureId).length, lbl: 'Episodes linked to an earlier exposure' },
    ]),
  ];
}

// ---- detail sheets ----
// the entries a generic detail lists, newest first (gluten: the nutrition days with an exposure)
export function detailEntries(sessions: Sess[], type: string): Sess[] {
  const l = type === 'gluten' ? sessions.filter((s) => s.type === 'nutrition' && !!s.glutenExposure) : sessions.filter((s) => evidenceMatches(type, s));
  return l.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
export const detailTitle = (type: string) => (type === 'training' ? 'Training' : TYPE_LABEL[type] || type);
// the last eight calendar weeks, counting entries per week
export function weeklyBuckets(entries: { date: string }[], today: string, so: StartsOn): { ws: string; label: string; count: number }[] {
  const ws0 = weekStart(today, so), out: { ws: string; label: string; count: number }[] = [];
  for (let i = 7; i >= 0; i--) {
    const ws = addDays(ws0, -7 * i), we = addDays(ws, 6);
    out.push({ ws, label: shortDate(ws), count: entries.filter((e) => e.date >= ws && e.date <= we).length });
  }
  return out;
}
export const CAL_FILTER_KEYS = ['training', 'padel', 'resistance', 'hiit', 'cardio', 'yoga', 'weight', 'nutrition', 'steps'];
// "View Padel days in Calendar →", "View weigh-ins in Calendar →"; null for a type the Calendar can't show
export function calendarLinkText(type: string): string | null {
  if (!CAL_FILTER_KEYS.includes(type)) return null;
  return 'View ' + (type === 'weight' ? 'weigh-ins' : (TYPE_LABEL[type] || type) + ' days') + ' in Calendar →';
}

export const DETAIL_PERIODS: Record<Period, { days: number; label: string }> = {
  week: { days: 7, label: 'Last 7 days' }, month: { days: 30, label: 'Last 30 days' }, quarter: { days: 91, label: 'Last 3 months' }, year: { days: 365, label: 'Last 12 months' },
};
export function detailWindow(period: Period, today: string) {
  const p = DETAIL_PERIODS[period] || DETAIL_PERIODS.month;
  return { start: addDays(today, -(p.days - 1)), end: today, days: p.days, label: p.label };
}
export const signedNum = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(1);

export interface WeightDetail {
  label: string; start: string; end: string; inWin: DailyWeight[]; avgPts: { date: string; value: number }[]; trend: number | null;
  latest: DailyWeight | null; avgNow: number | null; nInAvg: number; checkIn: number | null; recent: DailyWeight[];
}
export function weightDetail(sessions: Sess[], period: Period, today: string): WeightDetail {
  const daily = dailyWeights(sessions), w = detailWindow(period, today);
  const inWin = daily.filter((x) => x.date >= w.start && x.date <= w.end);
  const avgPts: { date: string; value: number }[] = [];
  for (let i = 0; i < w.days; i++) {
    const ds = addDays(w.start, i), a = weightAvgOn(ds, daily);
    if (a != null && inWin.length && ds >= inWin[0].date) avgPts.push({ date: ds, value: a });
  }
  const from = addDays(today, -6);
  return {
    label: w.label, start: w.start, end: w.end, inWin, avgPts, trend: avgPts.length > 1 ? avgPts[avgPts.length - 1].value - avgPts[0].value : null,
    latest: daily.length ? daily[daily.length - 1] : null, avgNow: weightAvgOn(today, daily), nInAvg: daily.filter((x) => x.date >= from && x.date <= today).length,
    checkIn: weightCheckIn(daily, today), recent: daily.slice().reverse(),
  };
}

export interface StepBar { key: string; label: string; value: number | null; title: string }
export interface StepsDetail { label: string; kicker: string; bars: StepBar[]; avg: number | null; total: number; logged: number; days: number; recent: { date: string; steps: number; session: Sess }[] }
const NARROW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export function stepsDetail(sessions: Sess[], period: Period, today: string, so: StartsOn): StepsDetail {
  const map = dailySteps(sessions), w = detailWindow(period, today), bars: StepBar[] = [];
  const val = (ds: string) => (map[ds] ? parseInt(String(map[ds].steps), 10) : null);
  const avgOf = (a: string, b: string) => {
    const v = Object.keys(map).filter((k) => k >= a && k <= b).map((k) => parseInt(String(map[k].steps), 10));
    return v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : null;
  };
  if (period === 'week' || period === 'month') {
    for (let i = 0; i < w.days; i++) {
      const ds = addDays(w.start, i), v = val(ds);
      bars.push({ key: ds, label: period === 'week' ? NARROW[d0(ds).getDay()] : String(d0(ds).getDate()), value: v, title: shortDate(ds) + ': ' + (v != null ? fmtSteps(v) : 'not logged') });
    }
  } else if (period === 'quarter') {
    for (let k = 12; k >= 0; k--) {
      const a = weekStart(addDays(today, -7 * k), so), b = addDays(a, 6), av = avgOf(a, b);
      bars.push({ key: a, label: shortDate(a), value: av, title: 'Week of ' + shortDate(a) + ': ' + (av != null ? fmtSteps(av) + ' average' : 'nothing logged') });
    }
  } else {
    const t = d0(today);
    for (let m = 11; m >= 0; m--) {
      const first = new Date(t.getFullYear(), t.getMonth() - m, 1), last = new Date(t.getFullYear(), t.getMonth() - m + 1, 0);
      const mv = avgOf(fmtDate(first), fmtDate(last));
      bars.push({ key: fmtDate(first), label: 'JFMAMJJASOND'[first.getMonth()], value: mv, title: MON[first.getMonth()] + ' ' + first.getFullYear() + ': ' + (mv != null ? fmtSteps(mv) + ' average' : 'nothing logged') });
    }
  }
  const keys = Object.keys(map).filter((k) => k >= w.start && k <= w.end).sort().reverse();
  const total = keys.reduce((x, k) => x + parseInt(String(map[k].steps), 10), 0);
  return {
    label: w.label, kicker: w.label + (period === 'quarter' ? ' · weekly averages' : period === 'year' ? ' · monthly averages' : ''),
    bars, avg: keys.length ? Math.round(total / keys.length) : null, total, logged: keys.length, days: w.days,
    recent: keys.slice(0, 10).map((k) => ({ date: k, steps: parseInt(String(map[k].steps), 10), session: map[k] })),
  };
}

// ---- the Challenge zone tile ----
export interface ChallengeLike { status?: string; startDate?: string; endDate?: string }
export function activeChallenge<T extends ChallengeLike>(list: T[], today: string): T | null {
  const act = list.filter((c) => c.status === 'active' && c.startDate && c.endDate);
  const byStart = (a: T, b: T) => (String(a.startDate) < String(b.startDate) ? -1 : 1);
  const running = act.filter((c) => String(c.startDate) <= today && String(c.endDate) >= today);
  if (running.length) return running.sort(byStart)[0];
  const soon = act.filter((c) => String(c.startDate) > today).sort(byStart);
  if (soon.length) return soon[0];
  return act.filter((c) => String(c.endDate) < today).sort((a, b) => (String(a.endDate) > String(b.endDate) ? -1 : 1))[0] || null;
}
export interface ChallengeState { phase: 'before' | 'during' | 'after'; day: number; total: number; pct: number; label: string; range: string }
export function challengeState(c: ChallengeLike, today: string): ChallengeState {
  const s = String(c.startDate), e = String(c.endDate);
  const day = daysBetween(s, today) + 1, total = daysBetween(s, e) + 1, range = dateRangeLabel(s, e) + ' ' + e.slice(0, 4);
  if (day < 1) return { phase: 'before', day, total, pct: 0, label: 'Starts in ' + (1 - day) + (1 - day === 1 ? ' day' : ' days'), range };
  if (day > total) return { phase: 'after', day: total, total, pct: 100, label: 'Ended', range };
  return { phase: 'during', day, total, pct: Math.round((day / total) * 100), label: 'Day ' + day + ' of ' + total, range };
}

// ---- the Steps tile ----
export function stepsTile(sessions: Sess[], today: string): { today: string; avg: string } {
  const map = dailySteps(sessions);
  return { today: map[today] ? fmtSteps(Number(map[today].steps)) : '—', avg: fmtSteps(stepsAverage(map, today)) };
}
