// Ledger's own Cloud Functions, called as the signed-in person, the way the web app calls
// them: a POST with the Firebase ID token (Authorization: Bearer …), which the function
// verifies. Nothing here holds a secret; the Anthropic key stays in Secret Manager, and
// Microsoft's tokens stay on the server (`connections`).
import { getApp } from '@react-native-firebase/app';
import { getAuth } from '@react-native-firebase/auth';

const REGION = 'us-central1';
const PROJECT = 'ledger-6aec3';

export type ServerFn = 'assistant' | 'connections' | 'wordKept';
export interface ServerReply<T> { ok: boolean; status: number; body: T | null }

// ok false with status 0: there was no answer at all (offline, or the call failed)
export async function callServer<T = Record<string, unknown>>(name: ServerFn, body: Record<string, unknown>): Promise<ServerReply<T>> {
  const user = getAuth(getApp()).currentUser;
  if (!user) return { ok: false, status: 401, body: null };
  try {
    const token = await user.getIdToken();
    const r = await fetch('https://' + REGION + '-' + PROJECT + '.cloudfunctions.net/' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    });
    let b: T | null = null;
    try { b = (await r.json()) as T; } catch { b = null; }
    return { ok: r.ok, status: r.status, body: b };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}
