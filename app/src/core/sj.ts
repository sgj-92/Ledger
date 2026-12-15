// Smith & Johnson: the rules of the S&J tab and a client's or team member's page. A port of
// index.html's "Smith & Johnson" block (sjOpen … sjCountsLine, renderSJ's lists, sjConvsOf):
// a change to those rules in index.html should be made here too.
//
// An S&J Action is an ordinary Action with sj: true, and optionally clientId and teamId, which
// point at ledger_sj records ({ kind: 'client'|'team', name, detail, notes, status }).
import type { Action } from './types';
import { actionExecState, actionTime } from './actions';
import { addDays } from './dates';
import { Conv, MatterRec, byTimeDesc, convIsActive, plural } from './commsCentre';
import type { SJRecord } from './sheet';

export type SJKind = 'client' | 'team';
export const SJ_KIND: Record<SJKind, { one: string; many: string; detail: string; detailPh: string; namePh: string; none: string }> = {
  client: { one: 'Client', many: 'Clients', detail: 'Main contact', detailPh: 'e.g. Sarah Jones, Finance Director', namePh: 'e.g. Acme Ltd', none: 'No client' },
  team: { one: 'Team', many: 'Team', detail: 'Role', detailPh: 'e.g. Bookkeeper', namePh: 'e.g. Kaz', none: 'Nobody' },
};
export const SJ_NAME_MAX = 80;
export const SJ_DETAIL_MAX = 120;
export const SJ_NOTES_MAX = 4000;

// open: not done, not a roadblock, has a title (Not done and Disrupted still count)
export const sjOpen = (c: Action) => c.status !== 'completed' && c.category !== 'roadblock' && !!c.title;
export const sjWaiting = (c: Action) => { const s = actionExecState(c); return s === 'waiting' || s === 'blocked'; };
// by date, then time, untimed last
export function sjByDate(a: Action, b: Action): number {
  const da = a.date || '', db = b.date || '';
  if (da !== db) return da < db ? -1 : 1;
  const ta = actionTime(a) || '99', tb = actionTime(b) || '99';
  return ta < tb ? -1 : ta > tb ? 1 : 0;
}

// every Action once, from lists that overlap (today's and the open ones)
export function uniqueActions(...lists: Action[][]): Action[] {
  const seen: Record<string, true> = {};
  const out: Action[] = [];
  lists.forEach((l) => l.forEach((c) => { if (!seen[c.id]) { seen[c.id] = true; out.push(c); } }));
  return out;
}

export interface SJBuckets { all: Action[]; todays: Action[]; overdue: Action[]; waiting: Action[]; later: Action[]; doneToday: number }
// The tab's four lists. Waiting ones show only under Waiting, whatever their date; an undated
// one is counted in all but shows in none.
export function sjBuckets(actions: Action[], today: string): SJBuckets {
  const all = actions.filter((c) => c.sj && sjOpen(c));
  const waiting = all.filter(sjWaiting).sort(sjByDate);
  const rest = all.filter((c) => !sjWaiting(c));
  return {
    all,
    todays: rest.filter((c) => c.date === today).sort(sjByDate),
    overdue: rest.filter((c) => !!c.date && c.date < today).sort(sjByDate),
    waiting,
    later: rest.filter((c) => !!c.date && c.date > today).sort(sjByDate),
    doneToday: actions.filter((c) => c.sj && c.status === 'completed' && c.date === today).length,
  };
}

export const sjActionsOf = (r: { id: string }, actions: Action[]) => actions.filter((c) => c.sj && (c.clientId === r.id || c.teamId === r.id));
export const sjConvsOf = (r: { id: string }, convs: Conv[]) => convs.filter((v) => v.sjId === r.id).sort(byTimeDesc);
const needsMe = (v: Conv) => (v.attentionState || 'needs_me') === 'needs_me';

// "2 open actions · 1 waiting · 1 needs a reply", else "Nothing open"
export function sjCountsLine(r: { id: string }, actions: Action[], convs: Conv[], matters: MatterRec[]): string {
  const open = sjActionsOf(r, actions).filter(sjOpen);
  const wait = open.filter(sjWaiting).length;
  const needs = convs.filter((v) => v.sjId === r.id && convIsActive(v, matters) && needsMe(v)).length;
  const bits: string[] = [];
  if (open.length - wait > 0) bits.push(plural(open.length - wait, 'open action'));
  if (wait) bits.push(wait + ' waiting');
  if (needs) bits.push(needs === 1 ? '1 needs a reply' : needs + ' need a reply');
  return bits.join(' · ') || 'Nothing open';
}

// The Comms card: active business or linked conversations, needs-me first, then newest
export function sjComms(convs: Conv[], matters: MatterRec[]): { list: Conv[]; needs: number } {
  const list = convs.filter((v) => convIsActive(v, matters) && (v.category === 'business' || !!v.sjId))
    .sort((a, b) => (needsMe(a) === needsMe(b) ? byTimeDesc(a, b) : needsMe(a) ? -1 : 1));
  return { list, needs: list.filter(needsMe).length };
}

// Conversations a record can link: active, not linked to it, business first, then newest (80 at most)
export function sjLinkCandidates(r: { id: string }, convs: Conv[], matters: MatterRec[]): Conv[] {
  return convs.filter((v) => convIsActive(v, matters) && v.sjId !== r.id)
    .sort((a, b) => {
      const ab = a.category === 'business', bb = b.category === 'business';
      return ab === bb ? byTimeDesc(a, b) : ab ? -1 : 1;
    }).slice(0, 80);
}

// done in the last 30 days, by the Action's own date
export function sjDoneRecent(r: { id: string }, actions: Action[], today: string): number {
  const from = addDays(today, -30);
  return sjActionsOf(r, actions).filter((c) => c.status === 'completed' && !!c.date && c.date >= from).length;
}

// a record's open Actions (waiting ones included), soonest first
export const sjOpenOf = (r: { id: string }, actions: Action[]) => sjActionsOf(r, actions).filter(sjOpen).sort(sjByDate);

// "Acme Ltd · with Kaz" on an Action row
export function sjBits(c: Action, recs: SJRecord[]): string {
  if (!c.sj) return '';
  const name = (id: unknown) => { const r = id ? recs.find((x) => x.id === id) : null; return r ? String(r.name || '').trim() : ''; };
  const client = name(c.clientId), team = name(c.teamId);
  return [client, team ? 'with ' + team : ''].filter(Boolean).join(' · ');
}

// a new record, and an edit built on the stored one
export function newSJ(kind: SJKind, name: string, detail: string, nowIso: string): Omit<SJRecord, 'id'> {
  return {
    kind, name: name.trim().slice(0, SJ_NAME_MAX), detail: detail.trim().slice(0, SJ_DETAIL_MAX) || null,
    notes: '', status: 'active', createdAt: nowIso, updatedAt: nowIso,
  };
}
export function sjDetailsPatch(name: string, detail: string, nowIso: string): Partial<SJRecord> {
  return { name: name.trim().slice(0, SJ_NAME_MAX), detail: detail.trim().slice(0, SJ_DETAIL_MAX) || null, updatedAt: nowIso };
}
// archived ones, in the order they came (the web lists them unsorted)
export const sjArchived = (all: SJRecord[], kind: SJKind) => all.filter((r) => r.kind === kind && r.status === 'archived');
