import type { Action } from '../types';
import type { Sess, LifeContext } from '../me';
import { trainingTarget } from '../me';
import {
  activeChallenge, calendarLinkText, challengeState, detailEntries, followThrough, freqRows, ftCounts, ftMovesOf, ftStuck, ftStuckLine, ftWeekTitle,
  isEmptyCard, last7, last7NutritionState, statCards, stepsDetail, stepsTile, weeklyBuckets, weightDetail,
} from '../progress';

const today = '2026-12-15'; // a Tuesday
const a = (id: string, x: Partial<Action>): Action => ({ id, title: 'T ' + id, date: today, status: 'planned', ...x });
const s = (id: string, type: string, date: string, x: Record<string, unknown> = {}): Sess => ({ id, type, date, ...x });

test('moves: the Action’s count, its history, or a different first date, whichever says more', () => {
  expect(ftMovesOf(a('x', {}), {})).toBe(0);
  expect(ftMovesOf(a('x', { originalDate: '2026-12-10' }), {})).toBe(1);
  expect(ftMovesOf(a('x', { moveCount: 2 }), { x: 4 })).toBe(4);
  expect(ftMovesOf(a('x', { moveCount: 5 }), { x: 4 })).toBe(5);
});

test('a week’s counts: done on the day, done later, let go, still open', () => {
  const list = [
    a('1', { status: 'completed' }), a('2', { status: 'completed', originalDate: '2026-12-14' }),
    a('3', { status: 'not_done' }), a('4', { status: 'disrupted' }), a('5', {}), a('6', { status: 'partial', moveCount: 1 }),
  ];
  expect(ftCounts(list, {})).toEqual({ planned: 6, onDay: 1, later: 1, moved: 2, open: 2, letGo: 2 });
});

test('follow-through: eight weeks, by first planned date, without roadblocks, Prime or sweep', () => {
  const list = [
    a('now', { originalDate: '2026-12-14', date: '2026-12-15' }),
    a('old', { originalDate: '2026-10-01' }),                      // before the window
    a('fut', { date: '2026-12-20', createdAt: '2026-12-20T09:00:00Z' }), // first planned after today
    a('rb', { category: 'roadblock' }), a('pr', { sourceType: 'prime' }), a('sw', { sourceType: 'sweep' }),
    a('nov', { date: '2026-11-02', status: 'completed' }),
  ];
  const w = followThrough(list, {}, today, 'monday');
  expect(w).toHaveLength(8);
  expect(w[7].ws).toBe('2026-12-14');
  expect(w[7].label).toBe('Now');
  expect(w[0].ws).toBe('2026-10-26');
  expect(w[0].label).toBe('26 Oct');
  expect(w[1].label).toBe('2 Nov');   // the month changes
  expect(w[2].label).toBe('9');
  expect(w[7].counts.planned).toBe(1);
  expect(w[1].counts.onDay).toBe(1);
  expect(w.reduce((n, x) => n + x.counts.planned, 0)).toBe(2);
  expect(ftWeekTitle(w[7].ws, w)).toBe('This week');
  expect(ftWeekTitle(w[1].ws, w)).toBe('Week of 2 Nov');
});

test('stuck: open, moved three times or more, most first', () => {
  const list = [a('a', { moveCount: 3, originalDate: '2026-11-20' }), a('b', { moveCount: 6 }), a('c', { moveCount: 9, status: 'completed' }), a('d', { moveCount: 2 })];
  const st = ftStuck(list, { d: 3 });
  expect(st.map((c) => c.id)).toEqual(['b', 'a', 'd']);
  expect(ftStuckLine(st[1], {}, today, (ds) => (ds === today ? 'Today' : ds))).toBe('Moved 3 times · first planned 20 Nov · now Today');
});

