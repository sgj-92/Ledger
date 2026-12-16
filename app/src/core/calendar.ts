// Me → Calendar (index.html renderCalendar, renderCalSummary, renderCalModalitySummary,
// renderCalFilterSummary, renderDayDetail): the month grid's cells, the two numbers above it
// and the day's Planned and Outcome lines. A change to those rules in index.html should be made
// here too. Counts against a target, never a score (decided 2026-09-29).
import type { Action, Plan } from './types';
import { addDays, hhmm } from './dates';
import { relativeWeekLabel } from './plan';
import {
  LifeContext, MONTHS, Sess, StartsOn, TRAINING_TYPES, TYPE_COLOR, TYPE_LABEL, TrainingTarget, dailySteps, evidenceMatches, fmtSteps,
  lifeContextFor, monthEnd, monthStart, sessionsOfTypeBetween, targetStatus, trainingDaysBetween, weekEnd, weekIndexOf, weekStart,
} from './me';

export const CAL_TYPE_ORDER = ['padel', 'resistance', 'hiit', 'cardio', 'yoga', 'weight', 'nutrition', 'steps', 'photo'];
export const CAL_FILTERS = [
  { key: 'all', label: 'All activity' }, { key: 'training', label: 'Training' }, { key: 'padel', label: 'Padel' },
  { key: 'resistance', label: 'Strength' }, { key: 'hiit', label: 'HIIT' }, { key: 'cardio', label: 'Cardio' },
  { key: 'yoga', label: 'Mobility' }, { key: 'weight', label: 'Weight' }, { key: 'nutrition', label: 'Nutrition' }, { key: 'steps', label: 'Steps' },
];
export const calFilterLabel = (key: string) => (CAL_FILTERS.find((f) => f.key === key) || { label: key }).label;
// the Show button's dot: none for All and Training
export const calFilterDot = (key: string): string | null => (key === 'all' || key === 'training' ? null : TYPE_COLOR[key] || null);

// ---- the grid ----
export interface MonthGrid { blanks: number; days: string[]; from: string; to: string }
// blanks before the 1st (where it falls in a week that starts on the chosen day), then each day;
// from/to pad the month out to whole weeks, for the reads
export function monthGrid(y: number, m: number, so: StartsOn): MonthGrid {
  const a = monthStart(y, m), b = monthEnd(y, m), days: string[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) days.push(d);
  return { blanks: weekIndexOf(a, so), days, from: weekStart(a, so), to: weekEnd(b, so) };
}

export type DayStatus = { status?: string; closedAt?: string; skippedAt?: string } & Record<string, unknown>;
export interface Cell { date: string; day: number; today: boolean; selected: boolean; status: string | null; tint: string | null; dots: string[]; actionMark: boolean; lc: boolean }
export interface CellInput { sessions: Sess[]; actions: Action[]; status: Record<string, DayStatus>; lifeContext: LifeContext[]; filter: string; today: string; selected: string | null }
export function cellFor(ds: string, x: CellInput): Cell {
  const filtered = x.filter !== 'all';
  const isToday = ds === x.today, sel = !isToday && ds === x.selected;
  const st = x.status[ds];
  const status = !isToday && !sel && st && st.status && st.status !== 'unknown' ? String(st.status) : null;
  const types: string[] = [];
  x.sessions.forEach((s) => { if (s.date === ds && (!filtered || evidenceMatches(x.filter, s)) && !types.includes(s.type)) types.push(s.type); });
  const dominant = types.length ? CAL_TYPE_ORDER.find((t) => types.includes(t)) || types[0] : null;
  return {
    date: ds, day: Number(ds.slice(8, 10)), today: isToday, selected: sel, status,
    // the selected day keeps its gold fill
    tint: dominant && !sel ? TYPE_COLOR[dominant] || null : null,
    dots: types.slice(0, 4),
    actionMark: !filtered && x.actions.some((c) => c.date === ds),
    lc: lifeContextFor(x.lifeContext, ds, x.today).length > 0,
  };
}
// a #rrggbb colour at 13%
export const tintOf = (hex: string, alpha = 0.13) => {
  const h = hex.replace('#', '');
  return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + alpha + ')';
};

