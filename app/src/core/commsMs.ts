// Outlook & Teams for the sweep (index.html "Outlook & Teams for the sweep", 2026-11-11;
// functions/connect.js). Microsoft 365, connected once: "Check Outlook & Teams" asks Ledger's
// server who is waiting for a reply, and the names are added to Replies under the channels he
// chose. Names only; the sign-in itself never reaches the app (ledger_meta/connections says if
// it's on). Pure: what to add, and what to say.
import { Plans, SweepItem, sweepList, newSweepId } from './sweep';

export interface MsConn { connected?: boolean; account?: string | null; lastPullAt?: string | null; expired?: boolean }
export interface MsFound { source: string; key: string; name: string; at?: string }
export interface MsEntry { name: string; channel: string; src: string }

export const MS_SIGN_IN = /^https:\/\/login\.microsoftonline\.com\//;

// which of his channels each kind lands in: chosen, or the closest name he has
export function msChannelFor(kind: 'mail' | 'teams', chans: string[], presets: { [k: string]: unknown } | null): string {
  const map = ((presets && presets.sweepSources) || {}) as Record<string, unknown>;
  const chosen = map[kind];
  if (typeof chosen === 'string' && chans.includes(chosen)) return chosen;
  const re = kind === 'teams' ? /teams/i : /e-?mail|outlook/i;
  return chans.filter((c) => re.test(c))[0] || (kind === 'teams' ? 'Teams' : 'Email');
}

// the pull: new names only — not one already on a list from the same message, nor anyone
// already waiting on that channel
export function msAdds(found: MsFound[], plans: Plans, today: string, chans: string[], presets: { [k: string]: unknown } | null): MsEntry[] {
  const seenSrc: Record<string, true> = {}, waiting: Record<string, true> = {};
  Object.keys(plans).forEach((d) => {
    const p = plans[d];
    const items = ((p && (p.sweep as { items?: SweepItem[] } | undefined)) || {}).items || [];
    items.forEach((x) => { if (x.src) seenSrc[x.src] = true; });
  });
  sweepList(plans, today).forEach((x) => { if (!x.item.done) waiting[(x.item.channel || '') + '|' + String(x.item.name).toLowerCase()] = true; });
  const add: MsEntry[] = [];
  (found || []).forEach((f) => {
    const ch = msChannelFor(f.source === 'teams' ? 'teams' : 'mail', chans, presets), k = ch + '|' + String(f.name).toLowerCase();
    if (!f.name || seenSrc[f.key] || waiting[k]) return;
    waiting[k] = true;
    add.push({ name: f.name, channel: ch, src: f.key });
  });
  return add;
}

// " (Outlook and Teams didn't answer)", or nothing
export function msPart(errors: string[] | undefined): string {
  return (errors || []).length ? ' (' + (errors || []).map((e) => (e === 'mail' ? 'Outlook' : 'Teams')).join(' and ') + ' didn’t answer)' : '';
}
export function msPullSay(added: number, errors: string[] | undefined): string {
  const part = msPart(errors);
  if (!added) return 'Nothing new from Outlook & Teams' + part;
  return (added === 1 ? '1 added' : added + ' added') + ' from Outlook & Teams' + part;
}

// the state line in the channels sheet
export function msStateLine(conn: MsConn | null): string {
  if (conn && conn.connected) return 'Connected · ' + (conn.account || 'Microsoft 365');
  return conn && conn.expired ? 'Needs connecting again' : 'Not connected';
}

// sweepAdd with where a pulled name came from (Outlook/Teams)
export function addMsEntries(entries: MsEntry[], nowIso: string, makeId: () => string = newSweepId) {
  return (sw: { items: SweepItem[] }) => {
    entries.slice(0, 60).forEach((e) => {
      sw.items.push({ id: makeId(), name: String(e.name).slice(0, 80), channel: e.channel ? String(e.channel).slice(0, 40) : null, done: false, doneAt: null, at: nowIso, src: String(e.src).slice(0, 300) });
    });
  };
}
