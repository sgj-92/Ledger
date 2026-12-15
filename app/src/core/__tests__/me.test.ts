import {
  dailySteps, dailyWeights, dateRangeLabel, daysBetween, evidenceMatches, evidenceSupports, fmtSteps, hasNutritionEvidence, lcAreasLabel, lcCategoryLabel,
  lcSpanLabel, lifeContextFor, normalizeSession, periodRange, quarterEnd, quarterLabel, quarterOf, quarterStart, rollingDays, sessionDetailText, signedKg,
  stepsAverage, targetStatus, trainingDaysBetween, trainingTarget, weekStart, weekdayLetters, weightAvgOn, weightCheckIn, weightGap, Sess, LifeContext,
} from '../me';

const today = '2026-12-15';  // a Tuesday
const s = (id: string, x: Partial<Sess>): Sess => ({ id, type: 'padel', date: today, ...x });

test('weeks, rolling days and ranges', () => {
  expect(weekStart(today, 'monday')).toBe('2026-12-14');
  expect(weekStart(today, 'sunday')).toBe('2026-12-13');
  expect(weekdayLetters('monday').join('')).toBe('MTWTFSS');
  expect(rollingDays(3, today)).toEqual(['2026-12-13', '2026-12-14', today]);
  expect(daysBetween('2026-10-25', '2026-10-26')).toBe(1);  // across the clocks going back
  expect(dateRangeLabel('2026-12-14', '2026-12-20')).toBe('14 – 20 Dec');
  expect(dateRangeLabel('2026-09-28', '2026-10-04')).toBe('28 Sep – 4 Oct');
  expect(periodRange('quarter', today, 'monday')).toEqual({ start: '2026-10-01', end: '2026-12-31', label: 'Q4 2026 · Oct – Dec' });
  expect(periodRange('month', today, 'monday').label).toBe('December 2026');
});

test('quarters', () => {
  expect(quarterOf(today)).toBe('2026-Q4');
  expect(quarterStart('2026-Q2')).toBe('2026-04-01');
  expect(quarterEnd('2026-Q1')).toBe('2026-03-31');
  expect(quarterLabel('2026-Q4', today)).toBe('Q4 · Oct–Dec');
  expect(quarterLabel('2027-Q1', today)).toBe('Q1 · Jan–Mar 2027');
});

test('one weight a day: a weigh-in beats a Strength bodyweight; the average never interpolates', () => {
  const list = [
    s('a', { type: 'resistance', bodyweight: 90, date: '2026-12-14' }),
    s('b', { type: 'weight', weightKg: 89, date: '2026-12-14' }),
    s('c', { type: 'resistance', bodyweight: 88, date: '2026-12-15' }),
    s('d', { type: 'weight', weightKg: 91, date: '2026-12-07' }),
  ];
  const daily = dailyWeights(list);
  expect(daily.map((d) => [d.date, d.kg])).toEqual([['2026-12-07', 91], ['2026-12-14', 89], ['2026-12-15', 88]]);
  expect(weightAvgOn(today, daily)).toBe(88.5);
  expect(weightAvgOn('2026-12-01', daily)).toBeNull();
  expect(weightCheckIn(daily, today)).toBeCloseTo(-2.5);
  expect(signedKg(-2.46)).toBe('−2.5 kg');
  expect(signedKg(0.01)).toBe('±0.0 kg');
  expect(weightGap(88, 85)).toBe('3.0kg to go');
  expect(weightGap(84, 85)).toBe('1.0kg under');
  expect(weightGap(85.02, 85)).toBe('at target');
});

test('steps: the latest record per day, averaged over logged days only', () => {
  const list = [
    s('a', { type: 'steps', steps: 5000, date: today, updatedAt: '2026-12-15T08:00' }),
    s('b', { type: 'steps', steps: 9000, date: today, updatedAt: '2026-12-15T20:00' }),
    s('c', { type: 'steps', steps: 3000, date: '2026-12-13' }),
  ];
  const map = dailySteps(list);
  expect(map[today].id).toBe('b');
  expect(stepsAverage(map, today)).toBe(6000);
  expect(fmtSteps(12242)).toBe('12,242');
  expect(fmtSteps(null)).toBe('—');
});

