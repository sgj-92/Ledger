// Connected calendars: what the server says is connected (ledger_meta/calendars, read only), the
// one setting (ledger_meta/calendarPrefs `hidden`, written as that one field so the calendars shared
// with Home are kept; the server's
// onCalendarPrefsWritten follows it), and the calls to Ledger's `connections` function as the
// signed-in owner (google_start, google_disconnect, calendar_sync). Microsoft's sign-in is the
// Comms one (data/commsMs.ts msStart), which asks for the calendar too.
import { doc, onSnapshot, setDoc } from '@react-native-firebase/firestore';

import { db, queued } from './firebase';
import { callServer } from './server';
import { CalMeta, CalPrefs } from '../core/calendars';

export function watchCalendars(cb: (m: CalMeta | null) => void): () => void {
  return onSnapshot(doc(db(), 'ledger_meta', 'calendars'), (snap) => cb((snap.data() as CalMeta | undefined) || null), () => cb(null));
}
export function watchCalendarPrefs(cb: (p: CalPrefs) => void): () => void {
  return onSnapshot(doc(db(), 'ledger_meta', 'calendarPrefs'), (snap) => cb((snap.data() as CalPrefs | undefined) || {}), () => cb({}));
}
export const saveCalendarPrefs = (p: { hidden: Record<string, true> }) => queued(setDoc(doc(db(), 'ledger_meta', 'calendarPrefs'), p, { mergeFields: ['hidden'] }));

type Reply<T> = { ok: boolean; body: T & { error?: string } };
async function call<T>(action: string): Promise<Reply<T>> {
  const r = await callServer<T & { error?: string }>('connections', { action });
  if (r.status === 0) return { ok: false, body: { error: 'Couldn’t reach Ledger. Check your connection.' } as T & { error?: string } };
  return { ok: r.ok, body: (r.body || {}) as T & { error?: string } };
}
export const googleStart = () => call<{ url?: string }>('google_start');
export const googleDisconnect = () => call<{ ok?: boolean }>('google_disconnect');
export const calendarSync = () => call<{ errors?: unknown[] }>('calendar_sync');
