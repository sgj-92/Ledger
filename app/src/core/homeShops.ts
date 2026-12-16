// Shops on a standing list at Home (index.html shopKey, shopsOf, groupByShop): each item can say
// which shop it's bought from, the open items show under their shop, and the list remembers an
// item's shop by its name, so the next "Butter" goes under the same shop. Shop names are written
// by someone at Home: text only.
import type { HomeItem } from './home';

// what the list remembers about one item: ledger_home_requests/<rid>/shops/<key>
export interface ShopMemory { id: string; text?: string; shop?: string }
export interface ShopGroup { shop: string | null; items: HomeItem[] }

// an item's name as the memory's key: lower-case letters and digits, the first 40; '' is none
export function shopKey(text: string): string {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
}
// a shop as typed: one line, trimmed, 40 at most; '' is "Any shop"
export function cleanShop(v: string): string {
  return String(v || '').replace(/\s+/g, ' ').trim().slice(0, 40);
}
// an item's shop, or null for "Any shop"
export function shopOf(it: { shop?: string | null }): string | null {
  const v = typeof it.shop === 'string' ? cleanShop(it.shop) : '';
  return v || null;
}
const az = (a: string, b: string) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; };

// the shops to pick from: the items' and the memory's, each once whatever its case (the first
// spelling seen), A–Z
export function shopsOf(items: { shop?: string | null }[], memory: { shop?: string | null }[]): string[] {
  const seen: Record<string, string> = {};
  [...items, ...memory].forEach((x) => {
    const v = shopOf(x);
    if (v && !seen[v.toLowerCase()]) seen[v.toLowerCase()] = v;
  });
  return Object.values(seen).sort(az);
}

// open items under their shop, A–Z, then "Any shop" last (if it has any); each group keeps the
// order it was given. No item with a shop: one group, "Any shop", which the list shows as now.
export function groupByShop(items: HomeItem[]): ShopGroup[] {
  const groups: Record<string, ShopGroup> = {};
  const any: HomeItem[] = [];
  items.forEach((it) => {
    const v = shopOf(it);
    if (!v) { any.push(it); return; }
    const k = v.toLowerCase();
    if (!groups[k]) groups[k] = { shop: v, items: [] };
    groups[k].items.push(it);
  });
  const named = Object.values(groups).sort((a, b) => az(String(a.shop), String(b.shop)));
  return any.length || !named.length ? [...named, { shop: null, items: any }] : named;
}
export const isGrouped = (groups: ShopGroup[]) => groups.some((g) => !!g.shop);

// the shop a new item takes from the memory, by its name; null if it has none
export function shopForNew(text: string, memory: ShopMemory[]): string | null {
  const k = shopKey(text);
  if (!k) return null;
  const m = memory.find((x) => x.id === k);
  return m ? shopOf(m) : null;
}

// the writes, as the rules want them: the item's change on top of what it is, and the memory
export const shopPatch = (shop: string | null, me: string, nowIso: string) => ({ shop, updatedByUid: me, updatedAt: nowIso });
export function memoryDoc(text: string, shop: string, me: string, nowIso: string): Record<string, unknown> {
  return { text: String(text).slice(0, 200), shop: cleanShop(shop), updatedByUid: me, updatedAt: nowIso };
}
export const shopCount = (n: number) => n + ' left';