// ---- the summary ----
export interface FocusWeek { ws: string; we: string; mStart: string; mEnd: string; weekFuture: boolean; weekEnded: boolean; monthFuture: boolean; monthEnded: boolean }
// the chosen day's week if it's in the month, else this week's, else the month's edge
export function focusWeek(y: number, m: number, selected: string | null, today: string, so: StartsOn): FocusWeek {
  const mStart = monthStart(y, m), mEnd = monthEnd(y, m);
  const f = selected && selected >= mStart && selected <= mEnd ? selected : today >= mStart && today <= mEnd ? today : today < mStart ? mStart : mEnd;
  const ws = weekStart(f, so), we = weekEnd(f, so);
  return { ws, we, mStart, mEnd, weekFuture: ws > today, weekEnded: we < today, monthFuture: mStart > today, monthEnded: mEnd < today };
}
export function whenWeek(ws: string, today: string, so: StartsOn): string {
  const r = relativeWeekLabel(ws, today, so);
  return r === 'This week' ? 'this week' : r === 'Last week' ? 'last week' : r === 'Next week' ? 'next week' : r.charAt(0).toLowerCase() + r.slice(1);
}
export const whenMonth = (y: number, m: number, today: string) => (monthStart(y, m).slice(0, 7) === today.slice(0, 7) ? 'this month' : 'in ' + MONTHS[m]);

// one number and its line: "3 / 4", "Training days this week · 1 to go"
export interface StatBlock { value: string; of: string | null; label: string; status: string; met: boolean }
export function targetStat(o: { count: number; target: number | null; noun: string; when: string; future: boolean; ended?: boolean }): StatBlock {
  if (o.future) return { value: o.target != null ? String(o.target) : '—', of: null, label: o.noun + (o.target != null ? ' target ' : ' ') + o.when, status: '', met: false };
  return {
    value: String(o.count), of: o.target != null ? ' / ' + o.target : null, label: o.noun + ' ' + o.when,
    status: targetStatus(o.count, o.target, !!o.ended), met: o.target != null && o.count >= o.target,
  };
}
const plain = (value: string, label: string): StatBlock => ({ value, of: null, label, status: '', met: false });

export interface Summary { blocks: StatBlock[]; setTarget: boolean }
export function calSummary(filter: string, y: number, m: number, x: { sessions: Sess[]; target: TrainingTarget; selected: string | null; today: string; so: StartsOn }): Summary {
  const f = focusWeek(y, m, x.selected, x.today, x.so);
  // one training type: its sessions, each against its own target
  if (TRAINING_TYPES.includes(filter)) {
    const mt = x.target.modalities[filter], label = calFilterLabel(filter);
    const wk = sessionsOfTypeBetween(x.sessions, filter, f.ws, f.we), mo = sessionsOfTypeBetween(x.sessions, filter, f.mStart, f.mEnd);
    return { setTarget: false, blocks: [
      targetStat({ count: wk, target: mt.weeklyTarget, noun: mt.weeklyTarget != null ? label : label + ' sessions', when: whenWeek(f.ws, x.today, x.so), future: f.weekFuture, ended: f.weekEnded }),
      targetStat({ count: mo, target: mt.monthlyTarget, noun: mt.monthlyTarget != null ? label : label + ' sessions', when: whenMonth(y, m, x.today), future: f.monthFuture, ended: f.monthEnded }),
    ] };
  }
  // steps: days logged and their average, never a sum
  if (filter === 'steps') {
    const map = dailySteps(x.sessions);
    const vals = Object.keys(map).filter((k) => k >= f.mStart && k <= f.mEnd).map((k) => parseInt(String(map[k].steps), 10));
    const avg = vals.length ? Math.round(vals.reduce((a, v) => a + v, 0) / vals.length) : null;
    return { setTarget: false, blocks: [plain(String(vals.length), (vals.length === 1 ? 'Day' : 'Days') + ' with steps logged this month'), plain(fmtSteps(avg), 'Average on those days')] };
  }
  // weight, nutrition: what was recorded, up to today in the current month ("this month", as the web says even for a past one)
  if (filter !== 'all' && filter !== 'training') {
    const isCurrent = f.mStart.slice(0, 7) === x.today.slice(0, 7);
    let days = 0, entries = 0;
    for (let d = f.mStart; d <= f.mEnd; d = addDays(d, 1)) {
      if (isCurrent && d > x.today) break;
      const n = x.sessions.filter((s) => s.date === d && evidenceMatches(filter, s)).length;
      if (n) { days++; entries += n; }
    }
    const noun = filter === 'weight' ? 'Weigh-ins' : filter === 'nutrition' ? 'Days logged' : 'Sessions';
    return { setTarget: false, blocks: [plain(String(days), calFilterLabel(filter) + (days === 1 ? ' day' : ' days') + ' this month'), plain(String(entries), noun)] };
  }
  // all activity, training: training days for the week in focus (against the target) and the month
  const wk = trainingDaysBetween(x.sessions, f.ws, f.we, x.target.types), mo = trainingDaysBetween(x.sessions, f.mStart, f.mEnd, x.target.types);
  return { setTarget: !x.target.daysPerWeek, blocks: [
    targetStat({ count: wk, target: x.target.daysPerWeek, noun: 'Training days', when: whenWeek(f.ws, x.today, x.so), future: f.weekFuture, ended: f.weekEnded }),
    targetStat({ count: mo, target: null, noun: mo === 1 ? 'Training day' : 'Training days', when: whenMonth(y, m, x.today), future: f.monthFuture }),
  ] };
}

