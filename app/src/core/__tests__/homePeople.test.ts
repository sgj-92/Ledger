import {
  accountMeta, candidates, canManage, homeSetup, memberSub, newMember, notifOptions, peopleRows, personMeta, personTitle, prefOn, prefPatch,
  removedMember, restoredMember, shareMemberOf,
} from '../homePeople';
import type { PeopleMember } from '../homePeople';

const NOW = '2026-12-16T10:00:00.000Z';
const ME = 'shaun';
const M = (x: Partial<PeopleMember>): PeopleMember => ({ uid: 'x', homeId: ME, role: 'member', status: 'active', displayName: 'X', ...x });

describe('setting Home up', () => {
  it('makes the home and Shaun as an active admin, with the partner too when sharing is active', () => {
    const share = shareMemberOf([{ partnerUid: 'old', active: false }, { partnerUid: 'abi', displayName: 'Abi', ownerName: 'Shaun J', active: true }]);
    const x = homeSetup(ME, share, 'Shaun', NOW);
    expect(x.home).toEqual({ name: 'Home', ownerUid: ME, createdAt: NOW, updatedAt: NOW });
    expect(x.members).toEqual([
      { uid: ME, rec: { homeId: ME, role: 'admin', status: 'active', displayName: 'Shaun J', label: null, addedByUid: ME, addedAt: NOW, updatedAt: NOW } },
      { uid: 'abi', rec: { homeId: ME, role: 'admin', status: 'active', displayName: 'Abi', label: null, addedByUid: ME, addedAt: NOW, updatedAt: NOW } },
    ]);
  });
  it('without an active partner, only Shaun, named from his account or "Me"', () => {
    expect(homeSetup(ME, shareMemberOf([{ partnerUid: 'old', active: false }]), null, NOW).members.map((m) => m.uid)).toEqual([ME]);
    expect(homeSetup(ME, null, null, NOW).members[0].rec.displayName).toBe('Me');
    expect(homeSetup(ME, null, 'A'.repeat(60), NOW).members[0].rec.displayName).toHaveLength(40);
  });
});

describe('the people', () => {
  const list = [M({ uid: 'jo', status: 'removed', displayName: 'Jo' }), M({ uid: 'magda', label: 'Nanny', displayName: 'Magda' }), M({ uid: ME, role: 'admin', displayName: 'Shaun' })];
  it('active first, then admins; anyone removed only for the owner', () => {
    expect(peopleRows(list, true).map((m) => m.uid)).toEqual([ME, 'magda', 'jo']);
    expect(peopleRows(list, false).map((m) => m.uid)).toEqual([ME, 'magda']);
  });
  it('says each as the web does', () => {
    expect(personTitle(list[2], ME)).toBe('Shaun (you)');
    expect(personMeta(list[1])).toBe('Nanny · Sees the requests they’re in');
    expect(personMeta(list[0])).toBe('Sees the requests they’re in · Removed');
    expect(personMeta(list[2])).toBe('Admin — sees every request');
    expect(memberSub(list[1])).toBe('Nanny');
    expect(memberSub(M({}))).toBe('Member');
    expect(canManage(list[2], ME, true)).toBe(false);
    expect(canManage(list[1], ME, false)).toBe(false);
  });
  it('removes and restores with the whole record and only memberShape keys', () => {
    const m = M({ uid: 'magda', displayName: 'Magda', label: 'Nanny', addedByUid: ME, addedAt: '2026-01-01' });
    const r = removedMember(m, ME, NOW);
    expect(r).toEqual({ homeId: ME, role: 'member', displayName: 'Magda', label: 'Nanny', addedByUid: ME, addedAt: '2026-01-01', updatedAt: NOW, status: 'removed', removedByUid: ME, removedAt: NOW });
    expect(restoredMember({ ...m, status: 'removed' }, ME, NOW)).toMatchObject({ status: 'active', removedByUid: null, removedAt: null });
    const allowed = ['homeId', 'role', 'status', 'displayName', 'label', 'addedByUid', 'addedAt', 'removedByUid', 'removedAt', 'updatedAt'];
    Object.keys(r).forEach((k) => expect(allowed).toContain(k));
  });
});

describe('adding someone', () => {
  const accts = [{ uid: ME, role: 'owner' }, { uid: 'abi', role: 'partner', displayName: 'Abi' }, { uid: 'magda', role: 'household' }, { uid: 'kas', role: 'household', email: 'k@x.com' }];
  it('offers household and partner accounts not already active at Home', () => {
    const at = [M({ uid: 'magda' }), M({ uid: 'kas', status: 'removed' })];
    expect(candidates(accts, at).map((u) => u.uid)).toEqual(['abi', 'kas']);
    expect(accountMeta(accts[1])).toBe('Partner account · admin');
    expect(accountMeta(accts[3])).toBe('Household account · k@x.com');
  });
  it('needs someone and a name; a partner joins as an admin', () => {
    expect(newMember(ME, ME, null, 'A', '', NOW)).toEqual({ ok: false, err: 'Choose who to add.' });
    expect(newMember(ME, ME, accts[2], '  ', '', NOW)).toEqual({ ok: false, err: 'Add their name.' });
    expect(newMember(ME, ME, accts[1], ' Abi ', '', NOW)).toEqual({ ok: true, rec: { homeId: ME, role: 'admin', status: 'active', displayName: 'Abi', label: null, addedByUid: ME, addedAt: NOW, updatedAt: NOW } });
    const r = newMember(ME, ME, accts[2], 'Magda', 'Nanny', NOW);
    expect(r.ok && r.rec.role).toBe('member');
    expect(r.ok && r.rec.label).toBe('Nanny');
  });
});

describe('notifications', () => {
  it('Requests between others is off unless on; the rest on unless off', () => {
    expect(prefOn({}, 'partner')).toBe(true);
    expect(prefOn({ partner: false }, 'partner')).toBe(false);
    expect(prefOn({}, 'homeOversight')).toBe(false);
    expect(prefOn({ homeOversight: true }, 'homeOversight')).toBe(true);
  });
  it('an admin also chooses Requests between others; the patch has only allowed keys', () => {
    expect(notifOptions(false).map((o) => o.key)).toEqual(['currentFocus', 'partner']);
    expect(notifOptions(true).map((o) => o.key)).toEqual(['currentFocus', 'partner', 'homeOversight']);
    expect(prefPatch('partner', false, NOW)).toEqual({ partner: false, updatedAt: NOW });
  });
});
