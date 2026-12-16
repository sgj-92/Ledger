// DESIGN PREVIEW ONLY (`npm run preview`): Microsoft 365 is shown connected unless the page's
// address has ?msoff, and the calls never leave the browser.
import { MsConn, MsFound } from '../core/commsMs';

let conn: MsConn | null = typeof window !== 'undefined' && /msoff/.test(window.location.search)
  ? { connected: false, account: null }
  : { connected: true, account: 'shaun@sj.example', lastPullAt: null };
const subs = new Set<(c: MsConn | null) => void>();
const tell = () => subs.forEach((f) => f(conn));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function watchMsConn(cb: (c: MsConn | null) => void): () => void {
  subs.add(cb); setTimeout(() => cb(conn), 0);
  return () => { subs.delete(cb); };
}
type Reply<T> = { ok: boolean; body: T & { error?: string } };
export async function msStart(): Promise<Reply<{ url?: string }>> {
  await wait(300);
  conn = { connected: true, account: 'shaun@sj.example', lastPullAt: null }; tell();
  return { ok: true, body: { url: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?preview=1' } };
}
export async function msDisconnect(): Promise<Reply<{ ok?: boolean }>> {
  await wait(300);
  conn = { connected: false, account: null, lastPullAt: null }; tell();
  return { ok: true, body: { ok: true } };
}
let pulls = 0;
export async function msPull(): Promise<Reply<{ found?: MsFound[]; errors?: string[] }>> {
  await wait(500);
  pulls++;
  const at = new Date().toISOString();
  const found: MsFound[] = pulls === 1
    ? [{ source: 'mail', key: 'ms-mail:c1:' + at, name: 'Priya Shah', at }, { source: 'teams', key: 'ms-chat:t1:' + at, name: 'Kori Lane (S&J ops)', at }]
    : [];
  conn = { ...(conn || {}), connected: true, lastPullAt: at }; tell();
  return { ok: true, body: { found, errors: pulls === 1 ? [] : ['teams'] } };
}
