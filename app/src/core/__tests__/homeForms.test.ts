import type { HomeCtx, HomeReq, Ongoing, Template } from '../home';
import {
  canEditTemplate, canMoveToOngoing, endedCount, ogFromNote, ogNewDoc, pickDay, pickFreq, pickWhen, rcError, rcFields, rcPreview, rcSavedToast, rcShared, rcStart,
  readSchedule, statusPatch, stepDoc, stepMeta, stepsButton, stepsOgPatch, stepsToast, templateDetail, templateState, timingOf, waitingNext, waitingToast,
  waitingUnchanged, whenKind,
} from '../homeForms';

const members = [
  { uid: 'S', homeId: 'S', role: 'admin' as const, status: 'active' as const, displayName: 'Shaun' },
  { uid: 'A', homeId: 'S', role: 'admin' as const, status: 'active' as const, displayName: 'Abi' },
  { uid: 'M', homeId: 'S', role: 'member' as const, status: 'active' as const, displayName: 'Magda' },
];
const c: HomeCtx = { me: 'S', members, today: '2026-12-15', admin: true };   // a Tuesday
const magda: HomeCtx = { ...c, me: 'M', admin: false };
const tp = (o: Partial<Template>): Template => ({ id: 't', title: 'Bins out', createdByUid: 'A', mode: 'assigned', assigneeUid: 'M', status: 'active',
  schedule: { freq: 'weekly', days: [3], startDate: '2026-12-01', endDate: null, time: '19:00' }, ...o });
const req = (o: Partial<HomeReq>): HomeReq => ({ id: 'r1', homeId: 'S', text: 'Book the boiler service', requesterUid: 'A', assigneeUid: 'S', status: 'requested', participants: ['A', 'S'], ...o });
const og: Ongoing = { id: 'o1', title: 'Kitchen refit', status: 'active', visibility: 'home', participants: ['S'], stepOrder: ['r0'] };

test('a responsibility: its state, its line and who can change it', () => {
  expect(templateState(tp({}), c.today)).toBe('Next Tomorrow');
  expect(templateState(tp({ status: 'paused' }), c.today)).toBe('Paused');
  expect(templateState(tp({ blocked: 'assignee_removed' }), c.today)).toBe('Needs someone new');
  expect(templateState(tp({ schedule: { freq: 'daily', startDate: '2026-11-01', endDate: '2026-12-01' } }), c.today)).toBe('No more dates');
  expect(templateDetail(c, tp({ note: 'Recycling too', schedule: { freq: 'weekly', days: [3], startDate: '2026-12-01', endDate: '2027-01-31' } })))
    .toBe('Every Wednesday · Magda · until Sun 31 Jan · “Recycling too”');
  expect(canEditTemplate(c, tp({}))).toBe(true);
  expect(canEditTemplate(magda, tp({}))).toBe(false);
  expect(canEditTemplate(magda, tp({ createdByUid: 'M' }))).toBe(true);
  expect(statusPatch('S', 'ended', 'N')).toEqual({ status: 'ended', updatedAt: 'N', updatedByUid: 'S', endedAt: 'N' });
  expect(statusPatch('S', 'paused', 'N')).toEqual({ status: 'paused', updatedAt: 'N', updatedByUid: 'S' });
  expect(endedCount([tp({ status: 'ended' }), tp({})])).toBe(1);
});

test('the form starts as the web does, and follows its choices', () => {
  const f = rcStart(c, members, null);
  expect(f.sc).toEqual({ freq: 'weekly', days: [2], monthDay: 15, every: 2, startDate: '2026-12-15', endDate: null, time: null });
  expect(f.assignee).toBe('M');                                                // the one helper
  expect(rcStart(magda, members, null).assignee).toBe('M');                   // a member's own
  expect(rcShared(c, { ...f, assignee: 'S' })).toBe(true);                     // your own: shared
  expect(rcShared(c, f)).toBe(false);
  expect(rcShared(c, { ...f, mode: 'anyone' })).toBe(true);
  expect(pickFreq(f.sc, 'weekdays', c.today).days).toEqual([1, 2, 3, 4, 5]);
  expect(pickDay({ freq: 'weekdays', days: [1, 2] }, 2).days).toEqual([1]);
  expect(pickDay({ freq: 'weekly', days: [1] }, 4).days).toEqual([4]);
  const sc = readSchedule({ freq: 'monthly', days: [], startDate: '2026-12-15' }, '40', '1', c.today);
  expect(sc.monthDay).toBe(31);
  expect(sc.every).toBe(2);
  expect(rcPreview(readSchedule({ freq: 'weekly', days: [5], startDate: c.today }, '1', '2', c.today), c.today)).toBe('Every Friday · first Friday');
});

