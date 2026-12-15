import type { Action } from '../types';
import type { Sess } from '../me';
import {
  GoalCtx, GoalRec, actionGoalIds, areaRows, effortCaption, fmtMeasure, goalEffortWeeks, goalFromForm, goalHistory, goalKicker, goalLastMovedLine,
  goalLineText, goalMovementText, goalQuarterResults, goalSignals, goalStatusPatch, goalTimeText, measureLine, prioritySignals, quarterDue,
  reviewExcerpt, reviewsDue, valuesWith, weekTargetGoals,
} from '../goals';

const today = '2026-12-15';  // Tuesday, Q4
const g = (id: string, x: Partial<GoalRec>): GoalRec => ({ id, title: 'Goal ' + id, area: 'business', horizon: 'year', period: '2026', status: 'active', createdAt: '2026-01-0' + id.length, ...x });
const a = (id: string, x: Partial<Action>): Action => ({ id, title: id, date: today, status: 'planned', ...x });
const goals: GoalRec[] = [
  g('y1', { title: '£60k revenue this year', measure: { kind: 'number', unit: '£', start: 0, target: 60000 }, values: [{ date: '2026-11-30', value: 40000 }, { date: '2026-12-14', value: 45500 }] }),
  g('q1', { horizon: 'quarter', period: '2026-Q4', parentId: 'y1', area: null, title: 'Five new retainer clients', evidenceType: 'actions' }),
  g('y2', { area: 'personal', title: 'Fitter', evidenceType: 'padel' }),
  g('y3', { area: 'personal', title: 'Read more', status: 'dropped' }),
  g('q2', { horizon: 'quarter', period: '2026-Q4', area: 'personal', parentId: 'gone', title: 'Loose one' }),
];
const actions: Action[] = [
  a('a1', { priorityId: 'q1', status: 'completed', date: '2026-12-14' }),
  a('a2', { outcomeId: 'o1' }),
  a('a3', { category: 'family' }),
  a('a4', { category: 'roadblock', priorityId: 'y2' }),
];
const sessions: Sess[] = [{ id: 's1', type: 'padel', date: '2026-12-13' }, { id: 's2', type: 'padel', date: '2026-11-02' }];
const weeks = {
  '2026-12-14': { id: '2026-12-14', outcomes: [{ id: 'o1', text: 'Sign Acme', goalId: 'q1', result: null }], reviews: {} },
  '2026-12-07': { id: '2026-12-07', outcomes: [], reviews: { personal: { at: '2026-12-13T18:00', summary: 'Good week.  Fitter every day.' } } },
};
const ctx: GoalCtx = { goals, actions, sessions, weeks, targetWeightKg: 85, today, so: 'monday' };

test('a number goal: the gap, the movement and the time left', () => {
  expect(fmtMeasure(60000, '£')).toBe('£60,000');
  expect(fmtMeasure(8, 'leads')).toBe('8 leads');
  expect(measureLine(goals[0])).toEqual({ text: '£45,500 of £60,000 · £14,500 to go' });
  expect(measureLine(g('x', { measure: { kind: 'number', target: 5 } }))).toEqual({ text: 'Target 5 · no value entered yet', quiet: true });
  expect(measureLine(g('x', { measure: { kind: 'number', start: 95, target: 85, unit: 'kg' }, values: [{ date: today, value: 84 }] }))!.text).toBe('84 kg of 85 kg · target reached');
  expect(goalMovementText(ctx, goals[0])).toBe('2026: £0 → £45,500');
  expect(goalTimeText(goals[0], today, true)).toBe('2 weeks left');
  expect(goalTimeText(goals[0], '2026-12-25', true)).toBe('7 days left');
  expect(goalTimeText(goals[1], today, true)).toBe('Week 11 of 13 · 2 weeks left');
  expect(goalTimeText(goals[0], today, false)).toBe('2 weeks left in 2026');
});

test('which Actions serve a goal: its own, its outcome’s, and the year goal above', () => {
  expect(actionGoalIds(ctx, actions[0])).toEqual(['q1', 'y1']);
  expect(actionGoalIds(ctx, actions[1])).toEqual(['q1', 'y1']);
  expect(actionGoalIds(ctx, actions[2])).toEqual([]);
});

test('signals per evidence', () => {
  expect(prioritySignals(ctx, goals[2])).toEqual([{ text: '1 session in the last 7 days · 1 this month' }]);
  expect(prioritySignals(ctx, goals[1])).toEqual([{ text: '1 linked action completed this month · 1 open' }]);
  expect(prioritySignals({ ...ctx, sessions: [] }, g('w', { evidenceType: 'weight' }))).toEqual([{ text: 'No weight logged yet', quiet: true }]);
  const lines = goalSignals(ctx, goals[1]);
  expect(lines[0].text).toBe('1 linked action completed this month · 1 open');
  expect(lines[2].text).toBe('This week: Sign Acme · Open');
  expect(goalLastMovedLine(ctx, goals[2]).text).toBe('Last time on it 2 days ago');
  expect(goalLastMovedLine(ctx, goals[3])).toEqual({ text: 'Nothing done for it yet', quiet: true });
});

