// Outlook & Teams for the sweep: whether Microsoft 365 is connected (ledger_meta/connections,
// which the server writes; the sign-in's tokens stay on the server, where no page can read
// them), and the calls to Ledger's `connections` function, as the signed-in owner.
import { doc, onSnapshot } from '@react-native-firebase/firestore';

import { db } from './firebase';
import { callServer } from './server';
import { MsConn, MsFound } from '../core/commsMs';

export function watchMsConn(cb: (c: MsConn | null) => void): () => void {
  return onSnapshot(doc(db(), 'ledger_meta', 'connections'), (snap) => {
    const d = snap.data() as { microsoft?: MsConn } | undefined;
    cb((d && d.microsoft) || null);
  }, () => cb(null));
}

type Reply<T> = { ok: boolean; body: T & { error?: string } };
async function call<T>(action: string): Promise<Reply<T>> {
  const r = await callServer<T & { error?: string }>('connections', { action });
  if (r.status === 0) return { ok: false, body: { error: 'Couldn’t reach Ledger. Check your connection.' } as T & { error?: string } };
  return { ok: r.ok, body: (r.body || {}) as T & { error?: string } };
}
export const msStart = () => call<{ url?: string }>('start');
export const msDisconnect = () => call<{ ok?: boolean }>('disconnect');
export const msPull = () => call<{ found?: MsFound[]; errors?: string[]; since?: string }>('pull');
