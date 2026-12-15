import {
  HomeCtx, HomeReq, activityLine, attention, counts, dailyId, dailyRowMeta, due, dueLabel, eventText, filtered, forToday, kicker, listLines,
  listMeta, mealPatch, mealsMonday, mealsPin, mealsRange, newRequestDoc, nextDue, ongoingMeta, overdue, passTargets, scheduleLabel, settleAsker,
  sortItems, statusLabel, summary, tickPatch, unread, wanted,
} from '../home';

const members = [
  { uid: 'S', homeId: 'S', role: 'admin' as const, status: 'active' as const, displayName: 'Shaun' },
  { uid: 'A', homeId: 'S', role: 'admin' as const, status: 'active' as const, displayName: 'Abi' },
  { uid: 'M', homeId: 'S', role: 'member' as const, status: 'active' as const, displayName: 'Magda', label: 'Nanny' },
];
const c: HomeCtx = { me: 'S', members, today: '2026-12-15', admin: true };   // a Tuesday
const req = (o: Partial<HomeReq>): HomeReq => ({ id: 'r', homeId: 'S', text: 'Bins out', requesterUid: 'A', assigneeUid: 'S', createdByUid: 'A', status: 'requested', participants: ['A', 'S'], createdAt: '2026-12-15T09:00:00', ...o });

test('due days and where a request shows', () => {
  expect(due(req({ requestedTiming: 'today' }))).toBe('2026-12-15');
  expect(due(req({ requestedTiming: 'week' }))).toBe('2026-12-20');                 // Monday weeks: Sunday
  expect(due(req({ requestedTiming: 'week' }), 'sunday')).toBe('2026-12-19');
  expect(due(req({ requestedTiming: 'date', requestedDate: '2026-12-18', plannedDate: '2026-12-17' }))).toBe('2026-12-17');
  expect(forToday(c, req({ requestedTiming: 'today' }))).toBe(true);
  expect(forToday(c, req({ requestedTiming: 'week', plannedDate: null }))).toBe(false);
  expect(forToday(c, req({ status: 'in_progress', requestedTiming: 'none' }))).toBe(true);
  expect(overdue(c, req({ requestedTiming: 'date', requestedDate: '2026-12-14' }))).toBe(true);
  expect(dueLabel(c, req({ requestedTiming: 'date', requestedDate: '2026-12-14' }))).toBe('Overdue · Mon 14 Dec');
  expect(dueLabel(c, req({ requestedTiming: 'week' }))).toBe('This week');
  expect(dueLabel(c, req({ requestedTiming: 'date', requestedDate: '2026-12-16' }))).toBe('Tomorrow');
  expect(dueLabel(c, req({ requestedTiming: 'date', requestedDate: '2026-12-18' }))).toBe('Friday');
});

test('labels, kicker, unread and attention', () => {
  expect(statusLabel(req({}), c.today)).toBe('Requested');
  expect(statusLabel(req({ status: 'planned', plannedDate: '2026-12-16' }), c.today)).toBe('Planned tomorrow');
  expect(statusLabel(req({ status: 'planned', plannedDate: '2026-12-10' }), c.today)).toBe('On the list');
  expect(statusLabel(req({ assigneeUid: null }), c.today)).toBe('Anyone can take it');
  expect(kicker(c, req({}))).toBe('From Abi');
  expect(kicker(c, req({ requesterUid: 'S', createdByUid: 'S', assigneeUid: 'M' }))).toBe('For Magda');
  expect(kicker(c, req({ requesterUid: 'A', assigneeUid: 'M', createdByUid: 'S' }))).toBe('Abi → Magda · added by you');
  expect(kicker(c, req({ requesterUid: 'S', assigneeUid: 'S', createdByUid: 'S' }))).toBe('Your task');
  const r = req({ latestCommentByUid: 'A', latestCommentAt: '2026-12-15T10:00:00', readAt: { S: '2026-12-15T09:00:00' } });
  expect(unread(c, r)).toBe(true);
  expect(unread(c, { ...r, readAt: { S: '2026-12-15T11:00:00' } })).toBe(false);
  expect(attention(c, [req({}), req({ id: 'o', requesterUid: 'S', createdByUid: 'S' })])).toBe(1);
});

test('counts and filters', () => {
  const list = [req({ id: 'a' }), req({ id: 'b', assigneeUid: 'M', requestedTiming: 'date', requestedDate: '2026-12-01' }), req({ id: 'c', status: 'done' })];
  expect(counts(c, list)).toEqual({ mine: 1, others: 1, overdue: 1 });
  expect(counts(c, list, { a: 1 }).mine).toBe(0);
  expect(filtered(c, list, 'others').map((r) => r.id)).toEqual(['b']);
  expect(filtered(c, list, 'all')).toHaveLength(3);
});

test('history and activity words', () => {
  const now = new Date('2026-12-15T12:00:00');
  expect(activityLine(c, req({ latestUpdateType: 'status', status: 'done', latestUpdateByUid: 'M', latestUpdateAt: '2026-12-15T11:30:00' }), now)).toBe('Magda completed it · 30m');
  expect(eventText(c, { type: 'status', actorUid: 'A', at: now, metadata: { status: 'done', forUid: 'M' } }, req({}))).toBe('Abi marked it done for Magda ✓');
  expect(eventText(c, { type: 'created', actorUid: 'A', at: now }, req({}))).toBe('Asked by Abi');
  expect(eventText(c, { type: 'reassigned', actorUid: 'A', at: now, metadata: { fromUid: 'A', toUid: 'S' } }, req({}))).toBe('Abi passed it to you');
  expect(eventText(c, { type: 'cant_do', actorUid: 'M', at: now, text: 'Out' }, req({}))).toBe('Magda can’t do it: “Out”');
});

