// DESIGN PREVIEW ONLY. Metro uses this file instead of homeShops.ts when the app is bundled for
// the web (`npm run preview`). Items go through home.web.ts's in-memory Home (so the list shows
// them); the lists' memory of shops is kept here, in memory. Never part of the iPhone app.
import * as hd from './home';
import type { ShopMemory } from '../core/homeShops';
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
export async function setItemShop(rid: string, it: { id: string; text: string }, shop: string | null, me: string): Promise<void> {
  const v = shop ? cleanShop(shop) || null : null;
  await hd.updateItem(rid, it.id, shopPatch(v, me, new Date().toISOString()));
  remember(rid, it.text, v);
}
export async function addListItems(rid: string, me: string, lines: string[], top: number, mem: ShopMemory[], under?: string | null): Promise<void> {
  const shop = under ? cleanShop(under) : '';
  const shops = lines.map((t) => shop || shopForNew(t, mem));
  await hd.addItems(rid, me, lines, top, false);
  // the stand-in's addItems makes plain items: give the new ones (by their order) their shops
  const stop = hd.watchItems(rid, (l) => {
    stop();
    l.forEach((x) => { const i = x.order - top - 1; if (i >= 0 && i < lines.length && shops[i]) hd.updateItem(rid, x.id, { shop: shops[i] }); });
  });
  if (shop) lines.forEach((t) => remember(rid, t, shop));
}

// "Let people know": the stand-in keeps the comment in the list's history, as the app would
export async function notifyList(rid: string, me: string, uids: string[], note: string): Promise<void> {
  const e = notifyEntry(uids, note);
  await hd.write(rid, me, {}, 'comment', e.text, e.metadata);
}
