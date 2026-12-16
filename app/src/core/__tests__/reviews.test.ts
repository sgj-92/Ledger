import type { Action, Plan } from '../types';
import type { Sess } from '../me';
import type { GoalCtx, GoalRec, WeekRec } from '../goals';
import type { Conv } from '../commsCentre';
import {
  approvedText, approvedWeek, closeQuarterWrites, closedQuarter, draftedQuarter, draftedWeek, evidenceNotes, evidenceTiles, fillFromDraft, longRangeLabel,
  measureLabel, measureWrites, nextQuarterPlan, openToggleText, outcomeMetaText, quarterGoalMeta, quarterSub, quarterSummary, reviewClaudeMessage, reviewEnd,
  reviewEvidence, reviewOutcomes, reviewSub, reviewText, seedFields, undecidedText, underReview,
} from '../reviews';

// 2026-12-14 is a Monday
const today = '2026-12-18', ws = '2026-12-14';
const g = (id: string, x: Partial<GoalRec>): GoalRec => ({ id, title: id, status: 'active', createdAt: id, ...x });
const goals: GoalRec[] = [
  g('y1', { title: 'Revenue', horizon: 'year', period: '2026', area: 'business', measure: { kind: 'number', unit: '£', start: 0, target: 1000 }, values: [{ date: '2026-12-01', value: 400 }] }),
  g('q1', { title: 'Ten clients', horizon: 'quarter', period: '2026-Q4', parentId: 'y1', measure: { kind: 'number', unit: 'clients', start: 4, target: 10 } }),
  g('y2', { title: 'Fitness', horizon: 'year', period: '2026', area: 'personal' }),
  g('q2', { title: 'Train', horizon: 'quarter', period: '2026-Q4', area: 'personal', parentId: 'y2', carriedFrom: null }),
  g('n1', { title: 'Next one', horizon: 'quarter', period: '2027-Q1', area: 'business', parentId: 'y1' }),
];
const a = (id: string, x: Partial<Action>): Action => ({ id, title: id, date: ws, status: 'planned', category: 'work', ...x } as Action);
const actions: Action[] = [
  a('a1', { status: 'completed', priorityId: 'q1', outcomeId: 'o1' }),
  a('a2', { date: '2026-12-16', outcomeId: 'o1' }),
  a('a3', { date: '2026-12-17', originalDate: '2026-12-01' }),
  a('a4', { date: '2026-12-19' }), // Saturday: outside the business week
  a('a5', { category: 'roadblock' }),
  a('a6', { category: 'training', status: 'completed', date: '2026-12-15' }),
  a('a7', { date: '2026-10-05', status: 'completed', priorityId: 'q1' }),
];
const sessions: Sess[] = [
  { id: 's1', type: 'padel', date: '2026-12-14' }, { id: 's2', type: 'resistance', date: '2026-12-14' }, { id: 's3', type: 'yoga', date: '2026-12-16' },
  { id: 'w1', type: 'weight', date: '2026-12-15', weightKg: 84.2 }, { id: 'w2', type: 'weight', date: '2026-12-17', weightKg: 83.9 },
  { id: 'n1', type: 'nutrition', date: '2026-12-15', foodDiary: 'eggs' }, { id: 'n2', type: 'nutrition', date: '2026-12-16' },
];
const weeks: Record<string, WeekRec> = {
  [ws]: { id: ws, outcomes: [{ id: 'o1', text: 'Sign Henderson', order: 1, goalId: 'q1', result: 'partly' }, { id: 'o2', text: 'Padel twice', order: 2, area: 'personal' }] as never },
  '2026-10-05': { id: '2026-10-05', outcomes: [{ id: 'o3', text: 'Old', order: 1, goalId: 'q1', result: 'done' }] as never, reviews: { business: { at: '2026-10-09T15:00:00Z' } } },
};
const ctx: GoalCtx = { goals, actions, sessions, weeks, targetWeightKg: null, today, so: 'monday' };

test('the business week ends on Friday, the personal one on the seventh day', () => {
  expect(reviewEnd(ws, 'business')).toBe('2026-12-18');
  expect(reviewEnd(ws, 'personal')).toBe('2026-12-20');
  expect(reviewEnd('2026-12-13', 'business')).toBe('2026-12-18'); // a Sunday start
  expect(reviewSub('business', ws)).toBe('Business · 14 – 18 December 2026');
  expect(longRangeLabel('2026-12-28', '2027-01-03')).toBe('28 December 2026 – 3 January 2027');
  expect(longRangeLabel('2026-09-28', '2026-10-04')).toBe('28 September – 4 October 2026');
});

