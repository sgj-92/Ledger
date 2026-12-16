// The reviews' own records, each saved whole (the caller builds it on a deep copy of the
// stored one, as index.html's saveWeekPatch and saveQuarterPatch do): ledger_weeks/<week
// start> and ledger_quarters/<quarter>. Owner-only, behind the owner gate like the weeks.
import { doc, setDoc } from '@react-native-firebase/firestore';
import { db, queued } from './firebase';

export async function saveWeek(ws: string, rec: Record<string, unknown>): Promise<void> {
  await queued(setDoc(doc(db(), 'ledger_weeks', ws), rec));
}
export async function saveQuarter(q: string, rec: Record<string, unknown>): Promise<void> {
  await queued(setDoc(doc(db(), 'ledger_quarters', q), rec));
}
