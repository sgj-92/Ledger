// DESIGN PREVIEW ONLY. Metro uses this file instead of homePeople.ts when the app is bundled for
// the web (`npm run preview`): Home's people (the same as home.web.ts's, and someone removed)
// and the accounts that could be added, in memory. Never part of the iPhone app.
// ?peoplefail makes adding someone fail, as a missing role would.
import type { Account, NotifKey, NotifPrefs, PeopleMember, ShareMember } from '../core/homePeople';

type Stop = () => void;
const q = typeof window !== 'undefined' ? window.location.search : '';
const ME = 'preview-owner';
const at = new Date(Date.now() - 40 * 86400000).toISOString();

let people: PeopleMember[] = [
  { uid: ME, homeId: ME, role: 'admin', status: 'active', displayName: 'Shaun', label: null, addedByUid: ME, addedAt: at },
  { uid: 'abi', homeId: ME, role: 'admin', status: 'active', displayName: 'Abi', label: null, addedByUid: ME, addedAt: at },
  { uid: 'magda', homeId: ME, role: 'member', status: 'active', displayName: 'Magda', label: 'Nanny', addedByUid: ME, addedAt: at },
  { uid: 'jo', homeId: ME, role: 'member', status: 'removed', displayName: 'Jo', label: 'Cleaner', addedByUid: ME, addedAt: at, removedByUid: ME, removedAt: at },
];
const users: Account[] = [
  { uid: ME, role: 'owner', displayName: 'Shaun' }, { uid: 'abi', role: 'partner', displayName: 'Abi' },
  { uid: 'magda', role: 'household', displayName: 'Magda' }, { uid: 'jo', role: 'household', email: 'jo@example.com' },
  { uid: 'kasia', role: 'household', displayName: 'Kasia', email: 'kasia@example.com' },
];
let prefs: NotifPrefs = {};
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function watchPeople(_h: string, cb: (l: PeopleMember[]) => void): Stop {
  const f = () => setTimeout(() => cb(people.map((m) => ({ ...m }))), 0);
  subs.add(f); f(); return () => { subs.delete(f); };
}
export async function shareMembers(): Promise<ShareMember[]> { return [{ ownerUid: ME, partnerUid: 'abi', displayName: 'Abi', ownerName: 'Shaun', active: true }]; }
export async function createHome(): Promise<void> { await new Promise((r) => setTimeout(r, 300)); }
export async function setMember(uid: string, rec: Record<string, unknown>): Promise<void> {
  await new Promise((r) => setTimeout(r, 200));
  if (/peoplefail/.test(q)) throw new Error('permission-denied');
  const m = { ...(rec as object), uid } as PeopleMember;
  people = people.some((x) => x.uid === uid) ? people.map((x) => (x.uid === uid ? m : x)) : [...people, m];
  emit();
}
export async function accounts(): Promise<Account[]> { await new Promise((r) => setTimeout(r, 300)); return users.map((u) => ({ ...u })); }
export async function loadNotifPrefs(): Promise<NotifPrefs> { return { ...prefs }; }
export async function saveNotifPref(_u: string, k: NotifKey, on: boolean): Promise<void> { prefs = { ...prefs, [k]: on }; }
