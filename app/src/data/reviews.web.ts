// The web preview's stand-in: the records land in the in-memory lists, so the sheets and Me
// re-render as they would from Firestore.
import * as fb from './firebase';

const put = (name: string, id: string, rec: Record<string, unknown>) => fb.setRecord(name as fb.CommsName, id, rec);
export async function saveWeek(ws: string, rec: Record<string, unknown>): Promise<void> { await put('ledger_weeks', ws, rec); }
export async function saveQuarter(q: string, rec: Record<string, unknown>): Promise<void> { await put('ledger_quarters', q, rec); }
