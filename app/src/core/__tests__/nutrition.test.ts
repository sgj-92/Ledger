import {
  accPair, accPending, closedRecord, dailyChecksSummary, legacyGlutenRecord, nutritionFormOf, nutritionRecord, reopenedRecord, symptomFormOf, symptomRecord,
  toggleSymptom, withAccAdd,
} from '../nutrition';
import type { Sess } from '../me';

const now = '2026-12-15T08:00:00.000Z';

test('a new day’s nutrition', () => {
  const f = nutritionFormOf(null, '2026-12-14');
  expect(f).toMatchObject({ date: '2026-12-14', dayRating: null, glutenConfidence: 'suspected', calories: '' });
  const out = nutritionRecord(null, { ...f, foodDiary: 'Oats\nSalad', calories: '2100', dayRating: 'good' }, now);
  expect(out).toMatchObject({ type: 'nutrition', date: '2026-12-14', foodDiary: 'Oats\nSalad', calories: 2100, dayRating: 'good', closed: false, closedAt: null,
    createdAt: now, planMealLines: [], glutenExposure: false, glutenSource: '', glutenConfidence: null });
  expect(out.id).toBeUndefined();
});

test('saving builds on the stored record', () => {
  const rec: Sess = { id: 'n1', type: 'nutrition', date: '2026-12-14', createdAt: 'then', foodDiary: 'Oats', planMealLines: [{ mealId: 'm', text: 'Oats' }],
    accountable: { eatenKcal: 100 }, foodDiarySource: 'accountable', closed: true, closedAt: 'c', notes: 'keep', glutenExposure: true, glutenSource: 'bread' };
  const f = nutritionFormOf(rec, '2026-12-14');
  expect(f.glutenExposure).toBe(true);
  expect(f.glutenSource).toBe('bread');
  const out = nutritionRecord(rec, { ...f, glutenExposure: false }, now);
  expect(out).toMatchObject({ createdAt: 'then', planMealLines: [{ mealId: 'm', text: 'Oats' }], accountable: { eatenKcal: 100 }, notes: 'keep', closed: true, closedAt: 'c',
    glutenSource: '', glutenNote: '', glutenConfidence: null });
  expect(out.id).toBeUndefined();
  const closed = closedRecord(out, now);
  expect(closed).toMatchObject({ closed: true, closedAt: now });
  expect(reopenedRecord(closed)).toMatchObject({ closed: false, closedAt: null, foodDiary: 'Oats' });
});

test('the folded daily checks', () => {
  expect(dailyChecksSummary({ glutenFree: true, minimalProcessed: false, sufficientWater: true, glutenExposure: false })).toBe('Gluten-free ✓ · Processed ✕ · Water ✓');
  expect(dailyChecksSummary({ glutenFree: false, minimalProcessed: false, sufficientWater: false, glutenExposure: true })).toContain('Gluten flagged');
});

test('food added for aCcountable', () => {
  const rec: Sess = { id: 'n', type: 'nutrition', date: 'd', foodDiarySource: 'accountable', accountable: { syncedAt: '2026-12-15T07:00:00Z' },
    accAdd: [{ id: 'a', text: 'old', at: '2026-12-15T06:00:00Z' }] };
  const next = withAccAdd(rec, '  2 eggs   and toast ', 'b', now)!;
  expect((next.accAdd as unknown[]).length).toBe(2);
  expect(accPending({ ...rec, accAdd: next.accAdd } as Sess).map((x) => x.text)).toEqual(['2 eggs and toast']);
  expect(withAccAdd(rec, '   ', 'c', now)).toBeNull();
  expect(accPair(1840.4, 2200, '')).toBe('1,840 / 2,200');
  expect(accPair(null, 160, ' g')).toBe('– / 160 g');
  expect(accPair(null, null, ' g')).toBeNull();
});

test('a symptom episode', () => {
  const f = symptomFormOf(null, '2026-12-15', 'ex1', '07:30');
  expect(f).toEqual({ date: '2026-12-15', onsetTime: '07:30', symptoms: [], severity: null, recoveryTime: '', possibleExposureId: 'ex1', notes: '' });
  const out = symptomRecord(null, { ...f, symptoms: toggleSymptom(toggleSymptom([], 'Headache'), 'Brain fog'), severity: 'mild' }, now);
  expect(out).toMatchObject({ type: 'symptom', symptoms: ['Headache', 'Brain fog'], severity: 'mild', possibleExposureId: 'ex1', createdAt: now });
  expect(toggleSymptom(['Headache'], 'Headache')).toEqual([]);
  const rec: Sess = { id: 's', type: 'symptom', date: '2026-12-14', createdAt: 'then', onsetTime: '', possibleExposureId: null };
  const g = symptomFormOf(rec, 'x', 'ignored', '09:00');
  expect(g.onsetTime).toBe('');
  expect(g.possibleExposureId).toBe('');
  expect(symptomRecord(rec, g, now)).toMatchObject({ createdAt: 'then', onsetTime: null, possibleExposureId: null, date: '2026-12-14' });
});

test('a legacy gluten exposure keeps what it held', () => {
  const rec: Sess = { id: 'g', type: 'gluten', date: '2026-01-02', source: 'pizza', severity: 'mild', symptoms: ['Headache'] };
  expect(legacyGlutenRecord(rec, { date: '2026-01-03', activityTime: '19:00', notes: 'n' }))
    .toEqual({ type: 'gluten', date: '2026-01-03', source: 'pizza', severity: 'mild', symptoms: ['Headache'], activityTime: '19:00', notes: 'n' });
});
