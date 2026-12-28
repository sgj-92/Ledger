// DESIGN PREVIEW ONLY. Metro uses this file instead of homeShops.ts when the app is bundled for
// the web (`npm run preview`). Items go through home.web.ts's in-memory Home (so the list shows
// them); the lists' memory of shops is kept here, in memory. Never part of the iPhone app.
import * as hd from './home';
import type { ShopMemory } from '../core/homeShops';
import type { HomeItem } from '../core/home';
import { cleanRecipe, toggled } from '../core/homeRecipes';
import { cleanShop, notifyEntry, shopForNew, shopKey, shopPatch } from '../core/homeShops';

type Stop = () => void;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
function live(fn: () => void): Stop { const f = () => setTimeout(fn, 0); subs.add(f); f(); return () => { subs.delete(f); }; }
const memory: Record<string, Record<string, ShopMemory>> = {};

export const watchShopMemory = (rid: string, cb: (l: ShopMemory[]) => void) => live(() => cb(Object.values(memory[rid] || {})));

function remember(rid: string, text: string, shop: string | null) {
  const k = shopKey(text);
  if (!k) return;
  const m = { ...(memory[rid] || {}) };
  if (shop) m[k] = { id: k, text: text.slice(0, 200), shop }; else delete m[k];
  memory[rid] = m;
  emit();
}
export async function setItemShop(rid: string, it: { id: string; text: string }, shop: string | null, me: string, order?: number): Promise<void> {
  const v = shop ? cleanShop(shop) || null : null;
  const p = shopPatch(v, me, new Date().toISOString());
  await hd.updateItem(rid, it.id, order == null ? p : { ...p, order });
  remember(rid, it.text, v);
}
export async function addListItems(rid: string, me: string, lines: string[], top: number, mem: ShopMemory[], under?: string | null, recipe?: string | null): Promise<void> {
  const shop = under ? cleanShop(under) : '';
  const shops = lines.map((t) => shop || shopForNew(t, mem));
  const rec = recipe ? cleanRecipe(recipe) : '';
  await hd.addItems(rid, me, lines, top, false);
  // the stand-in's addItems makes plain items: give the new ones (by their order) their shops
  const stop = hd.watchItems(rid, (l) => {
    stop();
    l.forEach((x) => {
      const i = x.order - top - 1;
      if (i < 0 || i >= lines.length) return;
      const p: Record<string, unknown> = {};
      if (shops[i]) p.shop = shops[i];
      if (rec) p.recipes = [rec];
      if (Object.keys(p).length) hd.updateItem(rid, x.id, p);
    });
  });
  if (shop) lines.forEach((t) => remember(rid, t, shop));
}
export async function setItemRecipes(rid: string, iid: string, recipes: string[], me: string): Promise<void> {
  await hd.updateItem(rid, iid, { recipes, updatedByUid: me, updatedAt: new Date().toISOString() });
}
export async function addRecipe(rid: string, me: string, name: string, plan: { tag: HomeItem[]; add: string[] }, top: number, mem: ShopMemory[]): Promise<void> {
  const rec = cleanRecipe(name);
  for (const it of plan.tag) await hd.updateItem(rid, it.id, { recipes: toggled(it, rec), updatedByUid: me, updatedAt: new Date().toISOString() });
  if (plan.add.length) await addListItems(rid, me, plan.add, top, mem, null, rec);
}

// "Let people know": the stand-in keeps the comment in the list's history, as the app would
export async function notifyList(rid: string, me: string, uids: string[], note: string): Promise<void> {
  const e = notifyEntry(uids, note);
  await hd.write(rid, me, {}, 'comment', e.text, e.metadata);
}
