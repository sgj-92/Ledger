// Shops on a standing list at Home (index.html setItemShop, addWithShopMemory): an item's shop and
// the list's memory of it, ledger_home_requests/<rid>/shops/<key>. Each write sends exactly the
// keys its rule in firestore.rules allows, as me; core/homeShops.ts builds them.
import { collection, doc, onSnapshot, serverTimestamp, setDoc, writeBatch } from '@react-native-firebase/firestore';

import { db, queued } from './firebase';
import { itemDoc } from '../core/home';
import type { ShopMemory } from '../core/homeShops';
import { cleanShop, memoryDoc, notifyEntry, shopForNew, shopKey, shopPatch } from '../core/homeShops';

type Stop = () => void;
const REQ = 'ledger_home_requests';

// what the list remembers, live (quiet if refused: it only fills in shops)
export function watchShopMemory(rid: string, cb: (l: ShopMemory[]) => void): Stop {
  return onSnapshot(collection(db(), REQ, rid, 'shops'), (s) => cb(s.docs.map((d) => ({ ...(d.data() as object), id: d.id }) as ShopMemory)), () => cb([]));
}

// an item's shop, and the memory with it: a shop is remembered for its name; "Any shop" forgets it
export function setItemShop(rid: string, it: { id: string; text: string }, shop: string | null, me: string): Promise<void> {
  const v = shop ? cleanShop(shop) || null : null, now = new Date().toISOString(), k = shopKey(it.text);
  const b = writeBatch(db());
  b.update(doc(db(), REQ, rid, 'items', it.id), shopPatch(v, me, now));
  if (k) {
    const ref = doc(db(), REQ, rid, 'shops', k);
    if (v) b.set(ref, memoryDoc(it.text, v, me, now));
    else b.delete(ref);
  }
  return queued(b.commit());
}

// new items on a standing list: each takes the shop remembered for its name, or, added under a
// shop's heading, that shop (remembered for each)
export function addListItems(rid: string, me: string, lines: string[], top: number, memory: ShopMemory[], under?: string | null): Promise<void> {
  const b = writeBatch(db()), now = new Date().toISOString(), shop = under ? cleanShop(under) : '';
  lines.forEach((t, i) => {
    const v = shop || shopForNew(t, memory);
    b.set(doc(collection(db(), REQ, rid, 'items')), v ? { ...itemDoc(me, t, top + i + 1, now), shop: v } : itemDoc(me, t, top + i + 1, now));
    const k = shopKey(t);
    if (shop && k) b.set(doc(db(), REQ, rid, 'shops', k), memoryDoc(t, shop, me, now));
  });
  return queued(b.commit());
}

// "Let people know": a comment on the list naming whom to tell; the server sends the notification
// to those of them still at Home who can see the list (functions/push.js). Only the entry: the
// list itself isn't changed.
export function notifyList(rid: string, me: string, uids: string[], note: string): Promise<void> {
  const e = notifyEntry(uids, note);
  return queued(setDoc(doc(collection(db(), REQ, rid, 'updates')), { type: 'comment', actorUid: me, text: e.text, createdAt: serverTimestamp(), metadata: e.metadata }));
}
