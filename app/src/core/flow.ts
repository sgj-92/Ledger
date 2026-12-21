// Today's Flow, ported from index.html (dayFlowItems, renderFlow's timeline, calEventsFor):
// the day's Actions and planned training in the day's own order, timed ones by time; the
// calendar's events among them (read only); the focus block's band; free time between timed
// things; and where now is. Pure: the screen draws what this returns.

import { Action, Plan } from './types';
import { hhmm, timeToMin } from './dates';
import { actionTime, applyTimeOrder, sortByOrderHint } from './actions';
import { focusBlockOf, focusBlockPhase } from './focus';
import { flowDoneSplit, flowEventPast, flowGapPast } from './flowDone';
import { calEventDone } from './doneEvents';

export const TRAINING_TYPES = ['padel', 'cardio', 'hiit', 'resistance', 'yoga'];
export const TYPE_LABEL: Record<string, string> = { padel: 'Padel', resistance: 'Strength', cardio: 'Cardio', hiit: 'HIIT', yoga: 'Mobility' };

export const cleanWorkoutType = (v: unknown): string => String(v == null ? '' : v).replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
// a training entry's one-line title: a class, Strength by its type ("Strength · Upper body"), or the type
export function strengthLabel(d: { className?: unknown; workoutType?: unknown } | null | undefined, type = 'resistance'): string {
  if (d && d.className && String(d.className).trim()) return 'Class · ' + String(d.className);
  if (type === 'resistance' && d && cleanWorkoutType(d.workoutType)) return TYPE_LABEL.resistance + ' · ' + cleanWorkoutType(d.workoutType);
  return TYPE_LABEL[type] || 'Training';
}
export interface TrainingDetail { activityTime?: string | null; durationMin?: number | null; completed?: boolean; className?: string | null; [k: string]: unknown }

export type FlowItem =
  | { kind: 'action'; c: Action }
  | { kind: 'training'; type: string };

export function plannedTrainingTypes(plan: Plan | null): string[] {
  return (plan && !plan.restDay && Array.isArray(plan.trainingTypes) ? plan.trainingTypes : []).filter((t) => TRAINING_TYPES.includes(t));
}
function detail(plan: Plan | null, type: string): TrainingDetail {
  const d = plan && (plan.trainingDetails as Record<string, TrainingDetail> | undefined);
  return (d && d[type]) || {};
}

// The day's things in Flow order: the stored flow (plan.dayFlow) first, then Actions it
// doesn't list in the day's order, then training it doesn't list; timed ones keep the timed
// places, sorted by time.
export function dayFlowItems(actions: Action[], plan: Plan | null, dateStr: string): FlowItem[] {
  const acts = actions.filter((c) => c.date === dateStr && c.category !== 'roadblock');
  const byId: Record<string, Action> = {};
  acts.forEach((c) => { byId[c.id] = c; });
  const types = plannedTrainingTypes(plan);
  const listed: Record<string, boolean> = {};
  const slots: (string | null)[] = [];
  const flow = (plan && Array.isArray(plan.dayFlow) ? plan.dayFlow : []) as { kind?: string; id?: string; type?: string }[];
  flow.forEach((ref) => {
    if (!ref) return;
    if (ref.kind === 'action' && ref.id && byId[ref.id] && !listed['a:' + ref.id]) { listed['a:' + ref.id] = true; slots.push(null); }
    else if (ref.kind === 'training' && ref.type && types.includes(ref.type) && !listed['t:' + ref.type]) { listed['t:' + ref.type] = true; slots.push(ref.type); }
  });
  const order = plan?.actionOrder;
  const listedActs = sortByOrderHint(acts.filter((c) => listed['a:' + c.id]), order);
  const items: FlowItem[] = [];
  let ai = 0;
  slots.forEach((type) => { items.push(type === null ? { kind: 'action', c: listedActs[ai++] } : { kind: 'training', type }); });
  sortByOrderHint(acts.filter((c) => !listed['a:' + c.id]), order).forEach((c) => items.push({ kind: 'action', c }));
  types.forEach((t) => { if (!listed['t:' + t]) items.push({ kind: 'training', type: t }); });
  return applyTimeOrder(items, (it) => (it.kind === 'action' ? actionTime(it.c) : hhmm(detail(plan, it.type).activityTime)));
}