test('fields: saved, else draft; a later draft fills only the empty ones; trimmed to 2000', () => {
  const f = seedFields({ at: 'x', summary: 'Saved' }, { wins: 'Draft win', summary: 'Draft' });
  expect(f).toEqual({ summary: 'Saved', wins: 'Draft win', misses: '', patterns: '', next: '' });
  expect(fillFromDraft({ ...f, misses: '  ' }, { summary: 'New', misses: 'Late' })).toMatchObject({ summary: 'Saved', misses: 'Late' });
  expect(reviewText({ summary: '  hi  ', wins: 'x'.repeat(2100) })).toMatchObject({ summary: 'hi', misses: '' });
  expect(reviewText({ wins: 'x'.repeat(2100) }).wins).toHaveLength(2000);
});

test('the business evidence: tiles, notes and what is still open', () => {
  const convs = [
    { id: 'c1', attentionState: 'needs_me', category: 'business' }, { id: 'c2', attentionState: 'waiting_on_person', nextFollowUpAt: today },
    { id: 'c3', attentionState: 'waiting_on_person', category: 'personal' }, { id: 'c4', attentionState: 'closed' },
  ] as Conv[];
  const ev = reviewEvidence(ctx, ws, 'business', { plans: {}, convs, matters: [] });
  expect(ev.acts.map((x) => x.id)).toEqual(['a1', 'a2', 'a3']);
  expect(ev.open.map((x) => x.id)).toEqual(['a2', 'a3']);
  expect(ev.carried.map((x) => x.id)).toEqual(['a3']);
  expect(ev.comms).toEqual({ needs: 1, waiting: 1, due: 1 });
  expect(evidenceTiles(ctx, ev, 'business')).toEqual([
    { n: '1', of: 3, l: 'Actions done' }, { n: '2', of: 3, l: 'moved a goal' }, { n: '1', of: null, l: 'waiting on others · 1 need you' },
  ]);
  expect(evidenceNotes(ctx, ev, ws, 'business', 1)).toEqual(['Every goal has time this week', '1 follow-up due']);
  expect(openToggleText(ev)).toBe('2 still open · 1 from earlier weeks');
  const none = reviewEvidence({ ...ctx, actions: [] }, ws, 'business', { plans: {}, convs: [], matters: [] });
  expect(evidenceTiles(ctx, none, 'business').slice(0, 2)).toEqual([{ n: '–', of: null, l: 'Actions done' }, { n: '–', of: null, l: 'moved a goal' }]);
});

test('the personal evidence: training days, Morning Primes, food and weight', () => {
  const plans = {
    '2026-12-14': { date: '2026-12-14', morningPrime: { completedAt: 'x' } },
    '2026-12-15': { date: '2026-12-15', morningPrime: { completedAt: 'x', skippedDay: true } },
    '2026-12-16': { date: '2026-12-16', morningPrime: { completedAt: 'x' } },
  } as unknown as Record<string, Plan>;
  const ev = reviewEvidence(ctx, ws, 'personal', { plans, convs: [], matters: [] });
  expect(ev.trainingDays).toBe(2);
  expect(ev.prime).toEqual({ done: 2, days: 5 });
  expect(ev.weight).toEqual({ first: 84.2, last: 83.9, n: 2 });
  expect(evidenceTiles(ctx, ev, 'personal')).toEqual([
    { n: '1', of: 1, l: 'Actions done' }, { n: '2', of: null, l: 'training days' }, { n: '2', of: 5, l: 'Morning Primes' },
  ]);
  expect(evidenceNotes(ctx, ev, ws, 'personal', 0)).toEqual(['No time yet: Train', 'No outcomes were set', 'Food logged on 1 day', 'Weight 84.2 → 83.9kg']);
});

test('outcomes by area, with their goal and Actions', () => {
  expect(reviewOutcomes(ctx, weeks[ws], 'business').map((o) => o.id)).toEqual(['o1']);
  expect(reviewOutcomes(ctx, weeks[ws], 'personal').map((o) => o.id)).toEqual(['o2']);
  expect(outcomeMetaText(ctx, weeks[ws].outcomes![0])).toBe('Ten clients · 2 actions, 1 done');
  expect(outcomeMetaText(ctx, weeks[ws].outcomes![1])).toBe('');
});

test('measures: today’s value replaces today’s, noted Weekly review, built on the goal', () => {
  expect(measureLabel(goals[0])).toBe('Revenue · last £400');
  expect(measureLabel(goals[1])).toBe('Ten clients · target 10 clients');
  const w = measureWrites(goals, { y1: '450', q1: '', zz: '3', y2: 'abc' }, today);
  expect(w).toHaveLength(1);
  expect(w[0]).toMatchObject({ id: 'y1', title: 'Revenue', area: 'business' });
  expect(w[0].values).toEqual([{ date: '2026-12-01', value: 400 }, { date: today, value: 450, note: 'Weekly review' }]);
});

