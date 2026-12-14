import { calLine, daySummary, outcomeGroups, outcomeMeta, outcomesWith, outcomesWithout, relativeWeekLabel, weekDays, weekOutcomes, weekRangeLabel } from '../plan';
import type { Action, Plan } from '../types';

const A = (o: Partial<Action>): Action => ({ id: Math.random().toString(36), title: 't', date: '2026-12-14', status: 'planned', ...o } as Action);

describe('the week', () => {
  test('labels', () => {
    expect(relativeWeekLabel('2026-12-14', '2026-12-16', 'monday')).toBe('This week');
    expect(relativeWeekLabel('2026-12-21', '2026-12-16', 'monday')).toBe('Next week');
    expect(relativeWeekLabel('2026-11-30', '2026-12-16', 'monday')).toBe('2 weeks ago');
    expect(relativeWeekLabel('2026-12-13', '2026-12-16', 'sunday')).toBe('This week');
    expect(weekRangeLabel('2026-12-14')).toBe('14 – 20 Dec');
    expect(weekRangeLabel('2026-12-28')).toBe('28 Dec – 3 Jan');
    expect(weekDays('2026-12-28')[6]).toBe('2027-01-03');
  });
});

describe('a day row', () => {
  test('actions first, by category, with training and meals', () => {
    const plan = { date: '2026-12-14', trainingTypes: ['padel'], trainingDetails: { padel: { durationMin: 90 } }, meals: ['Oats'], roadblocks: 'Travel' } as unknown as Plan;
    const s = daySummary(plan, [A({ category: 'personal', isKeyTask: true }), A({ category: 'work' }), A({ category: 'roadblock' })], '2026-12-14');
    expect(s.title).toBe('2 actions · 1 key');
    expect(s.sub).toBe('Work · Personal · Padel 90 min · 1 meal');
    expect(s.constraint).toBe(true);
  });
  test('no actions', () => {
    expect(daySummary({ date: 'x', restDay: true } as Plan, [], 'x')).toMatchObject({ title: 'Rest day', sub: 'Recovery' });
    expect(daySummary({ date: 'x', trainingTypes: ['cardio'], fasting: true } as unknown as Plan, [], 'x')).toMatchObject({ title: 'Cardio', sub: 'Fasting' });
    expect(daySummary(null, [], 'x')).toMatchObject({ title: 'Nothing planned', empty: true, constraint: false });
  });
  test('the calendar line', () => {
    expect(calLine([{ title: 'Holiday', allDay: true }, { title: 'Standup', start: '09:30' }, { title: 'Lunch', start: '12:00' }])).toBe('09:30 Standup · +2 more');
    expect(calLine([])).toBe('');
  });
});

describe('outcomes', () => {
  const goals = [{ id: 'g1', title: 'Grow S&J', area: 'business' }, { id: 'q1', title: 'Q1 pipeline', horizon: 'quarter', parentId: 'g1' }];
  const week = { outcomes: [{ id: 'b', text: 'Second', order: 2, goalId: 'q1' }, { id: 'a', text: 'First', order: 1, area: 'personal' }, { id: 'x', text: '' }] };
  test('sorted, grouped by area through the parent goal', () => {
    const outs = weekOutcomes(week);
    expect(outs.map((o) => o.id)).toEqual(['a', 'b']);
    const g = outcomeGroups(outs, goals);
    expect(g.map((x) => x.label)).toEqual(['Business', 'Personal']);
    expect(outcomeMeta(outs[1], goals, [A({ outcomeId: 'b', status: 'completed' }), A({ outcomeId: 'b' })])).toBe('Q1 pipeline · 2 actions, 1 done');
  });
  test('saving builds on the stored one; new ones go last', () => {
    const outs = weekOutcomes(week);
    const edited = outcomesWith(outs, { id: 'a', text: 'First!', result: 'done' });
    expect(edited.find((o) => o.id === 'a')).toMatchObject({ text: 'First!', result: 'done', order: 1, area: 'personal' });
    const added = outcomesWith(outs, { id: 'n', text: 'New' });
    expect(added[2]).toMatchObject({ id: 'n', order: 3, result: null });
    expect(outcomesWithout(outs, 'a').map((o) => o.id)).toEqual(['b']);
  });
});
