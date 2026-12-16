import { anyConnected, calendarsOf, calName, calShown, calSummary, prefsToggled, syncedLine, syncSay } from '../calendars';

const meta = {
  google: { connected: true, account: 'a@g', calendars: [{ id: 'p', name: 'Me' }, { id: 'h', name: 'Holidays', readOnly: true }] },
  microsoft: { connected: true, calendar: false, calendars: [{ id: 'x', name: 'Calendar' }] },
  lastSyncAt: new Date(2026, 11, 16, 14, 5).toISOString(),
};

test('summary and the calendars of accounts that are on', () => {
  expect(calSummary(null)).toBe('Not connected');
  expect(calSummary(meta)).toBe('Google');
  expect(calSummary({ ...meta, microsoft: { calendar: true } })).toBe('Google · Outlook');
  expect(calendarsOf(meta, 'google').map(calName)).toEqual(['Me', 'Holidays · read only']);
  expect(calendarsOf(meta, 'microsoft')).toEqual([]);         // Microsoft without the calendar
  expect(anyConnected(meta)).toBe(true);
  expect(anyConnected({})).toBe(false);
});

test('the one setting, written whole', () => {
  const c = { id: 'h', name: 'Holidays' };
  expect(calShown({}, 'google', c)).toBe(true);
  const p = prefsToggled({ hidden: { 'microsoft:x': true } }, 'google', c);
  expect(p).toEqual({ hidden: { 'microsoft:x': true, 'google:h': true } });
  expect(calShown(p, 'google', c)).toBe(false);
  expect(prefsToggled(p, 'google', c)).toEqual({ hidden: { 'microsoft:x': true } });
});

test('synced line and what Sync now says', () => {
  expect(syncedLine(null, new Date())).toBe('Not synced yet');
  expect(syncedLine(meta, new Date(2026, 11, 16, 18))).toBe('Synced 14:05');
  expect(syncedLine(meta, new Date(2026, 11, 17, 9))).toBe('Synced 14:05 · Wed 16 Dec');
  expect(syncSay(true, { errors: [] })).toEqual({ text: 'Calendars synced', bad: false });
  expect(syncSay(true, { errors: ['g'] })).toEqual({ text: 'Synced, but 1 account didn’t answer', bad: true });
  expect(syncSay(false, { error: 'Nope' })).toEqual({ text: 'Nope', bad: true });
  expect(syncSay(false, null)).toEqual({ text: 'Couldn’t sync.', bad: true });
});
