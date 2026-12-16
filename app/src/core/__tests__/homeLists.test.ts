import type { HomeCtx, HomeItem, HomeReq } from '../home';
import {
  bulkDefaultFor, bulkDoneToast, bulkRequestDoc, bulkSummary, bulkWhenLabel, canMoveLeft, carriedLabel, chunks, comingRepeats, dailyCfgWrite, listFor, listIdeas,
  movedItemDoc, moveComment, moveTargetDoc, moveToast, newListDoc, reqDay, repeatDays, repeatDoc, watchDocId, whenKind,
} from '../homeLists';

const T = '2026-12-16'; // a Wednesday
const ctx = (me = 'shaun', admin = true): HomeCtx => ({
  me, admin, today: T, members: [
    { uid: 'shaun', homeId: 'h', role: 'admin', status: 'active', displayName: 'Shaun' },
    { uid: 'abi', homeId: 'h', role: 'admin', status: 'active', displayName: 'Abi' },
    { uid: 'magda', homeId: 'h', role: 'member', status: 'active', displayName: 'Magda' },
  ],
});
const req = (x: Partial<HomeReq>): HomeReq => ({ id: 'r', homeId: 'h', text: 'Shop', requesterUid: 'abi', assigneeUid: 'magda', status: 'requested', ...x });
const item = (x: Partial<HomeItem>): HomeItem => ({ id: 'i', text: 'Milk', done: false, order: 1, ...x });

describe('lists', () => {
  it('offers the ideas not yet made, and makes a list as the rule wants it', () => {
    expect(listIdeas([req({ text: 'food shopping', kind: 'list' })])).toEqual(['Food plan for the week']);
    const d = newListDoc('h', 'shaun', '  Food   shopping ', true, 'now');
    expect(d).toMatchObject({ text: 'Food shopping', kind: 'list', pinned: true, visibility: 'home', requestedTiming: 'none', requestedDate: null, participants: ['shaun'], readAt: { shaun: 'now' } });
    expect(Object.keys(d)).not.toContain('plannedDate');
  });
});

describe('daily tasks', () => {
  it('builds the setup on the record as it is', () => {
    expect(dailyCfgWrite(true, 'h', 'magda', 'shaun', 'Europe/London', 'now', { notifyTime: null })).toEqual({ mode: 'update', data: { updatedAt: 'now', updatedByUid: 'shaun', notifyTime: null } });
    const n = dailyCfgWrite(false, 'h', 'magda', 'shaun', 'Europe/London', 'now', { status: 'active', notifyTime: '07:00' });
    expect(n.mode).toBe('set');
    expect(n.data).toMatchObject({ homeId: 'h', uid: 'magda', status: 'active', notifyTime: '07:00', timezone: 'Europe/London', createdByUid: 'shaun' });
  });
  it('makes a repeat daily or on its weekdays, keeping who made it and when it started', () => {
    expect(repeatDoc(null, 'Hoover', [1, 2, 3, 4, 5, 6, 0], false, 'shaun', 'now', T).schedule).toEqual({ freq: 'daily', startDate: T });
    const rep = { id: 'p', text: 'x', createdByUid: 'abi', createdAt: 'then', schedule: { freq: 'weekdays', days: [1], startDate: '2026-11-01' } };
    const d = repeatDoc(rep, ' Beds ', [4, 1], true, 'shaun', 'now', T);
    expect(d).toEqual({ createdByUid: 'abi', createdAt: 'then', text: 'Beds', schedule: { freq: 'weekdays', days: [1, 4], startDate: '2026-11-01' }, starred: true, updatedAt: 'now', updatedByUid: 'shaun' });
    expect(repeatDays(rep)).toEqual([1]);
    expect(repeatDays(null)).toHaveLength(7);
  });
  it('shows the repeats a future day will bring, not ones already on it', () => {
    const reps = [
      { id: 'a', text: 'Washing', schedule: { freq: 'daily', startDate: '2026-12-01' } },
      { id: 'b', text: 'Beds', schedule: { freq: 'weekdays', days: [4], startDate: '2026-12-01' } },
    ];
    expect(comingRepeats(reps, [], '2026-12-17', T).map((x) => x.id)).toEqual(['a', 'b']);
    expect(comingRepeats(reps, [item({ repeatId: 'a' })], '2026-12-17', T).map((x) => x.id)).toEqual(['b']);
    expect(comingRepeats(reps, [], T, T)).toEqual([]);
  });
});