test('the form’s checks and what it saves', () => {
  const f = rcStart(c, members, null);
  expect(rcError('', f, f.sc, c.today)).toBe('Say what needs doing.');
  expect(rcError('x', { ...f, assignee: null }, f.sc, c.today)).toBe('Choose who it’s for — or Anyone at Home.');
  expect(rcError('x', f, { freq: 'weekdays', days: [], startDate: c.today }, c.today)).toBe('Choose at least one day.');
  expect(rcError('x', f, { freq: 'daily', startDate: c.today, endDate: '2026-12-01' }, c.today)).toBe('It ends before it starts.');
  expect(rcError('x', f, f.sc, c.today)).toBe('');
  const fields = rcFields(c, f, f.sc, { title: ' Bins ', note: '', why: '', list: ['Recycling', 'Glass'] }, null, 'Europe/London', 'N');
  expect(fields).toEqual({ title: 'Bins', note: null, mode: 'assigned', assigneeUid: 'M', visibility: 'private', schedule: f.sc, timezone: 'Europe/London',
    checklist: ['Recycling', 'Glass'], updatedAt: 'N', updatedByUid: 'S' });
  expect('why' in fields).toBe(false);                                          // only when used
  expect(rcFields(c, f, f.sc, { title: 'B', note: '', why: '', list: [] }, tp({ why: 'old' }), 'Z', 'N').why).toBeNull();
  expect(rcSavedToast(f.sc, false, c.today)).toBe('Set up · the first is today');
  expect(rcSavedToast(f.sc, true, c.today)).toBe('Saved — from the next one');
});

test('moving a request into an ongoing task', () => {
  expect(canMoveToOngoing(c, req({}))).toBe(true);
  expect(canMoveToOngoing(c, req({ ongoingId: 'o1' }))).toBe(false);
  expect(canMoveToOngoing(c, req({ recurringId: 't1' }))).toBe(false);
  expect(canMoveToOngoing(magda, req({}))).toBe(false);
  expect(ogFromNote(c, req({}), '2026-12-16')).toBe('“Book the boiler service” becomes its first step, with no date of its own (it comes off your day, Wed 16 Dec) — the steps you add carry the dates. It’s still Abi’s request, and they see where it stands.');
  const d = ogNewDoc('S', 'S', { title: 'Boiler' }, req({ participants: ['A', 'S', 'M'] }), 'N');
  expect(d).toMatchObject({ homeId: 'S', createdByUid: 'S', participants: ['S', 'A', 'M'], status: 'active', stepOrder: ['r1'], fromRequestId: 'r1', title: 'Boiler' });
  expect(ogNewDoc('S', 'S', {}, null, 'N')).toMatchObject({ participants: ['S'], stepOrder: [], fromRequestId: null });
});

test('steps and when', () => {
  expect(whenKind({ kind: 'date', date: '2026-12-16' }, c.today)).toBe('tomorrow');
  expect(whenKind({ kind: 'date', date: '2026-12-16', chosen: true }, c.today)).toBe('date');
  expect(pickWhen('tomorrow', '', c.today)).toEqual({ kind: 'date', date: '2026-12-16' });
  expect(timingOf({ kind: 'date', date: '2026-12-18' })).toEqual({ requestedTiming: 'date', requestedDate: '2026-12-18' });
  expect(timingOf({ kind: 'none' })).toEqual({ requestedTiming: 'none', requestedDate: null });
  const s = stepDoc('S', 'S', 'Get three quotes', 'M', { kind: 'today' }, og, 'N');
  expect(s).toMatchObject({ text: 'Get three quotes', requestedTiming: 'today', requesterUid: 'S', assigneeUid: 'M', participants: ['S', 'M'], visibility: 'home', ongoingId: 'o1', readAt: { S: 'N' } });
  expect(stepMeta({ kind: 'none' }, og, 'b1')).toEqual({ timing: 'none', date: null, ongoingId: 'o1', batchId: 'b1' });
  expect(stepsOgPatch(og, ['r2', 'r3'], 'M', 'S', 'N')).toEqual({ stepOrder: ['r0', 'r2', 'r3'], participants: ['S', 'M'], updatedAt: 'N', updatedByUid: 'S' });
  expect(stepsButton(1)).toBe('Add step');
  expect(stepsButton(3)).toBe('Add 3 steps');
  expect(stepsToast(c, 1, 'M')).toBe('Step added for Magda');
  expect(stepsToast(c, 2, 'S')).toBe('2 steps added');
});

test('waiting on someone', () => {
  expect(waitingNext({ on: 'Tara', since: '2026-12-01' }, 'Tara', null, 'S', c.today)).toEqual({ on: 'Tara', since: '2026-12-01', chaseBy: null, byUid: 'S' });
  expect(waitingNext({ on: 'Tara', since: '2026-12-01' }, 'Bob', '2026-12-18', 'S', c.today).since).toBe(c.today);
  expect(waitingUnchanged({ on: 'Tara', chaseBy: null }, 'Tara', null, '')).toBe(true);
  expect(waitingUnchanged({ on: 'Tara', chaseBy: null }, 'Tara', null, 'Sent it')).toBe(false);
  expect(waitingToast('Tara', '2026-12-15', c.today)).toBe('Waiting on Tara · chase today');
});
