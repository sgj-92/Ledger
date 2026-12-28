import type { HomeItem, MealsDoc } from '../home';
import { cleanRecipe, hasRecipe, liveFilter, mealDishes, recipeCounts, recipeNames, recipePlan, recipesOf, recipeToast, toggled } from '../homeRecipes';
import { dropSpot, orderBetween } from '../homeShops';

const it = (id: string, text: string, recipes?: unknown, o: Partial<HomeItem> = {}): HomeItem => ({ id, text, done: false, order: 1, recipes: recipes as string[], ...o });

describe('recipes on a standing list', () => {
  test('a recipe is one line, 60 at most', () => {
    expect(cleanRecipe('  Chicken   curry ')).toBe('Chicken curry');
    expect(cleanRecipe('x'.repeat(70))).toHaveLength(60);
  });
  test("an item's recipes: cleaned, each once whatever its case, nothing that isn't a name", () => {
    expect(recipesOf(it('a', 'Onions', ['Lasagne', ' lasagne ', 5, '', 'Curry']))).toEqual(['Lasagne', 'Curry']);
    expect(recipesOf(it('a', 'Onions', 'Lasagne'))).toEqual([]);
    expect(recipesOf(it('a', 'Onions'))).toEqual([]);
    expect(hasRecipe(it('a', 'Onions', ['Lasagne']), 'LASAGNE')).toBe(true);
  });
  test('toggled adds, or takes out, and keeps eight at most', () => {
    expect(toggled(it('a', 'x', ['Curry']), 'Lasagne')).toEqual(['Curry', 'Lasagne']);
    expect(toggled(it('a', 'x', ['Curry', 'Lasagne']), 'lasagne')).toEqual(['Curry']);
    expect(toggled(it('a', 'x', ['1', '2', '3', '4', '5', '6', '7', '8']), 'Nine')).toHaveLength(8);
  });
  test("the meals' dishes, each once, A–Z", () => {
    const m: Record<string, MealsDoc | null> = {
      w1: { days: { '2026-12-28': { meals: { dinner: { abi: 'Lasagne', shaun: 'lasagne' }, lunch: { abi: '' } } } } },
      w2: { days: { '2027-01-04': { meals: { dinner: { abi: 'Curry' } } } } },
      w3: null,
    };
    expect(mealDishes(m)).toEqual(['Curry', 'Lasagne']);
  });
  test("names: the list's first (A–Z), then the meals' not already there", () => {
    expect(recipeNames([it('a', 'x', ['Tacos']), it('b', 'y', ['curry'], { done: true })], ['Curry', 'Lasagne'])).toEqual(['curry', 'Tacos', 'Lasagne']);
  });
  test('the filter counts what is left, by recipe', () => {
    expect(recipeCounts([it('a', 'x', ['Lasagne', 'Curry']), it('b', 'y', ['lasagne']), it('c', 'z')])).toEqual([{ name: 'Curry', n: 1 }, { name: 'Lasagne', n: 2 }]);
  });
  test('the filter goes back to All when nothing carries it', () => {
    expect(liveFilter('lasagne', [it('a', 'x', ['Lasagne'])])).toBe('Lasagne');
    expect(liveFilter('Lasagne', [it('a', 'x', ['Curry'])])).toBeNull();
    expect(liveFilter(null, [it('a', 'x', ['Curry'])])).toBeNull();
  });
  test('adding a recipe: what is open on the list is marked, the rest added, each once', () => {
    const open = [it('a', 'Onions'), it('b', 'Mince', ['Lasagne']), it('c', 'Milk')];
    const p = recipePlan(['onions', 'Mince', 'Lasagne sheets', 'Onions!', 'Passata'], open, 'Lasagne');
    expect(p.tag.map((x) => x.id)).toEqual(['a']);
    expect(p.add).toEqual(['Lasagne sheets', 'Passata']);
    expect(recipeToast('Lasagne', 2, 1)).toBe('Lasagne: 2 added, 1 already on the list');
    expect(recipeToast('Lasagne', 0, 0)).toBe('Lasagne: nothing to add');
  });
});

describe('dragging on a standing list', () => {
  const groups = [
    { top: 0, rows: [{ id: 'a', y: 40, h: 44 }, { id: 'b', y: 84, h: 44 }] },
    { top: 128, rows: [{ id: 'c', y: 168, h: 44 }, { id: 'd', y: 212, h: 44 }] },
  ];
  test('within its shop', () => {
    expect(dropSpot(groups, 'a', 120)).toEqual({ g: 0, i: 1 }); // past b's middle: after b
    expect(dropSpot(groups, 'b', 50)).toEqual({ g: 0, i: 0 });
  });
  test('under another shop: the heading decides, then the rows', () => {
    expect(dropSpot(groups, 'a', 140)).toEqual({ g: 1, i: 0 });
    expect(dropSpot(groups, 'a', 200)).toEqual({ g: 1, i: 1 });
    expect(dropSpot(groups, 'a', 400)).toEqual({ g: 1, i: 2 });
    expect(dropSpot(groups, 'c', -20)).toEqual({ g: 0, i: 0 });
  });
  test('a list without shops is one group', () => {
    expect(dropSpot([{ top: null, rows: [{ id: 'a', y: 0, h: 40 }, { id: 'b', y: 40, h: 40 }, { id: 'c', y: 80, h: 40 }] }], 'a', 90)).toEqual({ g: 0, i: 1 });
  });
  test('the order between its new neighbours', () => {
    expect(orderBetween({ order: 2 }, { order: 3 })).toBe(2.5);
    expect(orderBetween(null, { order: 3 })).toBe(2.5);
    expect(orderBetween({ order: 3 }, null)).toBe(4);
    expect(orderBetween(null, null)).toBeNull();
  });
});
