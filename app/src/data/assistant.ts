// Ask Claude's reads and writes (core/assistantApply.ts makes the changes through these):
// Firestore, signed in as the person, under the same rules as every other edit. Writes are
// queued like the rest of the app's (firebase.ts queued): made on the phone at once, sent on.
import {
  collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch,
} from '@react-native-firebase/firestore';

import { db, queued } from './firebase';
import type { Docs } from '../core/assistantApply';
import type { Rec } from '../core/assistant';

const ref = (coll: string, id: string) => doc(db(), coll, id);

export const docs: Docs = {
  async get(coll, id) {
    const snap = await getDoc(ref(coll, id));
    return snap.exists() ? (snap.data() as Rec) : null;
  },
  set: (coll, id, data) => queued(setDoc(ref(coll, id), data)),
  update: (coll, id, patch) => queued(updateDoc(ref(coll, id), patch)),
  del: (coll, id) => queued(deleteDoc(ref(coll, id))),
  async where(coll, field, value) {
    const snap = await getDocs(query(collection(db(), coll), where(field, '==', value)));
    return snap.docs.map((d) => ({ ...(d.data() as Rec), id: d.id }));
  },
};

// a Home list's new lines under ids chosen first, so Undo knows them (acApplyHome)
const REQ = 'ledger_home_requests';
export const newItemId = (rid: string) => doc(collection(db(), REQ, rid, 'items')).id;
export function addHomeItems(rid: string, items: { id: string; doc: Rec }[], giveChecklist: boolean): Promise<void> {
  const b = writeBatch(db());
  items.forEach((x) => b.set(doc(db(), REQ, rid, 'items', x.id), x.doc));
  if (giveChecklist) b.update(doc(db(), REQ, rid), { hasChecklist: true, updatedAt: new Date().toISOString() });
  return queued(b.commit());
}
