// DESIGN PREVIEW ONLY (`npm run preview`): a Google account and an Outlook calendar shown
// connected (?caloff shows neither), in memory; the calls never leave the browser.
import { CalMeta, CalPrefs } from '../core/calendars';

const off = typeof window !== 'undefined' && /caloff/.test(window.location.search);
let meta: CalMeta | null = off ? null : {
  google: {
    connected: true, account: 'shaun@gmail.example', calendars: [
      { id: 'primary', name: 'Shaun', color: '#4285f4', primary: true },
      { id: 'family', name: 'Family', color: '#33b679' },
      { id: 'holidays', name: 'Holidays in the UK', color: '#0b8043', readOnly: true },
    ],
  },
  microsoft: { connected: true, calendar: true, account: 'shaun@sj.example', calendars: [{ id: 'cal1', name: 'Calendar', color: null, primary: true }] },
  lastSyncAt: new Date(Date.now() - 12 * 60000).toISOString(), lastError: null,
};
let prefs: CalPrefs = { hidden: { 'google:holidays': true } };
const ms = new Set<(m: CalMeta | null) => void>(), ps = new Set<(p: CalPrefs) => void>();
const wait = (n: number) => new Promise((r) => setTimeout(r, n));

export function watchCalendars(cb: (m: CalMeta | null) => void): () => void { ms.add(cb); setTimeout(() => cb(meta), 0); return () => { ms.delete(cb); }; }
export function watchCalendarPrefs(cb: (p: CalPrefs) => void): () => void { ps.add(cb); setTimeout(() => cb(prefs), 0); return () => { ps.delete(cb); }; }
export async function saveCalendarPrefs(p: { hidden: Record<string, true> }): Promise<void> { prefs = p; ps.forEach((f) => f(prefs)); }

type Reply<T> = { ok: boolean; body: T & { error?: string } };
export async function googleStart(): Promise<Reply<{ url?: string }>> {
  await wait(300);
  meta = { ...(meta || {}), google: { connected: true, account: 'shaun@gmail.example', calendars: [{ id: 'primary', name: 'Shaun', color: '#4285f4', primary: true }] } };
  ms.forEach((f) => f(meta));
  return { ok: true, body: { url: 'https://accounts.google.com/o/oauth2/v2/auth?preview=1' } };
}
export async function googleDisconnect(): Promise<Reply<{ ok?: boolean }>> {
  await wait(300);
  meta = { ...(meta || {}), google: { connected: false, account: null, calendars: [] } };
  ms.forEach((f) => f(meta));
  return { ok: true, body: { ok: true } };
}
export async function calendarSync(): Promise<Reply<{ errors?: unknown[] }>> {
  await wait(600);
  meta = { ...(meta || {}), lastSyncAt: new Date().toISOString(), lastError: null };
  ms.forEach((f) => f(meta));
  return { ok: true, body: { errors: [] } };
}
