import { Action, Plan } from '../types';
import { buildFlow, calEvents } from '../flow';
import { flowDoneSplit, flowEventPast, flowGapPast, flowStepKeys, flowWhenRel } from '../flowDone';
import { dropOrder, mergeSubsetOrder, moveFlowItem } from '../flowMove';

const D = '2026-12-14';
const A = (id: string, extra: Partial<Action> = {}): Action => ({ id, title: 'T' + id, date: D, status: 'planned', createdAt: '2026-12-01T0' + id, ...extra });
const at = (h: number, m: number) => new Date(2026, 11, 14, h, m);
const ev = (id: string, start: string | null, end: string | null) => ({ id, allDay: !start, start, end });

describe('what has ended', () => {
  test('a day is past, today or future', () => {
    expect(flowWhenRel('2026-12-13', D)).toBe('past');
    expect(flowWhenRel(D, D)).toBe('today');
    expect(flowWhenRel('2026-12-15', D)).toBe('future');
  });
  test('today: an event has ended once its end has passed; all-day never', () => {
    const now = 14 * 60;
    expect(flowEventPast(ev('a', '12:00', '13:00'), D, D, now)).toBe(true);
    expect(flowEventPast(ev('b', '13:00', '14:00'), D, D, now)).toBe(true);    // ends right now
    expect(flowEventPast(ev('c', '13:30', '14:30'), D, D, now)).toBe(false);   // still on
    expect(flowEventPast(ev('d', '13:00', null), D, D, now)).toBe(true);       // no end: over once begun
    expect(flowEventPast(ev('e', '15:00', '16:00'), D, D, now)).toBe(false);
    expect(flowEventPast(ev('f', null, null), D, D, now)).toBe(false);
  });
  test('a past day: every timed event; a future day: none', () => {
    expect(flowEventPast(ev('a', '23:00', '24:00'), '2026-12-13', D, 0)).toBe(true);
    expect(flowEventPast(ev('b', null, null), '2026-12-13', D, 0)).toBe(false);
    expect(flowEventPast(ev('c', '00:30', '01:00'), '2026-12-15', D, 23 * 60)).toBe(false);
  });
  test('free time is past once it ends', () => {
    expect(flowGapPast(600, D, D, 600)).toBe(true);
    expect(flowGapPast(601, D, D, 600)).toBe(false);
    expect(flowGapPast(1400, '2026-12-13', D, 0)).toBe(true);
    expect(flowGapPast(0, '2026-12-15', D, 1439)).toBe(false);
  });
});

describe('the split', () => {
  type It = { k: string; done: boolean; t: string | null };
  const items: It[] = [{ k: 'x', done: true, t: null }, { k: 'y', done: false, t: null }, { k: 'z', done: true, t: '10:00' }];
  const evs = [{ id: 'e1', start: '08:00', past: true }, { id: 'e2', start: '12:00', past: true }, { id: 'e3', start: '17:00', past: false }];
  const run = (on: boolean) => flowDoneSplit(items, evs, on, (it) => it.done, (it) => it.t, (e) => e.past);
  test('off: nothing moves', () => {
    const r = run(false);
    expect(r.items).toBe(items);
    expect(r.events).toBe(evs);
    expect(r.gone).toEqual([]);
  });
  test('on: the fold is by time, then the untimed done ones in order', () => {
    const r = run(true);
    expect(r.items.map((i) => i.k)).toEqual(['y']);
    expect(r.events.map((e) => e.id)).toEqual(['e3']);
    expect(r.gone.map((g) => (g.kind === 'item' ? g.it.k : g.e.id))).toEqual(['e1', 'z', 'e2', 'x']);
  });
});

