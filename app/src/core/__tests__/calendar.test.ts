import type { Action, Plan } from '../types';
import type { Sess } from '../me';
import { trainingTarget } from '../me';
import {
  CAL_FILTERS, calFilterDot, calFilterLabel, calSummary, cellFor, focusWeek, monthGrid, needsReview, outcomeOf, plannedOf, targetStat, tintOf, whenMonth, whenWeek,
} from '../calendar';

const today = '2026-12-15'; // a Tuesday
const s = (id: string, type: string, date: string, x: Record<string, unknown> = {}): Sess => ({ id, type, date, ...x });
const a = (id: string, x: Partial<Action>): Action => ({ id, title: 'T ' + id, date: today, status: 'planned', ...x });

describe('filters', () => {
  it('lists the ten in order, with dots only for single kinds', () => {
    expect(CAL_FILTERS.map((f) => f.key)).toEqual(['all', 'training', 'padel', 'resistance', 'hiit', 'cardio', 'yoga', 'weight', 'nutrition', 'steps']);
    expect(calFilterLabel('yoga')).toBe('Mobility');
    expect(calFilterDot('all')).toBeNull();
    expect(calFilterDot('training')).toBeNull();
    expect(calFilterDot('padel')).toBe('#c07a4e');
  });
});

describe('monthGrid', () => {
  it('puts blanks before the 1st by the week start and pads reads to whole weeks', () => {
    const mon = monthGrid(2026, 11, 'monday'); // 1 Dec 2026 is a Tuesday
    expect(mon.blanks).toBe(1);
    expect(mon.days.length).toBe(31);
    expect(mon.days[0]).toBe('2026-12-01');
    expect(mon.from).toBe('2026-11-30');
    expect(mon.to).toBe('2027-01-03');
    expect(monthGrid(2026, 11, 'sunday').blanks).toBe(2);
  });
});

describe('cellFor', () => {
  const base = {
    sessions: [s('1', 'yoga', '2026-12-10'), s('2', 'padel', '2026-12-10'), s('3', 'weight', '2026-12-10', { weightKg: 80 }), s('4', 'steps', '2026-12-10'), s('5', 'nutrition', '2026-12-10')],
    actions: [a('x', { date: '2026-12-10', category: 'roadblock' })],
    status: { '2026-12-10': { status: 'partial' }, '2026-12-11': { status: 'unknown' } },
    lifeContext: [{ id: 'l', startDate: '2026-12-09', endDate: '2026-12-10' }],
    filter: 'all', today, selected: null as string | null,
  };
  it('tints by the first type in the order, four dots, the action mark, the ring and the status', () => {
    const c = cellFor('2026-12-10', base);
    expect(c.tint).toBe('#c07a4e');
    expect(c.dots).toEqual(['yoga', 'padel', 'weight', 'steps']);
    expect(c.actionMark).toBe(true);
    expect(c.lc).toBe(true);
    expect(c.status).toBe('partial');
    expect(cellFor('2026-12-11', base).status).toBeNull();
  });
  it('narrows to the filter and drops the action mark; the context ring stays', () => {
    const c = cellFor('2026-12-10', { ...base, filter: 'weight' });
    expect(c.dots).toEqual(['weight']);
    expect(c.actionMark).toBe(false);
    expect(c.lc).toBe(true);
  });
  it('today wins over selected and status; the selected day is never tinted', () => {
    expect(cellFor(today, { ...base, selected: today }).selected).toBe(false);
    const sel = cellFor('2026-12-10', { ...base, selected: '2026-12-10' });
    expect(sel.selected).toBe(true);
    expect(sel.tint).toBeNull();
    expect(sel.status).toBeNull();
  });
  it('tintOf gives 13% alpha', () => { expect(tintOf('#c07a4e')).toBe('rgba(192,122,78,0.13)'); });
});