test('evidence, legacy types and nutrition', () => {
  expect(normalizeSession({ type: 'running' })).toEqual({ type: 'cardio', cardioType: 'Running' });
  expect(normalizeSession({ type: 'gym' }).type).toBe('resistance');
  expect(evidenceMatches('training', s('a', { type: 'yoga' }))).toBe(true);
  expect(evidenceMatches('weight', s('a', { type: 'resistance' }))).toBe(false);
  expect(evidenceMatches('weight', s('a', { type: 'resistance', bodyweight: 80 }))).toBe(true);
  expect(evidenceSupports('training', 'hiit')).toBe(true);
  expect(evidenceSupports('padel', 'hiit')).toBe(false);
  expect(hasNutritionEvidence(s('n', { type: 'nutrition' }))).toBe(false);
  expect(hasNutritionEvidence(s('n', { type: 'nutrition', foodDiary: ' eggs ' }))).toBe(true);
});

test('training targets and their status', () => {
  const t = trainingTarget({ trainingTarget: { daysPerWeek: 9, types: ['padel', 'chess'], modalities: { padel: { weeklyTarget: 2, monthlyTarget: 0 } } } });
  expect(t.daysPerWeek).toBeNull();
  expect(t.types).toEqual(['padel']);
  expect(t.modalities.padel).toEqual({ weeklyTarget: 2, monthlyTarget: null });
  expect(trainingTarget(null).types.length).toBe(5);
  expect(targetStatus(3, 2, false)).toBe('Target exceeded');
  expect(targetStatus(2, 2, false)).toBe('Target met');
  expect(targetStatus(1, 3, false)).toBe('2 to go');
  expect(targetStatus(1, 3, true)).toBe('2 short');
  expect(targetStatus(1, null, true)).toBe('');
  const list = [s('a', { date: '2026-12-14' }), s('b', { type: 'yoga', date: '2026-12-14' }), s('c', { type: 'weight', date: today })];
  expect(trainingDaysBetween(list, '2026-12-14', '2026-12-20', t.types)).toBe(1);
});

test('life context covers its days, never the future', () => {
  const all: LifeContext[] = [
    { id: 'a', category: 'illness', startDate: '2026-12-10', areas: ['training'] },
    { id: 'b', category: 'other', label: 'Builders in', startDate: '2026-12-01', endDate: '2026-12-03' },
    { id: 'c', category: 'travel', startDate: '2026-12-12', status: 'resolved' },
  ];
  expect(lifeContextFor(all, '2026-12-12', today).map((r) => r.id)).toEqual(['a', 'c']);
  expect(lifeContextFor(all, '2026-12-16', today)).toEqual([]);
  expect(lifeContextFor(all, '2026-12-12', today, 'nutrition').map((r) => r.id)).toEqual(['c']);
  expect(lcCategoryLabel(all[1])).toBe('Builders in');
  expect(lcSpanLabel(all[0], today)).toBe('since 10 Dec');
  expect(lcSpanLabel(all[1], today)).toBe('1–3 Dec');
  expect(lcSpanLabel(all[2], today)).toBe('12 Dec');
  expect(lcAreasLabel(all[0])).toBe('Training');
  expect(lcAreasLabel(all[1])).toBe('General day');
});

test('a session in one line', () => {
  expect(sessionDetailText(s('p', { padelType: 'match', result: 'win', sets: [{ yourGames: 6, oppGames: 3 }], players: ['Kaz'] }))).toBe('Won · 6-3 · w/ Kaz');
  expect(sessionDetailText(s('c', { type: 'cardio', cardioType: 'Running', distance: 5, durationMin: 28 }))).toBe('Running · 5 km · 28 min');
  expect(sessionDetailText(s('r', { type: 'resistance', exercises: [{}, {}], bodyweight: 88 }))).toBe('2 exercises · 88kg');
  expect(sessionDetailText(s('n', { type: 'nutrition', closed: true, dayRating: 'good', calories: 2100 }))).toBe('Day logged · On-track · 2100 kcal');
  expect(sessionDetailText(s('st', { type: 'steps', steps: 10400 }))).toBe('10,400 steps');
});