describe('several at once', () => {
  it('starts with the one helper for an admin, and with yourself otherwise', () => {
    expect(bulkDefaultFor(ctx(), ctx().members)).toBe('magda');
    expect(bulkDefaultFor(ctx('magda', false), ctx().members)).toBe('magda');
  });
  it('says the day as Ledger does', () => {
    expect(bulkWhenLabel({ kind: 'today' }, T)).toBe('Today');
    expect(bulkWhenLabel(null, T)).toBe('No date');
    expect(bulkWhenLabel({ kind: 'date', date: '2026-12-17' }, T)).toBe('Tomorrow');
    expect(whenKind({ kind: 'date', date: '2026-12-17' }, T)).toBe('tomorrow');
    expect(whenKind({ kind: 'date', date: '2026-12-17', chosen: true }, T)).toBe('date');
  });
  it('makes each request with its own person and day, or the list’s', () => {
    const row = { id: 'x', text: ' Bins ', forUid: null, when: null, saved: false };
    const d = bulkRequestDoc('h', 'shaun', row, 'magda', { kind: 'date', date: '2026-12-18' }, 'before pickup', 'guests', 'now');
    expect(d).toMatchObject({ text: 'Bins', assigneeUid: 'magda', requesterUid: 'shaun', participants: ['shaun', 'magda'], visibility: 'private',
      requestedTiming: 'date', requestedDate: '2026-12-18', note: 'before pickup', why: 'guests' });
    const mine = bulkRequestDoc('h', 'shaun', { ...row, forUid: 'shaun', when: { kind: 'none' } }, 'magda', { kind: 'today' }, '', '', 'now');
    expect(mine).toMatchObject({ visibility: 'home', participants: ['shaun'], requestedTiming: 'none', note: null });
    expect(mine).not.toHaveProperty('why');
  });
  it('words the summary, the button and the toast', () => {
    const rows = [{ id: 'a', text: 'A', forUid: null, when: null, saved: false }, { id: 'b', text: 'B', forUid: 'shaun', when: null, saved: false }];
    expect(bulkSummary('shaun', rows, 'magda', 'x')).toEqual({ n: 2, sub: '2 requests · “x”', save: 'Create 2 requests' });
    expect(bulkSummary('shaun', rows, 'shaun', '').save).toBe('Add 2 tasks');
    expect(bulkDoneToast(ctx(), rows, 'magda', (u) => (u === 'shaun' ? 'You' : u === 'magda' ? 'Magda' : u))).toBe('2 requests sent to Magda and you');
    expect(bulkDoneToast(ctx(), [rows[1]], 'shaun', () => 'You')).toBe('1 task added to Home');
    expect(chunks([1, 2, 3, 4, 5, 6, 7], 5)).toEqual([[1, 2, 3, 4, 5], [6, 7]]);
  });
});

describe('moving items to another day', () => {
  it('finds that day’s list between the same two people', () => {
    const r = req({ id: 'r', hasChecklist: true, requestedTiming: 'date', requestedDate: T });
    const other = req({ id: 'o', hasChecklist: true, requestedTiming: 'date', requestedDate: '2026-12-17' });
    expect(listFor(ctx(), r, '2026-12-17', [r, other])!.id).toBe('o');
    expect(listFor(ctx(), r, '2026-12-17', [r, { ...other, assigneeUid: 'abi' }])).toBeNull();
    expect(reqDay(req({ requestedTiming: 'week' }))).toBeNull();
  });
  it('makes a new list like this one, and keeps an item’s star and where a daily task came from', () => {
    const d = moveTargetDoc(req({ why: 'guests', visibility: 'home' }), 'shaun', '2026-12-17', 'now');
    expect(d).toMatchObject({ requestedTiming: 'date', requestedDate: '2026-12-17', requesterUid: 'abi', assigneeUid: 'magda', createdByUid: 'shaun',
      participants: ['abi', 'magda', 'shaun'], visibility: 'home', hasChecklist: true, why: 'guests' });
    expect(movedItemDoc(item({ starred: true, repeatId: 'p' }), 4, 'shaun', 'now', null)).toMatchObject({ order: 4, starred: true });
    expect(movedItemDoc(item({ starred: true, repeatId: 'p' }), 4, 'shaun', 'now', null)).not.toHaveProperty('repeatId');
    expect(movedItemDoc(item({ repeatId: 'p' }), 1, 'shaun', 'now', T)).toMatchObject({ repeatId: 'p', carriedFrom: T });
    expect(movedItemDoc(item({ carriedFrom: '2026-12-14' }), 1, 'shaun', 'now', T)).toMatchObject({ carriedFrom: '2026-12-14' });
  });
  it('says what moved', () => {
    expect(moveToast(1, false, '2026-12-17', T)).toBe('1 item moved to tomorrow');
    expect(moveToast(3, true, '2026-12-17', T)).toBe('3 tasks moved to tomorrow');
    expect(moveComment(['Milk', 'Eggs'], '2026-12-17', T)).toBe('Moved to tomorrow: Milk, Eggs');
    expect(carriedLabel('2026-12-15', T)).toBe('From yesterday');
  });
  it('offers “what’s left to tomorrow” on a day’s list, not a standing list or tomorrow’s', () => {
    expect(canMoveLeft(req({ requestedTiming: 'date', requestedDate: T }), 2, true, T)).toBe(true);
    expect(canMoveLeft(req({ kind: 'list' }), 2, true, T)).toBe(false);
    expect(canMoveLeft(req({ requestedTiming: 'date', requestedDate: '2026-12-17' }), 2, true, T)).toBe(false);
    expect(canMoveLeft(req({ status: 'done' }), 2, true, T)).toBe(false);
  });
  it('names a watch as the rule wants', () => {
    expect(watchDocId('shaun', 'r1', null)).toBe('shaun_r1_all');
    expect(watchDocId('shaun', 'r1', 'i2')).toBe('shaun_r1_i2');
  });
});
