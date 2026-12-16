// Hide done and past (Shaun, 2026-12-16): a quiet switch at the foot of Flow, kept on this phone.
// When it's on, what's done and the events that have ended leave the timeline for a "Done and
// past" fold at the foot; the day's order and its "N of M done" are untouched. A past day's
// timed events have all ended, a future day's none; all-day events always stay.
// Mirrors index.html's flowWhenRel / flowEventPast / flowGapPast / flowDoneSplit.
import { timeToMin } from './dates';

export const FLOW_HIDE_DONE_PREF = 'flowHideDone';

interface TimedEvent { allDay: boolean; start: string | null; end: string | null }

export function flowWhenRel(dateStr: string, today: string): 'past' | 'today' | 'future' {
  return dateStr < today ? 'past' : dateStr > today ? 'future' : 'today';
}

function evDur(e: TimedEvent): number {
  return e.allDay || !e.end || !e.start ? 0 : Math.max(0, (e.end === '24:00' ? 1440 : timeToMin(e.end)) - timeToMin(e.start));
}

// an event that has ended (one with no end has ended once it starts)
export function flowEventPast(e: TimedEvent | null | undefined, dateStr: string, today: string, nowMin: number): boolean {
  if (!e || e.allDay || !e.start) return false;
  const rel = flowWhenRel(dateStr, today);
  if (rel !== 'today') return rel === 'past';
  return timeToMin(e.start) + evDur(e) <= nowMin;
}

// free time that ended before now
export function flowGapPast(endMin: number, dateStr: string, today: string, nowMin: number): boolean {
  const rel = flowWhenRel(dateStr, today);
  return rel === 'past' || (rel === 'today' && endMin <= nowMin);
}

export type DoneEntry<I, E> = { kind: 'item'; it: I; t: string | null } | { kind: 'event'; e: E; t: string | null };

// What stays on the timeline and what goes to the fold, in the fold's order: by time, then the
// untimed done ones in the day's order.
export function flowDoneSplit<I, E extends { start: string | null }>(
  items: I[], timedEvents: E[], on: boolean,
  isDone: (it: I) => boolean, timeOf: (it: I) => string | null, isPast: (e: E) => boolean,
): { items: I[]; events: E[]; gone: DoneEntry<I, E>[] } {
  if (!on) return { items, events: timedEvents, gone: [] };
  const gone: DoneEntry<I, E>[] = [];
  const keep = items.filter((it) => { if (isDone(it)) { gone.push({ kind: 'item', it, t: timeOf(it) || null }); return false; } return true; });
  const evs = timedEvents.filter((e) => { if (isPast(e)) { gone.push({ kind: 'event', e, t: e.start }); return false; } return true; });
  const timed = gone.map((g, i) => ({ g, i })).filter((x) => !!x.g.t)
    .sort((a, b) => ((a.g.t as string) < (b.g.t as string) ? -1 : (a.g.t as string) > (b.g.t as string) ? 1 : a.i - b.i)).map((x) => x.g);
  return { items: keep, events: evs, gone: timed.concat(gone.filter((g) => !g.t)) };
}

// Move up / Move down with the fold on: the steps are what's on the timeline, unless the row is
// itself in the fold (index.html's flowStepKeys)
export function flowStepKeys(allKeys: string[], shownKeys: string[], key: string): string[] {
  return shownKeys.includes(key) ? shownKeys : allKeys;
}
