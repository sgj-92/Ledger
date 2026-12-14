import { addMeals, editMeal, mealLabel, mealsSub, planMeals, toggleMeal } from '../meals';
import { laterPatch, primeLaterAction, primeLaterActionId, unskipDayPatch, undoLaterPatch } from '../prime';

const D = '2026-12-14', NOW = '2026-12-14T08:00:00.000Z';

describe('the Food Plan', () => {
  test('old string meals are read with stable ids; aCcountable meals show time and kcal', () => {
    const m = planMeals({ meals: ['Oats', { id: 'x', text: 'Rice', source: 'accountable', ref: 'r', time: '13:00', kcal: 612.4 }] }, D);
    expect(m[0]).toMatchObject({ id: D + '_m0', text: 'Oats', completed: false });
    expect(mealLabel(m[1])).toBe('13:00 · Rice · 612 kcal');
    expect(mealsSub(m)).toBe('2 planned');
  });
  test('adding, editing and removing', () => {
    let m = addMeals([], '- Oats\n2. Chicken salad', ((n) => () => 'id' + n++)(1));
    expect(m.map((x) => x.text)).toEqual(['Oats', 'Chicken salad']);
    m = editMeal(m, 'id1', '  Porridge ');
    expect(m[0].text).toBe('Porridge');
    expect(editMeal(m, 'id1', '').map((x) => x.id)).toEqual(['id2']);
  });
  test('eaten writes the food diary; untick takes the line back out', () => {
    const meals = planMeals({ meals: [{ id: 'a', text: 'Oats' }] }, D);
    const t1 = toggleMeal(meals, 'a', null, D, NOW, () => 'n1');
    expect(t1.meals[0]).toMatchObject({ completed: true, nutritionEntryId: 'n1' });
    expect(t1.nutrition).toEqual({ id: 'n1', type: 'nutrition', date: D, foodDiary: 'Oats', planMealLines: [{ mealId: 'a', text: 'Oats' }], createdAt: NOW });
    const existing = { id: 'n1', type: 'nutrition' as const, date: D, foodDiary: 'Coffee\nOats', planMealLines: [{ mealId: 'a', text: 'Oats' }], accountable: true };
    const t2 = toggleMeal(t1.meals, 'a', existing, D, NOW);
    expect(t2.meals[0]).toMatchObject({ completed: false, nutritionEntryId: null });
    expect(t2.nutrition).toEqual({ ...existing, foodDiary: 'Coffee', planMealLines: [] });
  });
});

describe('Prime, later and skipped', () => {
  test('a step for later becomes a Prime Action and is noted', () => {
    expect(primeLaterActionId(D, 'plan-meals!')).toBe('prime-' + D + '-plan-meals');
    const j = primeLaterAction(D, 'plan', { id: 'plan-sweep', key: 'sweep', label: 'Comms sweep' }, null, NOW);
    expect(j).toMatchObject({ id: 'prime-' + D + '-plan-sweep', isNew: true, record: { title: 'Prime · Comms sweep', category: 'communicate', sourceType: 'prime', primeItem: 'plan-sweep' } });
    const p = laterPatch({ skipped: { 'plan-sweep': { at: 'x', reason: null } } }, D, ['plan-sweep'], NOW);
    expect(p).toEqual({ later: { 'plan-sweep': { at: NOW, actionId: 'prime-' + D + '-plan-sweep' } }, skipped: {} });
    expect(undoLaterPatch({ later: p.later }, 'plan-sweep')).toEqual({ later: {} });
  });
  test('undoing a skipped day keeps the steps skipped on their own', () => {
    const rec = { skipped: { a: { at: 'x', reason: 'day' }, b: { at: 'y', reason: null } }, skippedDay: 'x', completedAt: 'x' };
    expect(unskipDayPatch(rec)).toEqual({ skipped: { b: { at: 'y', reason: null } }, skippedDay: null, completedAt: null });
  });
});