describe('Flow with Hide done and past', () => {
  const acts = [A('1', { time: '10:00', durationMin: 30, status: 'completed' }), A('2', { status: 'completed' }), A('3'), A('4')];
  const plan: Plan = { date: D };
  const events = calEvents([
    { id: 'g:a', title: 'School run', start: '08:00', end: '09:00' },
    { id: 'g:b', title: 'Lunch', start: '12:00', end: '13:00' },
    { id: 'g:c', title: 'Call', start: '13:30', end: '14:30' },
    { id: 'g:d', title: 'Dentist', start: '17:00', end: '17:30' },
    { id: 'g:e', title: 'Away', allDay: true },
  ]);
  test('off: exactly as before', () => {
    const f = buildFlow(acts, plan, events, D, D, at(14, 0));
    expect(f.gone).toEqual([]);
    expect(f.rows.filter((r) => r.kind === 'event').length).toBe(4);
  });
  test('on: done and ended leave the line for the fold; the count is unchanged; all-day stays', () => {
    const off = buildFlow(acts, plan, events, D, D, at(14, 0));
    const f = buildFlow(acts, plan, events, D, D, at(14, 0), { hideDone: true });
    expect(f.rows.filter((r) => r.kind !== 'gap' && r.kind !== 'now').map((r) => r.key)).toEqual(['a:3', 'a:4', 'e:g:c', 'e:g:d']);
    expect(f.gone.map((r) => r.key)).toEqual(['e:g:a', 'a:1', 'e:g:b', 'a:2']);
    expect([f.total, f.done]).toEqual([off.total, off.done]);
    expect(f.allDay.map((e) => e.id)).toEqual(['g:e']);
  });
  test('on: free time that ended before now goes too', () => {
    const f = buildFlow(acts, plan, events, D, D, at(14, 0), { hideDone: true });
    const gaps = f.rows.filter((r) => r.kind === 'gap');
    expect(gaps.map((g) => (g.kind === 'gap' ? g.minutes : 0))).toEqual([150]);   // 14:30 → 17:00
  });
  test('on, a past day: every timed event goes; a future day keeps them', () => {
    const past = buildFlow([], { date: '2026-12-13' }, events, '2026-12-13', D, at(9, 0), { hideDone: true });
    expect(past.rows.filter((r) => r.kind === 'event')).toEqual([]);
    expect(past.gone.length).toBe(4);
    const fut = buildFlow([], { date: '2026-12-15' }, events, '2026-12-15', D, at(23, 0), { hideDone: true });
    expect(fut.rows.filter((r) => r.kind === 'event').length).toBe(4);
    expect(fut.gone).toEqual([]);
  });
});

describe('moving with the fold on', () => {
  const all = ['a:1', 'a:2', 'a:3', 'a:4', 'a:5'];
  const shown = ['a:2', 'a:3', 'a:5'];     // 1 and 4 are done and folded
  test('a drop keeps the hidden ones in their places', () => {
    expect(dropOrder(all, ['a:5', 'a:2', 'a:3'], 'a:5', [])).toEqual(['a:1', 'a:5', 'a:2', 'a:4', 'a:3']);
  });
  test('a step moves past what is out of sight', () => {
    const keys = flowStepKeys(all, shown, 'a:5');
    expect(keys).toBe(shown);
    expect(mergeSubsetOrder(all, moveFlowItem(keys, 'a:5', -1) as string[])).toEqual(['a:1', 'a:2', 'a:5', 'a:4', 'a:3']);
    expect(flowStepKeys(all, shown, 'a:4')).toBe(all);   // a folded row steps as before
  });
});

describe('a ticked event (doneEvents)', () => {
  const acts = [A('3'), A('4')];
  const events = calEvents([
    { id: 'g:b', title: 'Lunch', start: '12:00', end: '13:00' },
    { id: 'g:d', title: 'Dentist', start: '17:00', end: '17:30' },
  ]);
  const plan: Plan = { date: D, doneEvents: ['g:d'] };
  test('shows done on the line, and the count stays Actions and training', () => {
    const f = buildFlow(acts, plan, events, D, D, at(9, 0));
    const rows = f.rows.filter((r) => r.kind === 'event');
    expect(rows.map((r) => (r.kind === 'event' ? [r.e.id, r.done] : null))).toEqual([['g:b', false], ['g:d', true]]);
    expect([f.total, f.done]).toEqual([2, 0]);
  });
  test('with Hide done and past on it goes to the fold, still ticked', () => {
    const f = buildFlow(acts, plan, events, D, D, at(9, 0), { hideDone: true });
    expect(f.rows.filter((r) => r.kind === 'event').map((r) => r.key)).toEqual(['e:g:b']);
    expect(f.gone.map((r) => [r.key, r.done])).toEqual([['e:g:d', true]]);
  });
  test('it still takes its time', () => {
    const timed = [A('5', { time: '18:00', durationMin: 30 })];
    const off = buildFlow(timed, { date: D }, events, D, D, at(9, 0));
    const on = buildFlow(timed, plan, events, D, D, at(9, 0));
    const gaps = (f: typeof on) => f.rows.filter((r) => r.kind === 'gap').map((g) => (g.kind === 'gap' ? g.minutes : 0));
    expect(gaps(on)).toEqual(gaps(off));
  });
});
