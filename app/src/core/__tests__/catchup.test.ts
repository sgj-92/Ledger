import {
  actionsLine, addPrompt, candidateExposures, catchUpSnapshot, closePatch, computeCatchUpDates, cuListActs, dayMisses, dayMissesSentence, dayReviewedAt,
  exposureLabel, laterPatch, liveNutrition, liveTraining, mergeDayRecord, plannedSeed, reviewDayWord, reviewMoveTarget, shortDayLabel, skipPatch,
} from '../catchup';
import type { Action, Plan } from '../types';
import type { Sess } from '../me';

const today = '2026-12-15';  // a Tuesday
const a = (id: string, x: Partial<Action>): Action => ({ id, title: id, date: '2026-12-14', status: 'planned', category: 'work', ...x } as Action);
const s = (id: string, x: Partial<Sess>): Sess => ({ id, type: 'padel', date: '2026-12-14', ...x });
const now = '2026-12-15T08:00:00.000Z';

test('labels and where a review moves things', () => {
  expect(shortDayLabel('2026-12-14')).toBe('Mon 14 Dec');
  expect(reviewMoveTarget('2026-12-10', today)).toBe(today);           // never into the past
  expect(reviewMoveTarget(today, today)).toBe('2026-12-16');
  expect(reviewDayWord(today, today)).toBe('today');
  expect(reviewDayWord('2026-12-16', today)).toBe('tomorrow');
  expect(reviewDayWord('2026-12-18', today)).toBe('Fri 18 Dec');
});

test('the days still to close: a plan or an Action, and not reviewed', () => {
  const plans = { '2026-12-14': { date: '2026-12-14' } as Plan, '2026-12-12': { date: '2026-12-12' } as Plan, '2026-12-11': { date: '2026-12-11' } as Plan };
  const acts = [a('x', { date: '2026-12-13' }), a('old', { date: '2026-12-01' })];
  const recs = {
    '2026-12-12': { status: 'completed' },                         // closed
    '2026-12-11': { status: 'partial', draft: true },              // finish later: still open
    '2026-12-13': { windDown: { completedAt: now } },              // closed in the evening
  };
  expect(computeCatchUpDates(today, plans, acts, recs)).toEqual(['2026-12-11', '2026-12-14']);
});

test('reviewed: a draft is not a review', () => {
  expect(dayReviewedAt({ status: 'partial', draft: true })).toBeNull();
  expect(dayReviewedAt({ status: 'partial', closedAt: now })).toBe(now);
  expect(dayReviewedAt({ status: 'partial' })).toBe('yes');
  expect(dayReviewedAt({ caughtUpAt: now, status: 'unknown' })).toBe(now);
});

test('the snapshot: Actions, training, nutrition and an exposure', () => {
  const plan = { date: '2026-12-14', trainingTypes: ['padel', 'yoga', 'cardio'], trainingDetails: { cardio: { completed: true }, yoga: { durationMin: 30 } } } as Plan;
  const acts = [
    a('done', { status: 'completed' }), a('open', {}), a('wait', { execState: 'waiting', statusContext: 'Tom' }),
    a('nd', { status: 'not_done' }), a('rb', { category: 'roadblock' }), a('other', { date: '2026-12-13' }),
  ];
  const sessions = [
    s('p', { type: 'padel' }),
    s('n', { type: 'nutrition', foodDiary: 'eggs', glutenExposure: true, glutenSource: 'soy sauce' }),
    s('sym', { type: 'symptom', date: '2026-12-15' }),
  ];
  const snap = catchUpSnapshot('2026-12-14', { notes: 'ok', trainingState: 'none' }, plan, acts, sessions);
  expect(snap.actionsTotal).toBe(4);
  expect(snap.actionsCompleted).toBe(1);
  expect(snap.actionsOpen).toBe(2);
  expect(snap.actionsWaiting).toBe(1);
  expect(cuListActs(snap.actions).map((c) => c.id)).toEqual(['open', 'wait', 'nd', 'done']);
  expect(actionsLine(snap).text).toBe('1 of 4 completed · 1 waiting · 1 still open');
  expect(snap.trainingState).toBe('logged');
  expect(snap.plannedOpen).toEqual(['yoga']);
  expect(snap.nutritionState).toBe('in_progress');
  expect(exposureLabel(snap.exposure)).toBe('soy sauce');
  expect(snap.symptomsNextDay.map((x) => x.id)).toEqual(['sym']);
  expect(snap.notes).toBe('ok');
  expect(liveTraining(snap, null)).toBe('logged');
  expect(liveNutrition(snap, 'unknown')).toBe('in_progress');
  expect(liveNutrition(snap, 'closed')).toBe('closed');
});

