// Recipes on a standing list at Home (2026-12-28, Shaun; index.html's recipe helpers): an item can
// be for one or more recipes, the list filters by one, and a recipe's ingredients can be added
// in one go. Names come from the list itself and from Meals this week and next; nothing else is
// stored. Recipe names are written by someone at Home: text only.
import type { HomeItem, MealsDoc } from './home';
import { shopKey } from './homeShops';

export const RECIPES_MAX = 8;
// a recipe as typed: one line, trimmed, 60 at most; '' is none
export function cleanRecipe(v: string): string {
  return String(v || '').replace(/\s+/g, ' ').trim().slice(0, 60);
}
// an item's recipes, cleaned, each once whatever its case
export function recipesOf(it: { recipes?: unknown }): string[] {
  const out: string[] = [];
  (Array.isArray(it.recipes) ? it.recipes : []).forEach((x) => {
    const v = typeof x === 'string' ? cleanRecipe(x) : '';
    if (v && !out.some((y) => y.toLowerCase() === v.toLowerCase())) out.push(v);
  });
  return out.slice(0, RECIPES_MAX);
}
export const hasRecipe = (it: { recipes?: unknown }, name: string) => recipesOf(it).some((x) => x.toLowerCase() === name.toLowerCase());
const az = (a: string, b: string) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; };

// the dishes planned in Meals this week and next, each once
export function mealDishes(meals: Record<string, MealsDoc | null>): string[] {
  const seen: Record<string, string> = {};
  Object.values(meals || {}).forEach((m) => {
    Object.values((m && m.days) || {}).forEach((d) => {
      Object.values((d && d.meals) || {}).forEach((byPerson) => {
        Object.values(byPerson || {}).forEach((dish) => {
          const v = typeof dish === 'string' ? cleanRecipe(dish) : '';
          if (v && !seen[v.toLowerCase()]) seen[v.toLowerCase()] = v;
        });
      });
    });
  });
  return Object.values(seen).sort(az);
}
// the names to choose from: the list's (open and ticked) A–Z, then the meals' not already there
export function recipeNames(items: { recipes?: unknown }[], dishes: string[]): string[] {
  const seen: Record<string, string> = {};
  items.forEach((it) => recipesOf(it).forEach((v) => { if (!seen[v.toLowerCase()]) seen[v.toLowerCase()] = v; }));
  const mine = Object.values(seen).sort(az);
  return [...mine, ...dishes.filter((d) => !seen[d.toLowerCase()])];
}
// the filter's chips: each recipe on the open items, with how many, A–Z
export function recipeCounts(open: { recipes?: unknown }[]): { name: string; n: number }[] {
  const by: Record<string, { name: string; n: number }> = {};
  open.forEach((it) => recipesOf(it).forEach((v) => {
    const k = v.toLowerCase();
    if (!by[k]) by[k] = { name: v, n: 0 };
    by[k].n++;
  }));
  return Object.values(by).sort((a, b) => az(a.name, b.name));
}
// an item's recipes with one added or taken out
export function toggled(it: { recipes?: unknown }, name: string): string[] {
  const v = cleanRecipe(name), now = recipesOf(it);
  if (!v) return now;
  return hasRecipe(it, v) ? now.filter((x) => x.toLowerCase() !== v.toLowerCase()) : [...now, v].slice(0, RECIPES_MAX);
}
// the filter as chosen: still the same name if an item carries it, else none (All)
export function liveFilter(chosen: string | null, items: { recipes?: unknown }[]): string | null {
  if (!chosen) return null;
  const hit = items.map((it) => recipesOf(it).find((x) => x.toLowerCase() === chosen.toLowerCase())).find(Boolean);
  return hit || null;
}

// "Add a recipe": an ingredient already open on the list gets the recipe; the rest are added
export function recipePlan(lines: string[], open: HomeItem[], name: string): { tag: HomeItem[]; add: string[] } {
  const tag: HomeItem[] = [], add: string[] = [], seen = new Set<string>();
  lines.forEach((t) => {
    const k = shopKey(t) || t.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    const hit = open.find((it) => (shopKey(it.text) || it.text.toLowerCase()) === k);
    if (hit) { if (!hasRecipe(hit, name) && !tag.includes(hit)) tag.push(hit); }
    else add.push(t);
  });
  return { tag, add };
}
// "Lasagne: 3 added, 2 already on the list"
export function recipeToast(name: string, added: number, onList: number): string {
  const parts: string[] = [];
  if (added) parts.push(added + ' added');
  if (onList) parts.push(onList + ' already on the list');
  return name + ': ' + (parts.join(', ') || 'nothing to add');
}
