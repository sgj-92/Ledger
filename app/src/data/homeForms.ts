// Home's recurring and ongoing writes (index.html openHomeRecurring, rcSetStatus,
// openOngoingForm, ogWrite, openOngoingSteps, hbAnnounce). Each sends exactly the keys the web
// sends (core/homeForms.ts builds them); a history entry's createdAt is the server's time.
import { getApp } from '@react-native-firebase/app';
import { collection, doc, getFirestore, serverTimestamp, setDoc, updateDoc, writeBatch } from '@react-native-firebase/firestore';
import { Alert } from 'react-native';

const db = () => getFirestore(getApp());
const RECUR = 'ledger_home_recurring', ONGOING = 'ledger_home_ongoing', REQ = 'ledger_home_requests';

let lastAlert = 0;
// resolves true when the server took it; a refusal says so once, as Home's other writes do
async function sent(p: Promise<unknown>): Promise<boolean> {
  try { await p; return true; } catch {
    if (Date.now() - lastAlert > 10000) { lastAlert = Date.now(); Alert.alert('Couldn’t save', 'Home didn’t accept that change. Check your connection, and try again.'); }
    return false;
  }
}

export const newTemplateId = () => doc(collection(db(), RECUR)).id;
export const newOngoingId = () => doc(collection(db(), ONGOING)).id;
export const newRequestId = () => doc(collection(db(), REQ)).id;

// a new responsibility is the whole record; an edit only its fields (from the next one)
export const createTemplate = (id: string, rec: Record<string, unknown>) => sent(setDoc(doc(db(), RECUR, id), rec));
export const updateTemplate = (id: string, patch: Record<string, unknown>) => sent(updateDoc(doc(db(), RECUR, id), patch));

// a new ongoing task; moved from a request, that request becomes its first step, undated
export function createOngoing(id: string, rec: Record<string, unknown>, fromReqId: string | null, reqPatch: Record<string, unknown> | null): Promise<boolean> {
  const b = writeBatch(db());
  b.set(doc(db(), ONGOING, id), rec);
  if (fromReqId && reqPatch) b.update(doc(db(), REQ, fromReqId), reqPatch);
  return sent(b.commit());
}
export const updateOngoing = (id: string, me: string, patch: Record<string, unknown>) =>
  sent(updateDoc(doc(db(), ONGOING, id), { ...patch, updatedAt: new Date().toISOString(), updatedByUid: me }));

// steps: each request with its "created" entry, and the task's order and people, in one batch
export function addSteps(oid: string, me: string, steps: { id: string; rec: Record<string, unknown>; meta: Record<string, unknown> }[], ogPatch: Record<string, unknown>): Promise<boolean> {
  const b = writeBatch(db());
  steps.forEach((s) => {
    b.set(doc(db(), REQ, s.id), s.rec);
    b.set(doc(db(), REQ, s.id, 'updates', 'created'), { type: 'created', actorUid: me, text: null, createdAt: serverTimestamp(), metadata: s.meta });
  });
  b.update(doc(db(), ONGOING, oid), ogPatch);
  return sent(b.commit());
}
// several for someone else reach them as one notification (hbAnnounce); quiet if refused
export const newBatchId = () => doc(collection(db(), 'ledger_home_batches')).id;
export function announce(homeId: string, me: string, batchId: string, ids: string[]): Promise<void> {
  return setDoc(doc(db(), 'ledger_home_batches', batchId), { homeId, createdByUid: me, batchId, requestIds: ids, count: ids.length, createdAt: new Date().toISOString() })
    .then(() => undefined, () => undefined);
}