describe('summary', () => {
  const sessions = [
    s('a', 'padel', '2026-12-14'), s('b', 'hiit', '2026-12-14'), s('c', 'hiit', '2026-12-15'), s('d', 'hiit', '2026-12-02'),
    s('w', 'weight', '2026-12-03', { weightKg: 81 }), s('w2', 'weight', '2026-12-20', { weightKg: 80 }),
    s('st1', 'steps', '2026-12-01', { steps: 8000 }), s('st2', 'steps', '2026-12-02', { steps: 10001 }),
  ];
  it('focus week: the selected day, else today, else the month edge', () => {
    expect(focusWeek(2026, 11, null, today, 'monday').ws).toBe('2026-12-14');
    expect(focusWeek(2026, 11, '2026-12-02', today, 'monday').ws).toBe('2026-11-30');
    expect(focusWeek(2027, 0, null, today, 'monday').weekFuture).toBe(true);
    expect(focusWeek(2026, 10, null, today, 'monday').weekEnded).toBe(true);
  });
  it('when words', () => {
    expect(whenWeek('2026-12-14', today, 'monday')).toBe('this week');
    expect(whenWeek('2026-11-30', today, 'monday')).toBe('2 weeks ago');
    expect(whenMonth(2026, 11, today)).toBe('this month');
    expect(whenMonth(2026, 10, today)).toBe('in November');
  });
  it('All: training days against the day target, the month with none, and the link with no target', () => {
    const none = calSummary('all', 2026, 11, { sessions, target: trainingTarget(null), selected: null, today, so: 'monday' });
    expect(none.setTarget).toBe(true);
    expect(none.blocks[0]).toEqual({ value: '2', of: null, label: 'Training days this week', status: '', met: false });
    expect(none.blocks[1].label).toBe('Training days this month');
    expect(none.blocks[1].value).toBe('3');
    const t = calSummary('training', 2026, 11, { sessions, target: trainingTarget({ trainingTarget: { daysPerWeek: 4 } }), selected: null, today, so: 'monday' });
    expect(t.setTarget).toBe(false);
    expect(t.blocks[0]).toEqual({ value: '2', of: ' / 4', label: 'Training days this week', status: '2 to go', met: false });
  });
  it('One type: sessions against its own weekly and monthly targets', () => {
    const tgt = trainingTarget({ trainingTarget: { modalities: { hiit: { weeklyTarget: 1 } } } });
    const r = calSummary('hiit', 2026, 11, { sessions, target: tgt, selected: null, today, so: 'monday' });
    expect(r.blocks[0]).toEqual({ value: '2', of: ' / 1', label: 'HIIT this week', status: 'Target exceeded', met: true });
    expect(r.blocks[1].label).toBe('HIIT sessions this month');
    expect(r.blocks[1].value).toBe('3');
  });
  it('a future period shows the target only', () => {
    expect(targetStat({ count: 0, target: 3, noun: 'Training days', when: 'next week', future: true })).toEqual({ value: '3', of: null, label: 'Training days target next week', status: '', met: false });
    expect(targetStat({ count: 0, target: null, noun: 'Training days', when: 'next week', future: true }).value).toBe('—');
    expect(targetStat({ count: 1, target: 3, noun: 'X', when: 'last week', future: false, ended: true }).status).toBe('2 short');
  });
  it('Weight: days and weigh-ins up to today in this month', () => {
    const r = calSummary('weight', 2026, 11, { sessions, target: trainingTarget(null), selected: null, today, so: 'monday' });
    expect(r.blocks.map((b) => b.value + ' ' + b.label)).toEqual(['1 Weight day this month', '1 Weigh-ins']);
  });
  it('Steps: days logged and their average', () => {
    const r = calSummary('steps', 2026, 11, { sessions, target: trainingTarget(null), selected: null, today, so: 'monday' });
    expect(r.blocks.map((b) => b.value + ' ' + b.label)).toEqual(['2 Days with steps logged this month', '9,001 Average on those days']);
  });
});

describe('the day', () => {
  it('planned chips: rest day, or each type with its time, done when recorded', () => {
    expect(plannedOf(null, [])).toBeNull();
    expect(plannedOf({ date: today } as Plan, [])).toBeNull();
    expect(plannedOf({ date: today, restDay: true } as Plan, [])!.chips[0]).toMatchObject({ label: 'Rest day', outline: true });
    const p = plannedOf({ date: today, trainingTypes: ['padel', 'yoga'], trainingDetails: { padel: { activityTime: '18:30', durationMin: 90 } }, roadblocks: ' Late meeting ' } as Plan, [s('1', 'yoga', today)])!;
    expect(p.chips.map((c) => [c.label, c.done])).toEqual([['Padel · 18:30 · 90 min', false], ['Mobility', true]]);
    expect(p.roadblocks).toBe('Late meeting');
  });
  it('outcome text', () => {
    expect(outcomeOf(undefined)).toBeNull();
    expect(outcomeOf({ skippedAt: 'x', status: 'unknown' })).toEqual({ lead: 'Skipped in Catch-up', strong: '' });
    expect(outcomeOf({ status: 'partial' })).toEqual({ lead: 'Marked ', strong: 'Partially completed' });
    expect(outcomeOf({ closedAt: '2026-12-14T21:40:00' })).toEqual({ lead: 'Closed at ', strong: '21:40' });
  });
  it('review day: past only, while something is open or the day was never closed', () => {
    expect(needsReview(today, today, [], undefined)).toBe(false);
    expect(needsReview('2026-12-14', today, [], undefined)).toBe(true);
    expect(needsReview('2026-12-14', today, [], { status: 'completed' })).toBe(false);
    expect(needsReview('2026-12-14', today, [a('1', { date: '2026-12-14' })], { status: 'completed' })).toBe(true);
  });
});
