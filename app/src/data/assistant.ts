// Ask Claude's reads and writes (core/assistantApply.ts makes the changes through these):
// Firestore, signed in as the person, under the same rules as every other edit. Writes are
// queued like the rest of the app's (firebase.ts queued): made on the phone at once, sent on.
import {
  collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch,
} from '@react-native-firebase/firestore';

import { db, queued } from './firebase';
import type { Docs, ListOp } from '../core/assistantApply';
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

// the rest of Home's full access (acApplyHome, acUndo): a daily list's lines (the list made with
// them when there's none yet), daily repeats, a list's items in one batch, a repeating task's status
export function dailyItems(rid: string, listRec: Rec | null, items: { id: string; doc: Rec }[]): Promise<void> {
  const b = writeBatch(db());
  if (listRec) b.set(doc(db(), REQ, rid), listRec);
  items.forEach((x) => b.set(doc(db(), REQ, rid, 'items', x.id), x.doc));
  return queued(b.commit());
}
const DAILY = 'ledger_home_daily';
export const newRepeatId = (uid: string) => doc(collection(db(), DAILY, uid, 'repeats')).id;
export const setRepeat = (uid: string, id: string, rec: Rec) => queued(setDoc(doc(db(), DAILY, uid, 'repeats', id), rec));
export const delRepeat = (uid: string, id: string) => queued(deleteDoc(doc(db(), DAILY, uid, 'repeats', id)));
export function listBatch(rid: string, ops: ListOp[]): Promise<void> {
  const b = writeBatch(db());
  ops.forEach((o) => {
    const r = doc(db(), REQ, rid, 'items', o.id);
    if ('put' in o) b.set(r, o.put); else if ('update' in o) b.update(r, o.update); else b.delete(r);
  });
  return queued(b.commit());
}
export function templateStatus(id: string, me: string, status: string): Promise<void> {
  const now = new Date().toISOString(), patch: Rec = { status, updatedAt: now, updatedByUid: me };
  if (status === 'ended') patch.endedAt = now;
  return queued(updateDoc(doc(db(), 'ledger_home_recurring', id), patch));
}