test('a rest day and nothing logged', () => {
  const snap = catchUpSnapshot('2026-12-14', null, { date: '2026-12-14', restDay: true, trainingTypes: ['padel'] } as Plan, [], []);
  expect(snap.trainingState).toBe('none');
  expect(snap.plannedOpen).toEqual([]);
  expect(snap.nutritionState).toBe('unknown');
  expect(actionsLine(snap).text).toBe('No actions recorded for this day');
  const all = catchUpSnapshot('2026-12-14', null, null, [a('d', { status: 'completed' })], []);
  expect(actionsLine(all)).toEqual({ resolved: true, text: 'All 1 reviewed · 1 completed' });
});

test('what the review writes, on top of the day record', () => {
  const snap = catchUpSnapshot('2026-12-14', { closedAt: '2026-12-14T22:00:00Z', windDown: { x: 1 } }, null, [a('d', { status: 'completed' })], [s('t', {})]);
  const ans = { status: null, notes: 'n', trainingState: 'logged', nutritionState: null };
  expect(laterPatch(ans, snap)).toMatchObject({ draft: true, actionsCompleted: 1, actionsTotal: 1, trainingSessionIds: ['t'], nutritionSessionId: null });
  const c = closePatch(ans, snap, now);
  expect(c).toMatchObject({ status: 'unknown', draft: false, caughtUpAt: now, closedAt: '2026-12-14T22:00:00Z' });
  const merged = mergeDayRecord({ date: 'x', windDown: { y: 2 }, lifeContextNone: true }, c, now);
  expect(merged.windDown).toEqual({ y: 2 });            // built on the stored record
  expect(merged.lifeContextNone).toBe(true);
  expect(merged.date).toBeUndefined();
  expect(merged.updatedAt).toBe(now);
  expect(skipPatch({ status: 'partial' }, {}, now)).toMatchObject({ status: 'partial', skippedAt: now, caughtUpAt: now, closedAt: now, draft: false });
  expect(skipPatch(null, { status: 'disrupted' }, now).status).toBe('disrupted');
  expect(skipPatch(null, {}, now).status).toBe('unknown');
});

test('a planned session’s seed, the journal and the day’s facts', () => {
  expect(plannedSeed({ yoga: { durationMin: 30, completed: false, sessionId: 'q', id: 'z' } }, 'yoga', '2026-12-14'))
    .toEqual({ durationMin: 30, type: 'yoga', date: '2026-12-14', notes: '', activityTime: '' });
  expect(addPrompt('', 'Went well:')).toBe('Went well: ');
  expect(addPrompt('Calm day  \n', 'Tomorrow:')).toBe('Calm day\nTomorrow: ');
  const plan = { date: '2026-12-14', trainingTypes: ['padel'] } as Plan;
  const ms = dayMisses('2026-12-14', plan, [], [a('x', {}), a('y', {})]);
  expect(dayMissesSentence(ms)).toBe('Training and two Actions weren’t completed.');
  expect(dayMissesSentence(dayMisses('2026-12-14', plan, [], []))).toBe('Training wasn’t completed.');
  expect(dayMissesSentence(dayMisses('2026-12-14', null, [], [a('x', {})]))).toBe('One Action wasn’t completed.');
});

test('exposures a symptom could relate to: the three days before, most recent first', () => {
  const list = [
    s('e1', { type: 'nutrition', glutenExposure: true, date: '2026-12-10' }),
    s('e2', { type: 'nutrition', glutenExposure: true, date: '2026-12-13' }),
    s('e3', { type: 'nutrition', glutenExposure: true, date: '2026-12-15' }),
    s('n', { type: 'nutrition', date: '2026-12-14' }),
  ];
  expect(candidateExposures(list, '2026-12-14').map((x) => x.id)).toEqual(['e2']);
  expect(candidateExposures(list, '2026-12-15').map((x) => x.id)).toEqual(['e3', 'e2']);
  expect(exposureLabel(s('q', {}))).toBe('Suspected exposure');
});