test('the goals list: year goals with their 90-day goals, then the loose ones', () => {
  expect(areaRows(ctx, 'business').map((r) => r.g.id + (r.child ? '>' : ''))).toEqual(['y1', 'q1>']);
  expect(areaRows(ctx, 'personal').map((r) => r.g.id)).toEqual(['y2', 'q2']);
  expect(goalKicker(ctx, goals[1])).toBe('Q4 · Oct–Dec');
  expect(goalKicker(ctx, goals[3])).toBe('Dropped · Personal');
});

test('the goal line', () => {
  expect(weekTargetGoals(ctx, '2026-12-14').map((x) => x.id)).toEqual(['y2', 'q1', 'q2']);
  const line = goalLineText(ctx, '2026-12-14', null)!;
  expect(line.main).toBe('2 of 3 Actions this week move a goal');
  expect(line.idle).toBe('No time yet: Fitter, Loose one');
  expect(goalLineText(ctx, '2026-12-07', null)!.main).toBe('No Actions that week');
});

test('effort by week and its caption', () => {
  const wk = goalEffortWeeks(ctx, goals[2], 8);
  expect(wk.length).toBe(8);
  expect(wk[7]).toEqual({ ws: '2026-12-14', done: 0, recs: 0, open: 0 });
  expect(wk[6].recs).toBe(1);
  expect(effortCaption(ctx, goals[2], wk)).toBe('2 sessions in 8 weeks · none in 6 of them');
  expect(effortCaption(ctx, goals[1], goalEffortWeeks(ctx, goals[1], 8))).toBe('1 Action done for it in 8 weeks · none in 7 of them');
});

test('editing builds on the stored record; today’s value replaces today’s', () => {
  const ex = { ...goals[0], carriedFrom: '2026-Q3', extra: 'kept' } as GoalRec;
  const out = goalFromForm(ex, {
    title: '  £70k ', why: '', area: 'business', horizon: 'year', quarter: '2026-Q4', parentId: 'y9', measureKind: 'number', unit: '£', start: '0', target: '70,000', newValue: '46000', evidence: 'training',
  }, today, 'now');
  expect(out).toMatchObject({ title: '£70k', why: null, period: '2026', parentId: null, carriedFrom: '2026-Q3', createdAt: ex.createdAt, measure: { target: 70000 } });
  expect((out as Record<string, unknown>).extra).toBe('kept');
  expect((out as Record<string, unknown>).id).toBeUndefined();
  expect(out.values!.slice(-1)[0]).toEqual({ date: today, value: 46000, note: null });
  expect(valuesWith(goals[0], 1, '2026-12-14').length).toBe(2);
  expect(goalStatusPatch('achieved', 'T')).toEqual({ status: 'achieved', closedAt: 'T' });
  expect(goalStatusPatch('active', 'T')).toEqual({ status: 'active', closedAt: null });
});

test('history, quarter results and the reviews due', () => {
  expect(goalHistory(ctx, goals[0]).map((h) => h.ws)).toEqual(['2026-12-14']);
  expect(goalHistory(ctx, goals[2]).map((h) => [h.ws, h.revs.length])).toEqual([['2026-12-07', 1]]);
  expect(reviewExcerpt({ summary: 'Good week.  Fitter every day.' })).toBe('Good week. Fitter every day.');
  expect(goalQuarterResults([{ id: '2026-Q3', at: 'x', goals: [{ id: 'y1', result: 'carried' }] }, { id: '2026-Q2', goals: [{ id: 'y1', result: 'dropped' }] }], goals[0]))
    .toEqual([{ q: '2026-Q3', result: 'carried' }]);
  expect(reviewsDue(weeks, '2026-12-18', 15, 'monday')).toEqual([{ area: 'business', ws: '2026-12-14' }]);
  expect(reviewsDue(weeks, '2026-12-18', 14, 'monday')).toEqual([]);
  expect(reviewsDue(weeks, '2026-12-14', 9, 'monday')).toEqual([]);  // last week's personal review is approved
  expect(quarterDue(goals, [], '2026-12-26')).toBe('2026-Q4');
  expect(quarterDue(goals, [], today)).toBeNull();
  expect(quarterDue(goals, [], '2027-01-05')).toBe('2026-Q4');
});
