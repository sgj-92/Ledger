// Connected calendars, ported from index.html (calSummary, openCalendarsSheet) and
// docs/CALENDAR.md. Google and Outlook events come into Today's Flow and Plan; Ledger's timed
// things go out to a "Ledger" calendar in each account (functions/calendar.js). The server
// writes ledger_meta/calendars (what's connected, its calendars, the last sync); the one setting
// is ledger_meta/calendarPrefs = { hidden: { "<provider>:<calendar id>": true } } (and homeShared, the web's), each written alone.
// The sign-ins themselves never reach the app.

export interface CalItem { id: string; name: string; color?: string | null; primary?: boolean; readOnly?: boolean }
export interface CalAccount { connected?: boolean; account?: string | null; calendar?: boolean; calendars?: CalItem[]; expired?: boolean; needsReconnect?: boolean }
export interface CalMeta { google?: CalAccount; microsoft?: CalAccount; lastSyncAt?: string | null; lastError?: string | null }
export interface CalPrefs { hidden?: Record<string, true> }
export type Provider = 'google' | 'microsoft';

export const GOOGLE_SIGN_IN = /^https:\/\/accounts\.google\.com\//;

export function calSummary(m: CalMeta | null): string {
  const on: string[] = [];
  if (m && m.google && m.google.connected) on.push('Google');
  if (m && m.microsoft && m.microsoft.calendar) on.push('Outlook');
  return on.length ? on.join(' · ') : 'Not connected';
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => (n < 10 ? '0' : '') + n;

// "Synced 14:05", with the day when it wasn't today
export function syncedLine(m: CalMeta | null, now: Date): string {
  const at = m && m.lastSyncAt ? new Date(m.lastSyncAt) : null;
  if (!at || isNaN(at.getTime())) return 'Not synced yet';
  const same = at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate();
  return 'Synced ' + pad(at.getHours()) + ':' + pad(at.getMinutes()) + (same ? '' : ' · ' + WD[at.getDay()] + ' ' + at.getDate() + ' ' + MO[at.getMonth()]);
}

// the calendars to choose from, for an account that's on
export function calendarsOf(m: CalMeta | null, prov: Provider): CalItem[] {
  const a = m && m[prov];
  if (!a) return [];
  const on = prov === 'google' ? !!a.connected : !!a.calendar;
  return on && Array.isArray(a.calendars) ? a.calendars.filter((c) => c && typeof c.id === 'string') : [];
}
export const calName = (c: CalItem): string => String(c.name || '') + (c.readOnly ? ' · read only' : '');
export const calKey = (prov: Provider, c: CalItem): string => prov + ':' + c.id;
export const calShown = (prefs: CalPrefs | null, prov: Provider, c: CalItem): boolean => !(prefs && prefs.hidden && prefs.hidden[calKey(prov, c)]);
export const calColor = (c: CalItem): string | null => (/^#[0-9a-fA-F]{3,8}$/.test(c.color || '') ? String(c.color) : null);

// the one setting, whole: a calendar shown or hidden
export function prefsToggled(prefs: CalPrefs | null, prov: Provider, c: CalItem): { hidden: Record<string, true> } {
  const next = { ...((prefs && prefs.hidden) || {}) };
  const k = calKey(prov, c);
  if (next[k]) delete next[k]; else next[k] = true;
  return { hidden: next };
}

export const anyConnected = (m: CalMeta | null): boolean => !!(m && ((m.google && m.google.connected) || (m.microsoft && m.microsoft.calendar)));

// what Sync now says
export function syncSay(ok: boolean, body: { error?: string; errors?: unknown[] } | null): { text: string; bad: boolean } {
  const errs = (body && Array.isArray(body.errors)) ? body.errors : [];
  if (!ok) return { text: (body && body.error) || 'Couldn’t sync.', bad: true };
  if (errs.length) return { text: 'Synced, but ' + errs.length + ' account' + (errs.length === 1 ? '' : 's') + ' didn’t answer', bad: true };
  return { text: 'Calendars synced', bad: false };
}

export const CAL_NOTE = 'Ledger’s Actions with a time, your focus block and training with a time go to a calendar called “Ledger” in each account. '
  + 'Move one there and Ledger follows; delete it there and the Action keeps going, without a time. Your other calendars are only read. '
  + 'Changes in Ledger reach your calendars at once; changes there reach Ledger within five minutes, or now with Sync now.';
