// The day's Food Plan (index.html openPlanMealsSheet, togglePlannedMeal): plan.meals, and a
// meal ticked as eaten written into that day's food diary (the nutrition session), so the
// plan becomes the record without typing it twice. A meal from aCcountable logs itself there,
// and so does one of his own lines once aCcountable has made it into a meal (2026-12-21,
// functions/accountable.js: it carries a ref, and its kcal and foods).
import { lines } from './sweep';

export interface MealFood { name: string; amount?: string | null; kcal?: number | null }
export interface Meal {
  id: string; text: string; completed: boolean; completedAt: string | null; nutritionEntryId: string | null;
  source?: string; ref?: string; time?: string; kcal?: number | null; foods?: MealFood[];
  /** one of his lines ticked (into the diary) before aCcountable linked it: logged already */
  loggedInLedger?: boolean;
  [k: string]: unknown;
}
export interface Nutrition { id?: string; type: 'nutrition'; date: string; foodDiary?: string; planMealLines?: { mealId: string; text: string }[]; createdAt?: string; [k: string]: unknown }

export function normalizeMeal(m: unknown, idx: number, dateStr: string): Meal {
  if (typeof m === 'string') return { id: dateStr + '_m' + idx, text: m, completed: false, completedAt: null, nutritionEntryId: null };
  const x = (m || {}) as Partial<Meal>;
  return { ...x, id: x.id || dateStr + '_m' + idx, text: x.text || '', completed: !!x.completed, completedAt: x.completedAt || null, nutritionEntryId: x.nutritionEntryId || null } as Meal;
}
export function planMeals(plan: { meals?: unknown[]; date?: string } | null, dateStr: string): Meal[] {
  return plan && Array.isArray(plan.meals) ? plan.meals.map((m, i) => normalizeMeal(m, i, dateStr)) : [];
}
export const isAccMeal = (m: Meal) => !!(m && m.source === 'accountable' && m.ref);
// one of his own Food Plan lines that aCcountable has made into a meal: his words, its foods
// (index.html isLinkedMeal)
export const isLinkedMeal = (m: Meal) => !!(m && !isAccMeal(m) && m.ref);
export function mealLabel(m: Meal): string {
  if (isLinkedMeal(m)) return (m.text || '') + (m.kcal != null ? ' · ' + Math.round(Number(m.kcal)) + ' kcal' : '');
  if (!isAccMeal(m)) return m.text || '';
  return (m.time ? m.time + ' · ' : '') + (m.text || '') + (m.kcal != null ? ' · ' + Math.round(Number(m.kcal)) + ' kcal' : '');
}
// the foods aCcountable worked out, as one quiet line ('Eggs 3 · Sourdough 2 slices')
export function mealFoods(m: Meal): string {
  if (!isAccMeal(m) && !isLinkedMeal(m)) return '';
  return (Array.isArray(m.foods) ? m.foods : []).filter((f) => f && f.name)
    .map((f) => String(f.name) + (f.amount ? ' ' + String(f.amount) : '')).join(' · ');
}
export function mealsSub(meals: Meal[]): string {
  const eaten = meals.filter((m) => m.completed).length;
  return meals.length ? meals.length + ' planned' + (eaten ? ' · ' + eaten + ' eaten' : '') : 'Nothing planned yet';
}

export function newMealId(): string { return 'l' + Math.random().toString(36).slice(2, 10); }
export function addMeals(meals: Meal[], text: string, makeId: () => string = newMealId): Meal[] {
  return [...meals, ...lines(text).slice(0, 20).map((t) => ({ id: makeId(), text: t.slice(0, 200), completed: false, completedAt: null, nutritionEntryId: null }))];
}
export function editMeal(meals: Meal[], id: string, text: string): Meal[] {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, 200);
  return t ? meals.map((m) => (m.id === id ? { ...m, text: t } : m)) : meals.filter((m) => m.id !== id);
}

// Ticked or unticked: the meals as they should be saved, and the diary record to save (or null)
export function toggleMeal(meals: Meal[], id: string, nutrition: Nutrition | null, dateStr: string, nowIso: string, makeId: () => string = newMealId)
  : { meals: Meal[]; nutrition: Nutrition | null } {
  const next = meals.map((m) => ({ ...m }));
  const meal = next.find((m) => m.id === id);
  if (!meal) return { meals, nutrition: null };
  // aCcountable logs it when it hears; a linked line ticked before it was linked went into the
  // diary, so unticking that one takes it out, below
  if (isAccMeal(meal) || (isLinkedMeal(meal) && !(meal.completed && meal.loggedInLedger))) {
    meal.completed = !meal.completed; meal.completedAt = meal.completed ? nowIso : null;
    return { meals: next, nutrition: null };
  }
  if (!meal.completed) {
    const line = meal.text.trim();
    if (!line) return { meals, nutrition: null };
    let out: Nutrition | null = null, nid: string;
    if (nutrition) {
      nid = String(nutrition.id);
      if (!(nutrition.planMealLines || []).some((l) => l.mealId === meal.id)) {
        const diary = (nutrition.foodDiary || '').replace(/\s+$/, '');
        out = { ...nutrition, foodDiary: diary ? diary + '\n' + line : line, planMealLines: [...(nutrition.planMealLines || []), { mealId: meal.id, text: line }] };
      }
    } else {
      nid = makeId();
      out = { id: nid, type: 'nutrition', date: dateStr, foodDiary: line, planMealLines: [{ mealId: meal.id, text: line }], createdAt: nowIso };
    }
    meal.completed = true; meal.completedAt = nowIso; meal.nutritionEntryId = nid;
    return { meals: next, nutrition: out };
  }
  let out: Nutrition | null = null;
  if (nutrition) {
    const ls = nutrition.planMealLines || [];
    const at = ls.findIndex((l) => l.mealId === meal.id);
    if (at > -1) {
      const text = ls[at].text;
      const dl = (nutrition.foodDiary || '').split('\n');
      const found = dl.findIndex((l) => l.trim() === text.trim());
      const diary = found > -1 ? [...dl.slice(0, found), ...dl.slice(found + 1)].join('\n').replace(/^\n+/, '').replace(/\n+$/, '') : nutrition.foodDiary;
      out = { ...nutrition, foodDiary: diary, planMealLines: ls.filter((_, i) => i !== at) };
    }
  }
  meal.completed = false; meal.completedAt = null; meal.nutritionEntryId = null;
  delete meal.loggedInLedger;
  return { meals: next, nutrition: out };
}
