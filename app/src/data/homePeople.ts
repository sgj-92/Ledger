// Home's setup, its people and Shaun's notification choices (index.html createHome,
// openHomeMemberSheet, openHomeAdd, loadNotifPrefs, saveNotifPref). Only the owner adds and
// removes people; a member record is written whole, with exactly memberShape's keys (core/
// homePeople.ts builds them). Writes are awaited, so a refusal can be said where it happened.
import { collection, doc, getDocs, getDoc, onSnapshot, query, setDoc, where, writeBatch } from '@react-native-firebase/firestore';

import { db } from './firebase';
import type { Account, NotifKey, NotifPrefs, PeopleMember, ShareMember } from '../core/homePeople';
import { prefPatch } from '../core/homePeople';

type Stop = () => void;
const MEMBERS = 'ledger_home_members';

export function watchPeople(homeId: string, cb: (l: PeopleMember[]) => void): Stop {
  return onSnapshot(query(collection(db(), MEMBERS), where('homeId', '==', homeId)),
    (s) => cb(s.docs.map((d) => ({ ...(d.data() as object), uid: d.id }) as PeopleMember)), () => {});
}

// his Partner Sharing records (owner-readable), for the partner who joins Home as an admin
export async function shareMembers(me: string): Promise<ShareMember[]> {
  try {
    const s = await getDocs(query(collection(db(), 'ledger_share_members'), where('ownerUid', '==', me)));
    return s.docs.map((d) => d.data() as ShareMember);
  } catch { return []; }
}

export async function createHome(me: string, home: Record<string, unknown>, members: { uid: string; rec: Record<string, unknown> }[]): Promise<void> {
  await setDoc(doc(db(), 'ledger_homes', me), home);
  const b = writeBatch(db());
  members.forEach((m) => b.set(doc(db(), MEMBERS, m.uid), m.rec));
  await b.commit();
}

export const setMember = (uid: string, rec: Record<string, unknown>) => setDoc(doc(db(), MEMBERS, uid), rec);

export async function accounts(): Promise<Account[]> {
  const s = await getDocs(collection(db(), 'ledger_users'));
  return s.docs.map((d) => ({ ...(d.data() as object), uid: d.id }) as Account);
}

export async function loadNotifPrefs(uid: string): Promise<NotifPrefs> {
  try { const d = await getDoc(doc(db(), 'ledger_notification_prefs', uid)); return d.exists() ? ((d.data() || {}) as NotifPrefs) : {}; } catch { return {}; }
}
export const saveNotifPref = (uid: string, k: NotifKey, on: boolean) =>
  setDoc(doc(db(), 'ledger_notification_prefs', uid), prefPatch(k, on, new Date().toISOString()), { merge: true });
