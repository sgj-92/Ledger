import { Action, Plan } from '../types';
import { calEvents } from '../flow';
import {
  buildDayWidget, currentEntry, dayEntryDates, focusEntryDates, primeLine, widgetChanges, widgetDayLabel, withChanges, WIDGET_ROWS_MAX,
} from '../widgetModel';
import type { DayWidgetProps, WidgetEntry } from '../../widgets/types';

const D = '2026-12-17';
const A = (id: string, extra: Partial<Action> = {}): Action => ({ id, title: 'T' + id, date: D, status: 'planned', createdAt: '2026-12-01T0' + id, ...extra });
const at = (h: number, m: number) => new Date(2026, 11, 17, h, m);

describe('the day on the widgets', () => {
  test('Actions, training and timed events in Flow order, with done, times and links', () => {
    const plan = {
      date: D, trainingTypes: ['cardio'], trainingDetails: { cardio: { activityTime: '09:15', durationMin: 30 } },
      doneEvents: ['google:std'], hiddenEvents: ['google:hid'],
    } as unknown as Plan;
    const events = calEvents([
      { id: 'google:std', title: 'Standup', start: '09:00', end: '09:15' },
      { id: 'google:hid', title: 'Hidden', start: '10:00', end: '11:00' },
      { id: 'google:all', title: 'Holiday', allDay: true },
    ]);
    const acts = [A('1', { title: 'Replies' }), A('2', { title: 'Report', time: '11:00', durationMin: 60, isKeyTask: true }), A('3', { status: 'completed' })];
    const p = buildDayWidget(acts, plan, events, D, 'Morning Prime · 2 of 6');
    expect(p.date).toBe(D);
    expect(p.label).toBe('Thu 17 Dec');
    expect(p.prime).toBe('Morning Prime · 2 of 6');
    expect(p.toggled).toEqual([]);
    const keys = p.rows.map((r) => r.k);
    expect(keys).toContain('e:google:std');
    expect(keys).not.toContain('e:google:hid');   // hidden from Flow
    expect(keys).not.toContain('e:google:all');   // all-day events aren't rows
    expect(keys.indexOf('e:google:std')).toBeLessThan(keys.indexOf('t:cardio'));
    expect(keys.indexOf('t:cardio')).toBeLessThan(keys.indexOf('a:2'));
    const ev = p.rows.find((r) => r.k === 'e:google:std')!;
    expect(ev).toMatchObject({ kind: 'e', done: true, time: '09:00', end: 9 * 60 + 15, url: 'ledgernative://event?id=google%3Astd' });
    expect(p.rows.find((r) => r.k === 't:cardio')).toMatchObject({ kind: 't', title: 'Cardio', time: '09:15', end: 9 * 60 + 45, url: 'ledgernative://training?type=cardio' });
    expect(p.rows.find((r) => r.k === 'a:2')).toMatchObject({ kind: 'a', star: true, time: '11:00', end: 12 * 60, url: 'ledgernative://action/2' });
    expect(p.rows.find((r) => r.k === 'a:3')).toMatchObject({ done: true, time: '', end: 0 });
  });

  test('roadblocks stay off; long titles are clipped; the list is capped', () => {
    const many = Array.from({ length: 40 }, (_, i) => A('n' + i, { title: i === 0 ? 'x'.repeat(200) : 'N' + i }));
    const p = buildDayWidget([...many, A('rb', { category: 'roadblock' })], null, [], D, '');
    expect(p.rows.length).toBe(WIDGET_ROWS_MAX);
    expect(p.rows.some((r) => r.k === 'a:rb')).toBe(false);
    expect(p.rows[0].title.length).toBe(80);
  });

  test('the day label', () => {
    expect(widgetDayLabel('2026-12-14')).toBe('Mon 14 Dec');
  });

  test("Morning Prime's line only while it isn't done", () => {
    expect(primeLine({ complete: false, skippedDay: null, resolved: 2, total: 6 })).toBe('Morning Prime · 2 of 6');
    expect(primeLine({ complete: true, skippedDay: null, resolved: 6, total: 6 })).toBe('');
    expect(primeLine({ complete: false, skippedDay: D, resolved: 0, total: 6 })).toBe('');
    expect(primeLine({ complete: false, skippedDay: null, resolved: 0, total: 0 })).toBe('');
  });
});