test('a new request carries exactly what the rule allows', () => {
  const d = newRequestDoc('S', 'S', { forUid: 'M', byUid: 'S', text: '  Iron shirts ', timing: 'date', date: '2026-12-18', shared: false, items: ['a'], why: 'Sunday' }, 'T');
  expect(d).toMatchObject({ text: 'Iron shirts', requestedDate: '2026-12-18', participants: ['S', 'M'], visibility: 'private', hasChecklist: true, why: 'Sunday', readAt: { S: 'T' } });
  expect('kind' in d).toBe(false);
  const n = newRequestDoc('S', 'S', { forUid: 'S', byUid: 'S', text: 'x', timing: 'week', shared: true }, 'T');
  expect(n.requestedDate).toBeNull();
  expect('hasChecklist' in n || 'why' in n).toBe(false);
  expect(settleAsker({ ...c, admin: false }, 'M', 'A')).toBe('S');
  expect(settleAsker(c, 'M', 'M')).toBe('S');
  expect(settleAsker(c, 'S', 'A')).toBe('A');
  expect(summary('S', 'comment', 'hi', 'T')).toMatchObject({ latestCommentText: 'hi', 'readAt.S': 'T', latestUpdateType: 'comment' });
  expect(tickPatch('S', false, 'T')).toMatchObject({ done: false, doneByUid: null, doneAt: null });
  expect(passTargets(c, req({})).map((m) => m.uid)).toEqual(['M']);
  expect(passTargets(c, req({ assigneeUid: 'M', requesterUid: 'A' })).map((m) => m.uid)).toEqual(['S']);
});

test('a request follows the Action it became', () => {
  const r = req({ status: 'planned', plannedDate: '2026-12-15', linkedActionId: 'x', linkedByUid: 'S' });
  expect(wanted(r, { id: 'x', date: '2026-12-15', status: 'planned', title: '' } as never)).toBeNull();
  expect(wanted(r, { id: 'x', date: '2026-12-16', status: 'completed', title: '' } as never)).toEqual({
    patch: { plannedDate: '2026-12-16', status: 'done' },
    events: [['moved', { fromDate: '2026-12-15', toDate: '2026-12-16' }], ['status', { status: 'done' }]],
  });
  expect(wanted(r, null)!.patch).toEqual({ status: 'requested', plannedDate: null, linkedActionId: null });
});

test('lists, daily tasks, recurring, ongoing and meals', () => {
  expect(listLines('- Milk\n2. Eggs\n[x] Rice\n\n')).toEqual(['Milk', 'Eggs', 'Rice']);
  const items = [{ id: '1', text: 'b', done: false, order: 2 }, { id: '2', text: 'a', done: true, order: 1 }, { id: '3', text: 's', done: false, order: 3, starred: true }];
  expect(sortItems(items).map((i) => i.id)).toEqual(['3', '2', '1']);
  expect(listMeta(items)).toBe('2 items');
  expect(dailyId('M', '2026-12-15')).toBe('DM20261215');
  expect(dailyRowMeta(req({}), [{ id: '1', text: 'x', done: true, order: 1 }, { id: '2', text: 'y', done: false, order: 2, carriedFrom: '2026-12-14' }])).toBe('Today · 1 of 2 done · 1 from before');
  expect(scheduleLabel({ freq: 'weekdays', days: [5, 1, 2, 3, 4] })).toBe('Weekdays');
  expect(scheduleLabel({ freq: 'monthly', monthDay: 3, time: '08:00' })).toBe('Monthly on the 3rd at 08:00');
  expect(nextDue({ freq: 'weekly', days: [5], startDate: '2026-12-01' }, '2026-12-15')).toBe('2026-12-18');
  expect(nextDue({ freq: 'monthly', monthDay: 31, startDate: '2026-01-01' }, '2027-02-02')).toBe('2027-02-28');
  const o = { id: 'o', title: 'Kitchen', status: 'active', stepOrder: ['s2', 's1'], waiting: { on: 'Tara', chaseBy: '2026-12-14' } };
  const st = [req({ id: 's1', ongoingId: 'o', assigneeUid: 'M', requestedTiming: 'date', requestedDate: '2026-12-17' }), req({ id: 's2', ongoingId: 'o', status: 'done' })];
  expect(ongoingMeta(c, o, st)).toBe('Waiting on Tara · chase was due yesterday · 1 of 2 steps · with Magda · next Thursday');
  expect(mealsMonday('2026-12-20')).toBe('2026-12-14');
  expect(mealsRange('2026-12-28')).toBe('28 Dec–3 Jan');
  const doc = { days: { tue: { meals: { p1: { d: 'Pasta' } }, cooks: { d: 'S' } } } };
  expect(mealsPin(c, doc, [{ id: 'p1', name: 'Abi' }], 18)).toEqual({ meta: 'You’re cooking dinner today', peek: 'Abi: Pasta', cooking: true });
  expect(mealPatch('mon', 'p1', 'b', 'Oats')).toEqual({ days: { mon: { meals: { p1: { b: 'Oats' } } } } });
});