// ---- the day ----
export interface PlanChip { key: string; label: string; color: string | null; done: boolean; outline: boolean }
type Det = Record<string, unknown>;
function trainingWhenText(t: string, det: Det): string {
  const ss = Array.isArray(det.syncSessions) ? det.syncSessions as Det[] : [];
  if (ss.length > 1) return ss.map((x, i) => { const at = i === 0 ? hhmm(det.activityTime) : hhmm(x.startTime); return String(x.title || TYPE_LABEL[t]) + (at ? ' ' + at : ''); }).join(', ');
  return [hhmm(det.activityTime), det.durationMin ? det.durationMin + ' min' : ''].filter(Boolean).join(' · ');
}
// null when the day's plan says nothing to show under Planned
export function plannedOf(plan: Plan | null, daySessions: Sess[]): { chips: PlanChip[]; roadblocks: string } | null {
  if (!plan) return null;
  const types = Array.isArray(plan.trainingTypes) ? plan.trainingTypes : [];
  const rb = String(plan.roadblocks || '').trim();
  if (!rb && !types.length && !plan.restDay) return null;
  const details = (plan.trainingDetails || {}) as Record<string, Det>;
  const chips: PlanChip[] = plan.restDay
    ? [{ key: 'rest', label: 'Rest day', color: null, done: false, outline: true }]
    : types.map((t) => {
      const det = details[t] || {}, when = trainingWhenText(t, det);
      return { key: t, label: [TYPE_LABEL[t] || t, when].filter(Boolean).join(' · '), color: TYPE_COLOR[t] || null, outline: false,
        done: !!det.completed || daySessions.some((s) => s.type === t) };
    });
  return { chips, roadblocks: rb };
}

export const DAY_STATUS_LABEL: Record<string, string> = { completed: 'Completed', partial: 'Partially completed', disrupted: 'Disrupted', minimum: 'Minimum day', unknown: 'Unknown' };
const timeOf = (iso: string) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
// "Skipped in Catch-up", "Marked **Completed**", "Closed at **21:40**"; null when nothing to say
export function outcomeOf(st: DayStatus | undefined): { lead: string; strong: string } | null {
  if (!st || (!st.status && !st.closedAt)) return null;
  if (st.skippedAt && (!st.status || st.status === 'unknown')) return { lead: 'Skipped in Catch-up', strong: '' };
  if (st.status) return { lead: 'Marked ', strong: DAY_STATUS_LABEL[String(st.status)] || String(st.status) };
  return { lead: 'Closed at ', strong: timeOf(String(st.closedAt)) };
}
// a past day still open, or never closed
export function needsReview(ds: string, today: string, dayActions: Action[], st: DayStatus | undefined): boolean {
  if (!(ds < today)) return false;
  const resolved = !!(st && (st.status || st.closedAt));
  return dayActions.some((c) => c.status === 'planned') || !resolved;
}

export const LOG_TYPES = [
  { type: 'nutrition', label: 'Nutrition' }, { type: 'weight', label: 'Weight' }, { type: 'photo', label: 'Photo' },
  { type: 'padel', label: 'Padel' }, { type: 'cardio', label: 'Cardio' }, { type: 'hiit', label: 'HIIT' },
  { type: 'resistance', label: 'Strength' }, { type: 'yoga', label: 'Mobility' }, { type: 'steps', label: 'Steps' },
];
