// Home's people, its setup and Shaun's notification choices (index.html createHome,
// openHomePeople, openHomeMemberSheet, openHomeAdd, notificationsSheetHtml). Pure: the records
// written are built here, key for key what firestore.rules' memberShape and
// ledger_notification_prefs allow.

export interface PeopleMember {
  uid: string; homeId: string; role: 'admin' | 'member'; status: 'active' | 'removed';
  displayName?: string; label?: string | null; addedByUid?: string; addedAt?: string;
  removedByUid?: string | null; removedAt?: string | null; updatedAt?: string;
}
// an account with an app role (ledger_users), as Shaun reads them to add someone
export interface Account { uid: string; role?: string; displayName?: string; email?: string }
// the active Partner Sharing record, if any (ledger_share_members)
export interface ShareMember { ownerUid?: string; partnerUid?: string; displayName?: string; ownerName?: string; active?: boolean }
export type NotifPrefs = { currentFocus?: boolean; partner?: boolean; homeOversight?: boolean };
export type NotifKey = 'currentFocus' | 'partner' | 'homeOversight';

const NAME_MAX = 40;

// ---- setting Home up ----
export function shareMemberOf(list: ShareMember[]): ShareMember | null {
  return list.find((m) => m.active) || list[0] || null;
}
export function homeSetup(me: string, share: ShareMember | null, displayName: string | null | undefined, now: string): {
  home: Record<string, unknown>; members: { uid: string; rec: Record<string, unknown> }[];
} {
  const myName = (share && share.ownerName) || displayName || 'Me';
  const members = [{ uid: me, rec: { homeId: me, role: 'admin', status: 'active', displayName: myName.slice(0, NAME_MAX), label: null, addedByUid: me, addedAt: now, updatedAt: now } }];
  if (share && share.active && share.partnerUid) {
    members.push({ uid: share.partnerUid, rec: { homeId: me, role: 'admin', status: 'active', displayName: (share.displayName || 'Partner').slice(0, NAME_MAX), label: null, addedByUid: me, addedAt: now, updatedAt: now } });
  }
  return { home: { name: 'Home', ownerUid: me, createdAt: now, updatedAt: now }, members };
}

// ---- the people ----
// active first, then admins; anyone removed shows only to Shaun
export function peopleRows(members: PeopleMember[], owner: boolean): PeopleMember[] {
  return members.filter((m) => owner || m.status === 'active').slice()
    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'active' ? -1 : 1) || (a.role === b.role ? 0 : a.role === 'admin' ? -1 : 1));
}
export const personTitle = (m: PeopleMember, me: string) => (m.displayName || '') + (m.uid === me ? ' (you)' : '');
export function personMeta(m: PeopleMember): string {
  return [m.label, m.role === 'admin' ? 'Admin — sees every request' : 'Sees the requests they’re in', m.status === 'removed' ? 'Removed' : ''].filter(Boolean).join(' · ');
}
export const memberSub = (m: PeopleMember) => (m.role === 'admin' ? 'Admin' : m.label || 'Member');
export const canManage = (m: PeopleMember, me: string, owner: boolean) => owner && m.uid !== me;

// the whole record, as the web sets it: every allowed key from the stored one, and nothing else
function memberBase(m: PeopleMember, me: string, now: string): Record<string, unknown> {
  return { homeId: m.homeId, role: m.role, displayName: m.displayName, label: m.label || null, addedByUid: m.addedByUid || me, addedAt: m.addedAt || now, updatedAt: now };
}
export const removedMember = (m: PeopleMember, me: string, now: string) => ({ ...memberBase(m, me, now), status: 'removed', removedByUid: me, removedAt: now });
export const restoredMember = (m: PeopleMember, me: string, now: string) => ({ ...memberBase(m, me, now), status: 'active', removedByUid: null, removedAt: null });

// who can be added: an account with the household or partner role, not already active at Home
export function candidates(accounts: Account[], members: PeopleMember[]): Account[] {
  const at: Record<string, boolean> = {};
  members.forEach((m) => { if (m.status === 'active') at[m.uid] = true; });
  return accounts.filter((u) => (u.role === 'household' || u.role === 'partner') && !at[u.uid]);
}
export const accountTitle = (u: Account) => u.displayName || u.email || u.uid;
export const accountMeta = (u: Account) => (u.role === 'partner' ? 'Partner account · admin' : 'Household account') + (u.email ? ' · ' + u.email : '');

export function newMember(homeId: string, me: string, chosen: Account | null, name: string, label: string, now: string):
  { ok: true; rec: Record<string, unknown> } | { ok: false; err: string } {
  const n = name.trim(), l = label.trim();
  if (!chosen) return { ok: false, err: 'Choose who to add.' };
  if (!n) return { ok: false, err: 'Add their name.' };
  return { ok: true, rec: {
    homeId, role: chosen.role === 'partner' ? 'admin' : 'member', status: 'active',
    displayName: n.slice(0, NAME_MAX), label: l ? l.slice(0, NAME_MAX) : null, addedByUid: me, addedAt: now, updatedAt: now,
  } };
}

// ---- notifications (ledger_notification_prefs/<uid>) ----
// Requests between others is off unless turned on; the rest are on unless turned off
export const prefOn = (p: NotifPrefs, k: NotifKey) => (k === 'homeOversight' ? p[k] === true : p[k] !== false);
export const prefPatch = (k: NotifKey, on: boolean, now: string): Record<string, unknown> => ({ [k]: !!on, updatedAt: now });
export function notifOptions(admin: boolean): { key: NotifKey; title: string; sub: string }[] {
  const out: { key: NotifKey; title: string; sub: string }[] = [
    { key: 'currentFocus', title: 'Current focus', sub: 'When you set it on one device, your others show it.' },
    { key: 'partner', title: 'Requests & updates', sub: 'A request for you, something added to one you’re in, or yours planned, done or passed on.' },
  ];
  if (admin) out.push({ key: 'homeOversight', title: 'Requests between others', sub: 'When someone else asks something at Home, and when it’s done. Off unless you turn it on.' });
  return out;
}