// ---- the calendar's events (ledger_calendar_days/<date>, written by the server) ----
export interface CalEvent {
  id: string; src: 'google' | 'microsoft'; cal: string; title: string; allDay: boolean;
  start: string | null; end: string | null; location: string; link: string | null; color: string | null; cont: boolean;
}
// as far as the app trusts them: a title, times that are times, a link only when it's https
export function calEvents(raw: unknown): CalEvent[] {
  const list = Array.isArray(raw) ? raw : [];
  return list.filter((e) => e && typeof e.title === 'string').map((e) => {
    const allDay = !!e.allDay || !hhmm(e.start);
    return {
      id: String(e.id || ''), src: e.src === 'microsoft' ? 'microsoft' : 'google', cal: String(e.cal || ''), title: String(e.title).slice(0, 200),
      allDay, start: allDay ? null : e.start, end: allDay ? null : (hhmm(e.end) || (e.end === '24:00' ? '24:00' : null)),
      location: e.location ? String(e.location).slice(0, 160) : '', link: /^https:\/\/[^\s"'<>]+$/.test(e.link || '') ? e.link : null,
      color: /^#[0-9a-fA-F]{3,8}$/.test(e.color || '') ? e.color : null, cont: !!e.cont,
    } as CalEvent;
  }).sort((a, b) => (a.allDay !== b.allDay ? (a.allDay ? -1 : 1) : String(a.start || '').localeCompare(String(b.start || '')) || a.title.localeCompare(b.title)));
}
export function calDur(e: CalEvent): number {
  return e.allDay || !e.end || !e.start ? 0 : Math.max(0, (e.end === '24:00' ? 1440 : timeToMin(e.end)) - timeToMin(e.start));
}
export function calWhen(e: CalEvent): string {
  if (e.allDay || !e.start) return 'All day';
  return e.start + (e.end ? '–' + (e.end === '24:00' ? 'midnight' : e.end) : '');
}
export function calSrcName(src: string): string { return src === 'microsoft' ? 'Outlook' : 'Google Calendar'; }

// ---- the timeline ----
export type FlowRow =
  | { kind: 'action'; key: string; c: Action; time: string | null; dur: number; done: boolean }
  | { kind: 'training'; key: string; type: string; title: string; time: string | null; dur: number; done: boolean }
  | { kind: 'event'; key: string; e: CalEvent; done: boolean }   // done: ticked off in Ledger (core/doneEvents.ts)
  | { kind: 'block'; key: string; time: string; dur: number; actionId: string | null }
  | { kind: 'gap'; key: string; minutes: number }
  | { kind: 'now'; key: string; time: string };

// gone: with Hide done and past on (core/flowDone.ts), what left the timeline, in the fold's order
export type DoneRow = Extract<FlowRow, { kind: 'action' | 'training' | 'event' }>;
export interface Flow { allDay: CalEvent[]; rows: FlowRow[]; total: number; done: number; gone: DoneRow[] }

export function buildFlow(actions: Action[], plan: Plan | null, events: CalEvent[], dateStr: string, today: string, now: Date = new Date(),
  opts: { hideDone?: boolean } = {}): Flow {
  const all = dayFlowItems(actions, plan, dateStr);
  const isToday = dateStr === today;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const fmt = (m: number) => ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2);
  const timeOf = (it: FlowItem) => (it.kind === 'action' ? actionTime(it.c) : hhmm(detail(plan, it.type).activityTime));
  const durOf = (it: FlowItem) => Number(it.kind === 'action' ? it.c.durationMin : detail(plan, it.type).durationMin) || 0;
  const doneOf = (it: FlowItem) => (it.kind === 'action' ? it.c.status === 'completed' : !!detail(plan, it.type).completed);
  const hideDone = !!opts.hideDone;
  // a ticked event counts as done: with the fold on it goes there, as an ended one does
  const split = flowDoneSplit(all, events.filter((e) => !e.allDay), hideDone, doneOf, timeOf,
    (e) => calEventDone(e, plan) || flowEventPast(e, dateStr, today, nowMin));
  const items = split.items;
  const timed = split.events;
  const itemRow = (it: FlowItem): DoneRow => {
    const t = timeOf(it), dur = durOf(it);
    if (it.kind === 'action') return { kind: 'action', key: 'a:' + it.c.id, c: it.c, time: t, dur, done: doneOf(it) };
    const d = detail(plan, it.type);
    return { kind: 'training', key: 't:' + it.type, type: it.type, title: strengthLabel(d, it.type),
      time: t, dur, done: doneOf(it) };
  };
  const rows: FlowRow[] = [];
  let prevEnd: number | null = null;
  let ci = 0;
  let nowPlaced = false;

  // now sits after what's behind you: the last timed thing that has started, or the last one
  // ticked off, but never past a timed thing still to come
  let nowAt = -1;
  if (isToday && items.some(timeOf)) {
    let limit = items.length, behind = -1;
    items.some((it, i) => { const t = timeOf(it); if (t && timeToMin(t) > nowMin) { limit = i; return true; } return false; });
    for (let i = 0; i < limit; i++) { const t = timeOf(items[i]); if ((t && timeToMin(t) <= nowMin) || doneOf(items[i])) behind = i; }
    nowAt = behind + 1;
  }
  if (isToday && nowAt === -1 && timed.length) nowAt = items.length;

  const fb = focusBlockOf(plan);
  let fbDone = !fb || (isToday && focusBlockPhase(fb, dateStr, today, now) === 'after');
  const pushNow = () => { if (!nowPlaced) { nowPlaced = true; rows.push({ kind: 'now', key: 'now', time: fmt(nowMin) }); } };
  const gapTo = (start: number) => {
    if (prevEnd != null && start - prevEnd >= 30 && !(hideDone && flowGapPast(start, dateStr, today, nowMin))) rows.push({ kind: 'gap', key: 'gap' + rows.length, minutes: start - prevEnd });
  };
  // the block is time taken: free time is counted up to it and on from its end
  const pushBlock = () => {
    if (!fb) return;
    fbDone = true;
    const bs = timeToMin(fb.time);
    gapTo(bs);
    rows.push({ kind: 'block', key: 'fb', time: fb.time, dur: fb.durationMin, actionId: fb.actionId });
    prevEnd = Math.max(prevEnd || 0, bs + (Number(fb.durationMin) || 0));
  };
  const pushEventsUntil = (minute: number | null) => {
    while (ci < timed.length && (minute == null || timeToMin(timed[ci].start as string) <= minute)) {
      const e = timed[ci++];
      const st = timeToMin(e.start as string);
      // the focus block goes before the first event at or after its start too, on the right side of now
      const fbDue = !fbDone && !!fb && st >= timeToMin(fb.time), nowDue = isToday && nowAt > -1 && !nowPlaced && st > nowMin;
      if (fbDue && !(nowDue && timeToMin(fb!.time) > nowMin)) pushBlock();
      if (nowDue) pushNow();
      if (!fbDone && fb && st >= timeToMin(fb.time)) pushBlock();
      gapTo(st);
      rows.push({ kind: 'event', key: 'e:' + e.id, e, done: calEventDone(e, plan) });
      prevEnd = Math.max(prevEnd || 0, st + calDur(e));
    }
  };

  items.forEach((it, i) => {
    const t = timeOf(it);
    if (t) pushEventsUntil(timeToMin(t));
    if (!fbDone && fb && t && timeToMin(t) >= timeToMin(fb.time)) pushBlock();
    if (i === nowAt) pushNow();
    const dur = durOf(it);
    if (t) {
      const start = timeToMin(t);
      gapTo(start);
      prevEnd = dur ? Math.max(start + dur, prevEnd && prevEnd > start ? prevEnd : 0) : null;
    } else prevEnd = null;
    rows.push(itemRow(it));
  });
  if (nowAt === items.length && (ci >= timed.length || timeToMin(timed[ci].start as string) > nowMin)) pushNow();
  pushEventsUntil(null);
  if (isToday && nowAt === items.length) pushNow();
  if (!fbDone) pushBlock();
  const gone: DoneRow[] = split.gone.map((g) => (g.kind === 'item' ? itemRow(g.it) : { kind: 'event', key: 'e:' + g.e.id, e: g.e, done: calEventDone(g.e, plan) }));
  return { allDay: events.filter((e) => e.allDay), rows, total: all.length, done: all.filter(doneOf).length, gone };
}
