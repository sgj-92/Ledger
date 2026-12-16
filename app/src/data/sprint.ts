// Reset sprints: ledger_sprints (the last fortnight's, as Ledger reads them) and what's kept for
// another sprint (ledger_meta/sprintKept). A change to a sprint and the focus that moves with it
// go in one batch, as Ledger's commitExec writes them.
import { collection, doc, onSnapshot, query, setDoc, where, writeBatch } from '@react-native-firebase/firestore';

import { db, queued } from './firebase';
import type { KeptItem, Sprint, SprintWrite } from '../core/sprint';

export function newSprintId(): string { return doc(collection(db(), 'ledger_sprints')).id; }

export function watchSprints(since: string, cb: (list: Sprint[]) => void): () => void {
  return onSnapshot(query(collection(db(), 'ledger_sprints'), where('date', '>=', since)),
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as Sprint), id: d.id }))), () => cb([]));
}
export function watchKept(cb: (items: KeptItem[]) => void): () => void {
  return onSnapshot(doc(db(), 'ledger_meta', 'sprintKept'), (snap) => {
    const d = snap.exists() ? (snap.data() as { items?: unknown }) : null;
    cb(d && Array.isArray(d.items) ? (d.items as KeptItem[]) : []);
  }, () => cb([]));
}

export function commitSprint(w: SprintWrite): Promise<void> {
  const { id, ...copy } = w.sprint;
  const b = writeBatch(db());
  b.set(doc(db(), 'ledger_sprints', id), copy);
  if (w.focus) b.set(doc(db(), 'ledger_meta', 'currentFocus'), w.focus);
  return queued(b.commit());
}
export function saveKept(items: KeptItem[]): Promise<void> {
  return queued(setDoc(doc(db(), 'ledger_meta', 'sprintKept'), { items, updatedAt: new Date().toISOString() }));
}