test('approving builds on a deep copy of the stored week and clears the draft', () => {
  const stored = { outcomes: [{ id: 'o1' }], reviewDrafts: { business: { summary: 'd' }, personal: { wins: 'p' } }, createdAt: 'c0', other: 1 };
  const text = { summary: 'Good', wins: '', misses: '', patterns: '', next: '' };
  const r = approvedWeek(stored as never, 'business', text, 2, 'T1');
  expect(r).toMatchObject({ outcomes: [{ id: 'o1' }], other: 1, createdAt: 'c0', updatedAt: 'T1', reviewDrafts: { personal: { wins: 'p' } } });
  expect(r.reviews!.business).toEqual({ ...text, at: 'T1', editedAt: null, measuresUpdated: 2 });
  expect(stored.reviewDrafts.business).toEqual({ summary: 'd' });
  const again = approvedWeek(r, 'business', { ...text, summary: 'Better' }, 1, 'T2');
  expect(again.reviews!.business).toMatchObject({ summary: 'Better', at: 'T1', editedAt: 'T2', measuresUpdated: 3 });
  const d = draftedWeek(null, 'personal', text, 'T3');
  expect(d).toMatchObject({ createdAt: 'T3', updatedAt: 'T3', reviewDrafts: { personal: { ...text, savedAt: 'T3' } } });
  expect(approvedText('2026-12-15T12:00:00Z')).toBe('Approved Tue 15 Dec. You can still edit it.');
});

test('Draft with Claude asks in the web’s words', () => {
  expect(reviewClaudeMessage('personal', ws)).toBe('Draft my sunday review (personal) for the week starting 2026-12-14. Read the week and my personal goals, then propose the review draft, a result for any outcome still open, next week’s personal outcomes, and what to do with stale Actions.');
});

test('the quarter: what it decides, its counts and each goal’s line', () => {
  expect(underReview(ctx, '2026-Q4').map((p) => p.id)).toEqual(['q1', 'q2', 'y1', 'y2']);
  expect(underReview(ctx, '2026-Q3')).toEqual([]);
  expect(quarterSub('2026-Q4', today)).toBe('Q4 · Oct–Dec 2026. Close out the quarter’s goals, then set the next one’s.');
  expect(quarterSummary(ctx, '2026-Q4')).toEqual([
    { text: 'Outcomes: 1 of 3 done' }, { text: 'Friday reviews 1 of 12 · Sunday reviews 0 of 12' }, { text: '2 of 3 Actions done moved a goal' },
  ]);
  expect(quarterGoalMeta(ctx, goals[1], '2026-Q4')).toBe('Target 10 clients · no value entered yet · 2 outcomes, 1 done · 2 Actions done for it');
  expect(quarterGoalMeta(ctx, goals[3], '2026-Q4')).toBe('No Actions done for it');
  expect(undecidedText(1)).toBe('1 goal not decided yet: it stays as it is.');
  expect(undecidedText(3)).toBe('3 goals not decided yet: they stay as they are.');
});

test('next quarter: year goals carried in Q4, set and carrying goals under them', () => {
  const plan = nextQuarterPlan(ctx, '2026-Q4', { q1: 'carried', y1: 'carried', y2: 'achieved' }, false);
  expect(plan[0].groups).toEqual([
    { year: goals[0], rows: [{ title: 'Next one', tag: '' }, { title: 'Ten clients', tag: 'Carrying over' }], add: true },
    { year: null, rows: [], add: false },
  ]);
  expect(plan[1].groups).toEqual([{ year: null, rows: [], add: true }]);
});

test('closing the quarter: carried goals move on, the rest close; the record keeps earlier ones', () => {
  const w = closeQuarterWrites(ctx, '2026-Q4', { q1: 'carried', y1: 'carried', q2: 'dropped' }, 'T9');
  expect(w.list).toEqual([
    { id: 'q1', title: 'Ten clients', horizon: 'quarter', area: 'business', result: 'carried' },
    { id: 'q2', title: 'Train', horizon: 'quarter', area: 'personal', result: 'dropped' },
    { id: 'y1', title: 'Revenue', horizon: 'year', area: 'business', result: 'carried' },
  ]);
  expect(w.goals[0]).toMatchObject({ id: 'q1', period: '2027-Q1', carriedFrom: ['2026-Q4'], status: 'active', parentId: 'y1' });
  expect(w.goals[1]).toMatchObject({ id: 'q2', status: 'dropped', closedAt: 'T9' });
  expect(w.goals[2]).toMatchObject({ id: 'y1', period: '2027', carriedFrom: ['2026'] });
  const rec = closedQuarter({ goals: [{ id: 'q1', result: 'achieved' }, { id: 'old', result: 'dropped' }], draft: { results: {} }, createdAt: 'c' }, w.list, ' Lessons ', 'T9');
  expect(rec.goals!.map((x) => x.id)).toEqual(['old', 'q1', 'q2', 'y1']);
  expect(rec).toMatchObject({ at: 'T9', notes: 'Lessons', createdAt: 'c', updatedAt: 'T9' });
  expect(rec.draft).toBeUndefined();
  expect(draftedQuarter(null, { q1: 'carried' }, 'n', 'T1')).toEqual({ draft: { results: { q1: 'carried' }, notes: 'n', savedAt: 'T1' }, updatedAt: 'T1', createdAt: 'T1' });
});
