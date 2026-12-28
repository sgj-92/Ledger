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

// ---- "Let people know" (2026-12-16, Shaun): a standing list's update, sent to the people its
// sender ticks. The server reads the list itself for the notification (functions/push.js);
// this summary is what the sender sees first, built the same way.

// what's left on the list, by shop: "4 to buy · Aldi 2, Tesco 1, Any shop 1", or "Nothing left
// to buy". Shops merge whatever their case (the first spelling seen); "Any shop" is named only
// beside other shops, and goes last; the rest by count, most first, then A–Z; four at most.
export function listSummary(items: { text?: string; done?: boolean; shop?: string | null }[]): { left: number; text: string } {
  const shops: Record<string, { name: string; n: number; any: boolean }> = {};
  let left = 0;
  items.forEach((it) => {
    if (it.done === true || !it.text) return;
    left++;
    const v = shopOf(it) || '';
    const k = v.toLowerCase();
    if (!shops[k]) shops[k] = { name: v || 'Any shop', n: 0, any: !v };
    shops[k].n++;
  });
  if (!left) return { left, text: 'Nothing left to buy' };
  const keys = Object.keys(shops);
  const by = keys.map((k) => shops[k]).filter((x) => !x.any || keys.length > 1)
    .sort((a, b) => (Number(a.any) - Number(b.any)) || (b.n - a.n) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { left, text: left + ' to buy' + (by.length ? ' · ' + by.slice(0, 4).map((x) => x.name + ' ' + x.n).join(', ') : '') };
}

// who can be told: everyone else still at Home who can see the list (an admin, someone in it, or
// anyone when it's shared with Home), as the server checks again
export function notifyPeople(
  members: { uid: string; role: string; status: string; displayName?: string }[],
  r: { participants?: string[]; visibility?: string },
  me: string,
): { uid: string; name: string }[] {
  return members
    .filter((m) => m.status === 'active' && m.uid !== me && (m.role === 'admin' || (r.participants || []).includes(m.uid) || r.visibility === 'home'))
    .map((m) => ({ uid: m.uid, name: String(m.displayName || 'Someone') }));
}
// who's ticked when it opens: their last choice, of those still offered; the first time, everyone
export function startPick(offered: string[], saved: string[] | null): string[] {
  if (!Array.isArray(saved)) return offered.slice();
  return offered.filter((u) => saved.includes(u));
}
// "Abi", "Abi and Shaun", "Abi, Magda and Shaun"
export function joinNames(names: string[]): string {
  return names.length <= 1 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}
export const NOTIFY_PICK_KEY = 'ledger_list_notify_pick';
// the update the server sends from: a comment on the list, with whom to tell. A note, if typed,
// is its text; otherwise "Updated the list" (a comment needs some text)
export function notifyEntry(uids: string[], note: string): { text: string; metadata: { kind: 'list_notify'; notify: string[]; note: boolean } } {
  const n = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return { text: n || 'Updated the list', metadata: { kind: 'list_notify', notify: uids.slice(0, 20), note: !!n } };
}

// ---- dragging on a standing list (2026-12-28, Shaun; index.html hlShopDrag) ----
// where a dragged row would land: the group whose heading (or first row) is the last at or above
// the row's middle, and the place in it before the first other row whose middle is below. Each
// group is its heading's top (null when the list isn't grouped) and its rows, as laid out.
export interface DragGroupLayout { top: number | null; rows: { id: string; y: number; h: number }[] }
export interface DropSpot { g: number; i: number }
export function dropSpot(groups: DragGroupLayout[], dragId: string, mid: number): DropSpot {
  let g = 0;
  groups.forEach((x, k) => {
    const top = x.top != null ? x.top : x.rows.length ? x.rows[0].y : null;
    if (top != null && top <= mid) g = k;
  });
  const rows = (groups[g] ? groups[g].rows : []).filter((r) => r.id !== dragId);
  const i = rows.findIndex((r) => r.y + r.h / 2 > mid);
  return { g, i: i < 0 ? rows.length : i };
}
// the order between two neighbours (either may be missing); null with neither, so it's kept
export function orderBetween(prev: { order: number } | null, next: { order: number } | null): number | null {
  if (!prev && !next) return null;
  const a = prev ? prev.order : (next as { order: number }).order - 1;
  const z = next ? next.order : a + 2;
  return (a + z) / 2;
}