test('last 7 days: recorded training, planned and missed (explained by context), weight, nutrition', () => {
  const sessions = [
    s('1', 'padel', '2026-12-15'), s('2', 'yoga', '2026-12-15'), s('3', 'weight', '2026-12-14', { weightKg: 82 }),
    s('4', 'nutrition', '2026-12-13', { dayRating: 'good' }), s('5', 'nutrition', '2026-12-12', { foodDiary: 'eggs' }), s('6', 'nutrition', '2026-12-11', {}),
  ];
  const plans = { '2026-12-14': { trainingTypes: ['padel'] }, '2026-12-13': { trainingTypes: ['cardio'] }, '2026-12-12': { trainingTypes: ['cardio'], restDay: true } };
  const life: LifeContext[] = [{ id: 'l', category: 'illness', startDate: '2026-12-13', endDate: '2026-12-13', areas: ['training'] }];
  const d = last7(sessions, plans, life, today);
  expect(d.map((x) => x.ds)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
  expect(d[6].types).toEqual(['padel', 'yoga']);
  expect(d[6].training).toBe('done');
  expect(d[5].training).toBe('missed');
  expect(d[4].training).toBe('explained');
  expect(d[3].training).toBeNull();      // a rest day plans nothing
  expect(d[5].weight && d[5].weight.kg).toBe(82);
  expect(d[4].nutrition).toBe('on');
  expect(d[3].nutrition).toBe('partial');
  expect(d[2].nutrition).toBeNull();     // an empty container is no evidence
  expect(d[4].context).toHaveLength(1);
  expect(last7NutritionState([s('n', 'nutrition', today, { dayRating: 'off-track' })], today)).toBe('off');
});

test('training frequency: days against the weekly target, sessions per type', () => {
  const tgt = trainingTarget({ trainingTarget: { daysPerWeek: 3, modalities: { padel: { weeklyTarget: 1, monthlyTarget: 4 } } } });
  const sessions = [s('1', 'padel', '2026-12-14'), s('2', 'padel', '2026-12-14'), s('3', 'cardio', '2026-12-15'), s('4', 'cardio', '2026-12-02')];
  const w = freqRows(sessions, 'week', today, 'monday', tgt);
  expect(w.label).toBe('14 – 20 Dec');
  expect(w.rows[0]).toMatchObject({ label: 'Training days', count: 2, target: 3, status: '1 to go', met: false });
  expect(w.rows[1]).toMatchObject({ label: 'Padel', count: 2, target: 1, status: 'Target exceeded', met: true });
  const m = freqRows(sessions, 'month', today, 'monday', tgt);
  expect(m.label).toBe('December 2026');
  expect(m.rows[0].target).toBeNull();
  expect(m.rows[1]).toMatchObject({ count: 2, target: 4, status: '2 to go' });
  expect(freqRows(sessions, 'year', today, 'monday', tgt).rows[1].target).toBeNull();
});

test('cards: this month, the last 7 days, and "Nothing yet" when every number is empty', () => {
  const sessions = [
    s('1', 'padel', '2026-12-03', { result: 'win' }), s('2', 'padel', '2026-12-04', { result: 'loss', padelType: 'match' }), s('3', 'padel', '2026-12-05', { padelType: 'drill' }),
    s('4', 'resistance', '2026-12-14', { bodyweight: 81.5 }), s('5', 'resistance', '2026-11-01', { bodyweight: 85 }),
    s('6', 'cardio', '2026-12-10', { durationMin: 30 }), s('7', 'cardio', '2026-11-10', { durationMin: 30 }),
    s('8', 'symptom', '2026-12-09', { symptoms: ['Bloating', 'Fatigue'], possibleExposureId: 'x' }), s('9', 'symptom', '2026-12-10', { symptoms: ['Bloating'] }),
  ];
  const cards = statCards(sessions, today, { month: 2, all: 40 });
  const c = (t: string) => cards.find((x) => x.type === t)!;
  expect(c('padel').nums.map((n) => n.val)).toEqual([3, '50%']);
  expect(c('resistance').nums.map((n) => n.val)).toEqual([1, '81.5kg']);
  expect(c('cardio').nums.map((n) => n.val)).toEqual([1, 30]);
  expect(c('hiit').empty).toBe(true);
  expect(c('photo').nums.map((n) => n.val)).toEqual([2, 40]);
  expect(c('gluten').nums.map((n) => n.val)).toEqual([0, 2, 'Bloating', 1]);
  expect(c('weight').nums[0].val).toBe('81.5kg');
  expect(isEmptyCard([{ val: '—', lbl: '' }, { val: 0, lbl: '' }])).toBe(true);
});

test('detail: entries newest first, eight calendar weeks, the Calendar link', () => {
  const sessions = [s('1', 'hiit', '2026-12-01'), s('2', 'hiit', '2026-12-15'), s('3', 'padel', '2026-12-15'), s('4', 'nutrition', '2026-12-02', { glutenExposure: true })];
  expect(detailEntries(sessions, 'hiit').map((x) => x.id)).toEqual(['2', '1']);
  expect(detailEntries(sessions, 'training').map((x) => x.id).sort()).toEqual(['1', '2', '3']);
  expect(detailEntries(sessions, 'gluten').map((x) => x.id)).toEqual(['4']);
  const b = weeklyBuckets(detailEntries(sessions, 'hiit'), today, 'monday');
  expect(b).toHaveLength(8);
  expect(b[7]).toMatchObject({ ws: '2026-12-14', label: '14 Dec', count: 1 });
  expect(b[5].count).toBe(1);
  expect(calendarLinkText('weight')).toBe('View weigh-ins in Calendar →');
  expect(calendarLinkText('hiit')).toBe('View HIIT days in Calendar →');
  expect(calendarLinkText('gluten')).toBeNull();
});

test('weight detail: the trend on the 7-day average, the strip, recent first', () => {
  const sessions = [s('1', 'weight', '2026-12-01', { weightKg: 84 }), s('2', 'weight', '2026-12-08', { weightKg: 83 }), s('3', 'resistance', '2026-12-15', { bodyweight: 82 })];
  const w = weightDetail(sessions, 'month', today);
  expect(w.label).toBe('Last 30 days');
  expect(w.inWin).toHaveLength(3);
  expect(w.avgPts[0]).toEqual({ date: '2026-12-01', value: 84 });
  expect(w.trend).toBeCloseTo(-2);   // 82 on its own by the 15th
  expect(w.latest && w.latest.kg).toBe(82);
  expect(w.recent[0].rank).toBe(1);
  expect(w.nInAvg).toBe(1);
  expect(w.checkIn).toBeCloseTo(82 - 83);
  expect(weightDetail([], 'week', today).trend).toBeNull();
});

test('steps detail: days, weekly and monthly averages over logged days only', () => {
  const sessions = [s('1', 'steps', '2026-12-15', { steps: 9000 }), s('2', 'steps', '2026-12-13', { steps: 5000 }), s('3', 'steps', '2026-11-02', { steps: 4000 })];
  const w = stepsDetail(sessions, 'week', today, 'monday');
  expect(w.bars).toHaveLength(7);
  expect(w.bars[6]).toMatchObject({ label: 'T', value: 9000 });
  expect(w.bars[5].value).toBeNull();
  expect(w).toMatchObject({ avg: 7000, total: 14000, logged: 2, days: 7, kicker: 'Last 7 days' });
  expect(w.recent.map((r) => r.date)).toEqual(['2026-12-15', '2026-12-13']);
  const q = stepsDetail(sessions, 'quarter', today, 'monday');
  expect(q.bars).toHaveLength(13);
  expect(q.kicker).toBe('Last 3 months · weekly averages');
  expect(q.bars[12].value).toBe(9000);
  const y = stepsDetail(sessions, 'year', today, 'monday');
  expect(y.bars).toHaveLength(12);
  expect(y.bars[11]).toMatchObject({ label: 'D', value: 7000 });
  expect(y.bars[10].value).toBe(4000);
  expect(stepsTile(sessions, today)).toEqual({ today: '9,000', avg: '7,000' });
});

test('the challenge shown, and how far through it', () => {
  const list = [
    { id: 'p', status: 'active', startDate: '2026-10-01', endDate: '2026-11-01' },
    { id: 'n', status: 'active', startDate: '2026-12-20', endDate: '2027-01-20' },
    { id: 'r', status: 'active', startDate: '2026-12-01', endDate: '2026-12-31' },
    { id: 'x', status: 'done', startDate: '2026-12-01', endDate: '2026-12-31' },
  ];
  expect(activeChallenge(list, today)!.id).toBe('r');
  expect(activeChallenge(list.slice(0, 2), today)!.id).toBe('n');
  expect(activeChallenge(list.slice(0, 1), today)!.id).toBe('p');
  expect(challengeState(list[2], today)).toMatchObject({ phase: 'during', day: 15, total: 31, pct: 48, label: 'Day 15 of 31', range: '1 – 31 Dec 2026' });
  expect(challengeState(list[1], today)).toMatchObject({ phase: 'before', pct: 0, label: 'Starts in 5 days' });
  expect(challengeState(list[0], today)).toMatchObject({ phase: 'after', pct: 100, label: 'Ended' });
});
