// Catch-up's writes: the day record, ledger_day_status/<date> (index.html saveDayStatus and
// restoreDayRecord). The record is merged into, never rebuilt: the patch's fields and updatedAt,
// every other field kept. Owner-only, behind the owner gate like every other private record.
import { deleteDoc, doc, setDoc } from '@react-native-firebase/firestore';

import { db, queued, watchDayStatus } from './firebase';

type Days = Record<string, Record<string, unknown>>;

export function watchDayRecords(from: string, to: string, cb: (days: Days) => void, onErr: (e: unknown) => void): () => void {
  return watchDayStatus(from, to, cb, onErr);
}
export async function saveDayStatus(dateStr: string, patch: Record<string, unknown>): Promise<void> {
  const { date: _d, ...data } = patch;
  await queued(setDoc(doc(db(), 'ledger_day_status', dateStr), { ...data, updatedAt: new Date().toISOString() }, { merge: true }));
}
// a day record put back exactly as it was: replaced whole, or removed if there was none
export async function restoreDayRecord(dateStr: string, rec: Record<string, unknown> | null): Promise<void> {
  const ref = doc(db(), 'ledger_day_status', dateStr);
  if (rec) { const { date: _d, ...copy } = rec; await queued(setDoc(ref, copy)); }
  else await queued(deleteDoc(ref));
}