describe('when the widgets redraw', () => {
  const p = buildDayWidget([A('1', { time: '09:00', durationMin: 30 }), A('2', { time: '14:00' }), A('3')], null, [], D, '');
  test('now, each start and end still to come, and each midnight its quotes cover', () => {
    const dates = dayEntryDates(p, at(9, 10));
    const nights = [18, 19, 20, 21, 22, 23].map((d) => new Date(2026, 11, d, 0, 0));
    expect(dates.map((d) => d.toString())).toEqual([at(9, 10), at(9, 30), at(14, 0), ...nights].map((d) => d.toString()));
  });
  test('a week of quotes rides with the day', () => {
    expect(p.quotes).toHaveLength(7);
    expect(p.quotes![0].date).toBe(D);
    expect(p.quotes![6].date).toBe('2026-12-23');
  });
  test('signed out: just now', () => {
    expect(dayEntryDates({ date: '', label: '', rows: [], prime: '', toggled: [] }, at(9, 0))).toHaveLength(1);
  });
  test('the focus: now, and when its timer ends', () => {
    const now = at(10, 0);
    expect(focusEntryDates({ on: true, title: 'x', since: now.getTime(), endsAt: now.getTime() + 25 * 60000 }, now)).toHaveLength(2);
    expect(focusEntryDates({ on: true, title: 'x', since: now.getTime(), endsAt: 0 }, now)).toHaveLength(1);
    expect(focusEntryDates({ on: true, title: 'x', since: 0, endsAt: now.getTime() - 1 }, now)).toHaveLength(1);
  });
});

describe('ticks made in a widget', () => {
  const base = buildDayWidget([A('1'), A('2', { status: 'completed' })], { date: D, trainingTypes: ['yoga'] } as unknown as Plan,
    calEvents([{ id: 'ms:x', title: 'Call', start: '15:00', end: '15:30' }]), D, '');
  const entries = (p: DayWidgetProps, ...hours: number[]): WidgetEntry<DayWidgetProps>[] => hours.map((h) => ({ date: at(h, 0), props: p }));

  test('the entry showing is the latest at or before now, else the first', () => {
    const list = [{ date: at(12, 0), props: 'b' }, { date: at(9, 0), props: 'a' }, { date: at(18, 0), props: 'c' }];
    expect(currentEntry(list, at(13, 0))!.props).toBe('b');
    expect(currentEntry(list, at(8, 0))!.props).toBe('a');
    expect(currentEntry([], at(8, 0))).toBeNull();
  });

  test('each toggled key asks for the opposite of the row as written', () => {
    const p = { ...base, toggled: ['a:1', 'a:2', 'e:ms:x'] };
    expect(widgetChanges([entries(p, 9)], at(10, 0))).toEqual([
      { k: 'a:1', kind: 'a', id: '1', date: D, done: true },
      { k: 'a:2', kind: 'a', id: '2', date: D, done: false },
      { k: 'e:ms:x', kind: 'e', id: 'ms:x', date: D, done: true },
    ]);
  });

  test('training, unknown keys and signed-out props ask for nothing', () => {
    const p = { ...base, toggled: ['t:yoga', 'a:nope', 7 as unknown as string] };
    expect(widgetChanges([entries(p, 9)], at(10, 0))).toEqual([]);
    expect(widgetChanges([entries({ ...base, date: '', toggled: ['a:1'] }, 9)], at(10, 0))).toEqual([]);
    expect(widgetChanges([[]], at(10, 0))).toEqual([]);
  });

  test('one key ticked on Today and Flow counts once; only the entry showing is read', () => {
    const ticked = { ...base, toggled: ['a:1'] };
    expect(widgetChanges([entries(ticked, 9), entries(ticked, 9)], at(10, 0))).toHaveLength(1);
    // a later entry (not yet showing) has no say
    expect(widgetChanges([[{ date: at(9, 0), props: base }, { date: at(12, 0), props: ticked }]], at(10, 0))).toEqual([]);
  });

  test('the saved ticks show at once, and toggled starts empty', () => {
    const p = { ...base, toggled: ['a:1'] };
    const changes = widgetChanges([entries(p, 9)], at(10, 0));
    const next = withChanges(base, changes);
    expect(next.rows.find((r) => r.k === 'a:1')!.done).toBe(true);
    expect(next.toggled).toEqual([]);
    expect(withChanges(base, [])).toBe(base);
    // a tick from another day doesn't touch this one
    expect(withChanges(base, [{ ...changes[0], date: '2026-12-16' }]).rows.find((r) => r.k === 'a:1')!.done).toBe(false);
  });
});
