import { formPatch, storedForm } from '../dayPlan';
import type { Plan } from '../types';

describe('the Day Plan form', () => {
  const plan = {
    date: '2026-12-25', restDay: false, trainingTypes: ['resistance', 'cardio', 'nonsense'], roadblocks: 'Dinner out', dayNotes: 'Christmas',
    trainingDetails: { resistance: { durationMin: 45 }, cardio: { durationMin: 30 } }, morningPrime: { intention: 'Calm' },
  } as unknown as Plan;
  test('reads the stored plan, leaving out unknown training', () => {
    expect(storedForm(plan)).toMatchObject({ intention: 'Calm', restDay: false, types: ['resistance', 'cardio'], roadblocks: 'Dinner out', notes: 'Christmas' });
    expect(storedForm(null)).toMatchObject({ intention: '', restDay: false, types: [], roadblocks: '', notes: '' });
  });
  test('writes the fields back, keeping details only for training still planned', () => {
    const p = formPatch(plan, { ...storedForm(plan), types: ['resistance'], notes: 'Quiet day' });
    expect(p).toMatchObject({ restDay: false, trainingTypes: ['resistance'], trainingDetails: { resistance: { durationMin: 45 } }, roadblocks: 'Dinner out', dayNotes: 'Quiet day' });
    expect(p).not.toHaveProperty('morningPrime');
  });
  test('a rest day plans no training', () => {
    expect(formPatch(plan, { ...storedForm(plan), restDay: true })).toMatchObject({ restDay: true, trainingTypes: [], trainingDetails: {} });
  });
});
