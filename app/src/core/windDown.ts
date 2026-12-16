// Evening Wind-down, ported from index.html (windDownState, renderWindDown, setRoutineCheck's
// Wind-down branch, windDownHour, openWindDownHourSheet). Close today while it is still today:
// two checks first (today reviewed in the one review screen, tomorrow planned), then the
// routine's own items (the partner check-in, his own). Its ticks sit on the day record,
// ledger_day_status/<date>.windDown.checks, where the day's closure already lives; it never skips.
// Whatever it doesn't close, next morning's Catch-up picks up.

import { Action, Plan, Presets, RoutineItem } from './types';
import { editableRoutine } from './primeRoutine';
import { cuActionOpen, dayReviewedAt, DayRec, timeLabel } from './catchup';
import { windDownMinimumKeeps } from './minimum';

export const WIND_DOWN_DEFAULT_HOUR = 19;
export const WIND_DOWN_HOURS = [16, 17, 18, 19, 20, 21, 22];

export function windDownHour(presets: Presets | null): number {
  const h = (presets?.routines as { windDownHour?: unknown } | undefined)?.windDownHour;
  return typeof h === 'number' && h >= 0 && h <= 23 ? h : WIND_DOWN_DEFAULT_HOUR;
}
export const hourLabel = (h: number): string => (h < 10 ? '0' : '') + h + ':00';

// the routine as saved, keeping the other sections and the items (saveWindDownHour)
export function routinesWithHour(presets: Presets | null, h: number): NonNullable<Presets['routines']> {
  return { ...((presets && presets.routines) || {}), windDownHour: h } as NonNullable<Presets['routines']>;
}

export interface WdRecord { checks?: Record<string, string>; completedAt?: string | null; [k: string]: unknown }
export const windDownRecord = (rec: DayRec | null | undefined): WdRecord => ((rec && rec.windDown) as WdRecord) || {};

export interface WdItem { item: RoutineItem; done: boolean }
export interface WdCheck { id: 'wd-check-review' | 'wd-check-plan'; label: string; done: boolean; value: string }
export interface WdState {
  items: WdItem[];
  checks: WdCheck[];
  done: number;
  total: number;
  complete: boolean;
  reviewed: boolean;
  reviewedAt: string | null;
  tomorrowPlanned: boolean;
  completedAt: string | null;
  // a minimum day: only Review today counts; the rest folds under "The rest, if you feel like it"
  minimum: boolean;
  rest: { checks: WdCheck[]; items: WdItem[] };
}

export interface WdFacts {
  presets: Presets | null;
  dateStr: string;
  dayRec: DayRec | null | undefined;     // today's ledger_day_status record
  tomorrow: Plan | null | undefined;     // tomorrow's plan
  actions: Action[];                     // today's Actions
  minimum?: boolean;                     // today is a minimum day (core/minimum.ts)
}

// the routine's own items: enabled, without the steps the review screen now holds
export const windDownItems = (presets: Presets | null): RoutineItem[] =>
  editableRoutine('windDown', presets).filter((it) => it.enabled !== false);

export function windDownState(f: WdFacts): WdState {
  const checks = windDownRecord(f.dayRec).checks || {};
  const allItems = windDownItems(f.presets).map((item) => ({ item, done: !!checks[item.id] }));
  const at = dayReviewedAt(f.dayRec);
  const reviewed = !!at, reviewedAt = at === 'yes' ? null : at;
  const tomorrowPlanned = !!(f.tomorrow && f.tomorrow.planReviewedAt);
  const openN = f.actions.filter((c) => c.date === f.dateStr && c.category !== 'roadblock' && cuActionOpen(c)).length;
  const allChecks: WdCheck[] = [
    { id: 'wd-check-review', label: 'Review today', done: reviewed,
      value: reviewed ? (reviewedAt ? 'Reviewed ' + timeLabel(reviewedAt) : 'Reviewed') : (openN ? openN + ' open' : 'Not yet') },
    { id: 'wd-check-plan', label: 'Plan tomorrow', done: tomorrowPlanned,
      value: tomorrowPlanned ? 'Planned' : (f.tomorrow ? 'Not finished' : 'Not yet') },
  ];
  const minimum = !!f.minimum;
  const shownChecks = minimum ? allChecks.filter((c) => windDownMinimumKeeps(c.id)) : allChecks;
  const items = minimum ? [] : allItems;
  const total = items.length + shownChecks.length;
  const done = items.filter((x) => x.done).length + shownChecks.filter((c) => c.done).length;
  const complete = done === total;
  const wd = windDownRecord(f.dayRec);
  return {
    items, done, total, complete, reviewed, reviewedAt, tomorrowPlanned,
    completedAt: wd.completedAt || (complete ? reviewedAt || null : null),
    checks: shownChecks, minimum,
    rest: minimum ? { checks: allChecks.filter((c) => !windDownMinimumKeeps(c.id)), items: allItems } : { checks: [], items: [] },
  };
}

export function windDownValue(st: WdState): string {
  if (st.complete) return st.completedAt ? 'Done at ' + timeLabel(st.completedAt) : 'Done';
  return st.done + ' of ' + st.total + ' complete';
}
export function windDownNote(st: WdState): string {
  return st.complete
    ? 'All done. Tomorrow’s Catch-up will leave today alone.'
    : (st.total - st.done) + ' left. Whatever you don\'t finish tonight, Catch-up will pick up tomorrow.';
}

// after the hour it is set for, the evening routine leans forward; before then it is quiet
export const windDownDue = (presets: Presets | null, now: Date): boolean => now.getHours() >= windDownHour(presets);
// Flow's "Evening Wind-down ready": due, and not done
export const windDownReady = (st: WdState, presets: Presets | null, now: Date): boolean =>
  st.total > 0 && !st.completedAt && windDownDue(presets, now);

// a tick on the day record, built on the Wind-down record as it stands
export function wdCheckPatch(rec: DayRec | null | undefined, itemId: string, on: boolean, nowIso: string): { windDown: WdRecord } {
  const wd = { ...windDownRecord(rec) };
  const checks = { ...(wd.checks || {}) };
  if (on) checks[itemId] = nowIso; else delete checks[itemId];
  wd.checks = checks;
  return { windDown: wd };
}
