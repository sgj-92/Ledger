// The web preview's day records: in memory, seeded like firebase.web's watchDayStatus, so
// Catch-up's own writes show while the page is open.
import { addDays, todayStr } from '../core/dates';

type Days = Record<string, Record<string, unknown>>;
const T0 = todayStr();
const empty = typeof window !== 'undefined' && /empty/.test(window.location.search);
let days: Days = empty ? {} : {
  [addDays(T0, -1)]: { status: 'completed', closedAt: addDays(T0, -1) + 'T21:40:00' }, [addDays(T0, -2)]: { status: 'partial' }, [addDays(T0, -4)]: { status: 'disrupted' },
};
const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());

export function watchDayRecords(from: string, to: string, cb: (d: Days) => void, _e: (e: unknown) => void): () => void {
  const f = () => { const out: Days = {}; Object.keys(days).forEach((k) => { if (k >= from && k <= to) out[k] = days[k]; }); cb(out); };
  subs.add(f); setTimeout(f, 0); return () => { subs.delete(f); };
}
export async function saveDayStatus(dateStr: string, patch: Record<string, unknown>): Promise<void> {
  const { date: _d, ...data } = patch;
  days = { ...days, [dateStr]: { ...(days[dateStr] || {}), ...data, updatedAt: new Date().toISOString() } }; ping();
}
export async function restoreDayRecord(dateStr: string, rec: Record<string, unknown> | null): Promise<void> {
  const next = { ...days };
  if (rec) next[dateStr] = rec; else delete next[dateStr];
  days = next; ping();
}
