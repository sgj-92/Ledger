// The Home Screen widgets' day (docs/NATIVE_EXPO.md §7): what Today and Flow draw, built from
// the same rules as Today's Flow (buildFlow: the day's order, done state, events shown and
// ticked), and the ticks made in a widget read back so the app can save them.
// Pure: the store gives it the data and does the saving.

import { Action, Plan } from './types';
import { addDays, timeToMin } from './dates';
import { buildFlow, calDur, CalEvent } from './flow';
import { calShownEvents } from './hiddenEvents';
import { laterMidnights, quoteWeek } from './quotes';
import type { DayWidgetProps, FocusWidgetProps, WidgetEntry, WidgetRow } from '../widgets/types';

export const WIDGET_ROWS_MAX = 30;
const TITLE_MAX = 80;

const clip = (s: string) => (s.length > TITLE_MAX ? s.slice(0, TITLE_MAX - 1) + '…' : s);
const enc = encodeURIComponent;
// "Wed 17 Dec"
export function widgetDayLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + d.getDate() + ' '
    + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
}

export function buildDayWidget(actions: Action[], plan: Plan | null, events: CalEvent[], today: string, prime: string): DayWidgetProps {
  const flow = buildFlow(actions, plan, calShownEvents(events, plan), today, today, new Date(today + 'T00:00:00'), { hideDone: false });
  const rows: WidgetRow[] = [];
  flow.rows.forEach((r) => {
    if (r.kind === 'action') {
      const t = r.time || '';
      rows.push({ k: r.key, kind: 'a', title: clip(String(r.c.title || '')), time: t, end: t && r.dur ? timeToMin(t) + r.dur : 0,
        done: r.done, star: !!r.c.isKeyTask, url: 'ledgernative://action/' + enc(r.c.id) });
    } else if (r.kind === 'training') {
      const t = r.time || '';
      rows.push({ k: r.key, kind: 't', title: clip(r.title), time: t, end: t && r.dur ? timeToMin(t) + r.dur : 0,
        done: r.done, star: false, url: 'ledgernative://training?type=' + enc(r.type) });
    } else if (r.kind === 'event' && r.e.start && r.e.id) {
      const dur = calDur(r.e);
      rows.push({ k: r.key, kind: 'e', title: clip(r.e.title), time: r.e.start, end: dur ? timeToMin(r.e.start) + dur : 0,
        done: r.done, star: false, url: 'ledgernative://event?id=' + enc(r.e.id) });
    }
  });
  return { date: today, label: widgetDayLabel(today), rows: rows.slice(0, WIDGET_ROWS_MAX), prime, toggled: [], quotes: quoteWeek(today) };
}

// Morning Prime's line on Today's widget while it isn't done
export function primeLine(st: { complete: boolean; skippedDay: string | null; resolved: number; total: number }): string {
  if (st.complete || st.skippedDay || !st.total) return '';
  return 'Morning Prime · ' + st.resolved + ' of ' + st.total;
}

// When the widgets redraw by themselves: now, each thing's start and end still to come today
// (the now line moves on), midnight (the day goes stale until the app writes the next one), and
// each midnight after it that the week's quotes cover, so each morning shows its own quote.
export function dayEntryDates(p: DayWidgetProps, now: Date): Date[] {
  const at = now.getTime();
  const midnight = p.date ? new Date(addDays(p.date, 1) + 'T00:00:00') : null;
  const mins = new Set<number>();
  p.rows.forEach((r) => {
    if (r.time) mins.add(timeToMin(r.time));
    if (r.end) mins.add(r.end);
  });
  const out = [now];
  if (p.date) {
    Array.from(mins).sort((a, b) => a - b).forEach((m) => {
      if (m >= 1440) return;
      const d = new Date(p.date + 'T00:00:00');
      d.setMinutes(m);
      if (d.getTime() > at) out.push(d);
    });
  }
  const later = midnight && midnight.getTime() > at ? [midnight, ...laterMidnights(p.date, 7, 1)] : [];
  return out.slice(0, 60 - later.length).concat(later);
}

// The focus redraws now and when its timer ends ("Time's up")
export function focusEntryDates(p: FocusWidgetProps, now: Date): Date[] {
  return p.endsAt > now.getTime() ? [now, new Date(p.endsAt)] : [now];
}

// ---- ticks made in a widget ----
export interface WidgetChange {
  k: string;
  kind: 'a' | 'e';
  /** the Action's id or the event's id */
  id: string;
  /** the day the widget showed */
  date: string;
  /** what the tick asks for */
  done: boolean;
}

// The entry the widget is showing: the latest at or before now, or the first when all are ahead
export function currentEntry<P>(entries: WidgetEntry<P>[], now: Date): WidgetEntry<P> | null {
  if (!entries.length) return null;
  const sorted = entries.slice().sort((a, b) => a.date.getTime() - b.date.getTime());
  let cur: WidgetEntry<P> | null = null;
  sorted.forEach((e) => { if (e.date.getTime() <= now.getTime()) cur = e; });
  return cur || sorted[0];
}

// What the ticks in each widget ask for: the opposite of each row as it was written. One key
// ticked on both Today and Flow counts once.
export function widgetChanges(timelines: WidgetEntry<DayWidgetProps>[][], now: Date): WidgetChange[] {
  const out: WidgetChange[] = [];
  const seen = new Set<string>();
  timelines.forEach((entries) => {
    const cur = currentEntry(entries, now);
    const p = cur && cur.props;
    if (!p || !p.date || !Array.isArray(p.toggled) || !Array.isArray(p.rows)) return;
    p.toggled.forEach((k) => {
      if (typeof k !== 'string' || seen.has(k)) return;
      const row = p.rows.find((r) => r && r.k === k);
      // training opens its log in the app instead (a tick there records a session)
      if (!row || (row.kind !== 'a' && row.kind !== 'e')) return;
      seen.add(k);
      out.push({ k, kind: row.kind, id: k.slice(2), date: p.date, done: !row.done });
    });
  });
  return out;
}

// The day with the saved ticks shown as done (or not) at once, before the data catches up
export function withChanges(p: DayWidgetProps, changes: WidgetChange[]): DayWidgetProps {
  if (!changes.length) return p;
  const by: Record<string, boolean> = {};
  changes.forEach((c) => { if (c.date === p.date) by[c.k] = c.done; });
  return { ...p, rows: p.rows.map((r) => (r.k in by ? { ...r, done: by[r.k] } : r)), toggled: [] };
}
