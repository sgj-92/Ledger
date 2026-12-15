// The Communications Centre (index.html "Communications: Matters and Conversations", "Keep
// in touch" and "Quick capture"). Pure: the lists, the rules for what shows where, people's
// rhythms and Quick capture's matching and records. The screens write what these build.
//
// A Matter is the wider thing happening; a Conversation says who has the ball. Actions stay
// ordinary ledger_commitments carrying matterId / conversationId. Waiting is a state, never
// a task. People (ledger_people) are who he keeps in touch with, at a rhythm.
import { Action } from './types';
import { addDays } from './dates';
import { ATTENTION_LABEL, COMMS_LOG_MAX, convStateLine, participantNames } from './comms';
import { Conversation, LogEntry, Matter } from './sheet';

export { ATTENTION_LABEL };
export const ATTENTION_ORDER = ['needs_me', 'waiting_on_person', 'waiting_on_third_party', 'follow_up_later', 'no_action', 'closed'];
export const MATTER_STATUS_LABEL: Record<string, string> = { active: 'Active', on_hold: 'On hold', closed: 'Closed' };
export const MATTER_AREA_LABEL: Record<string, string> = { business: 'Business', family: 'Family', personal: 'Personal', friends: 'Friends', other: 'Other' };
export const CHANNEL_LABEL: Record<string, string> = { email: 'Email', whatsapp: 'WhatsApp', phone: 'Phone', in_person: 'In person', other: 'Other' };
export const CONV_CATEGORY_LABEL: Record<string, string> = { personal: 'Personal', business: 'Business' };
export const LOG_KIND_LABEL: Record<string, string> = { received: 'Received', sent: 'Sent', call: 'Call', meeting: 'Meeting', note: 'Note', state: 'Status', done: 'Done', created: 'Action' };
export const LOG_ADD_KINDS = [{ value: 'received', label: 'Received' }, { value: 'sent', label: 'Sent' }, { value: 'call', label: 'Call' }, { value: 'note', label: 'Note' }];

export type Cat = 'all' | 'personal' | 'business';
export type Filter = 'needs' | 'waiting' | 'follow' | 'people' | 'all';

export interface Participant { name?: string; role?: string }
export interface Conv extends Conversation {
  participants?: Participant[]; category?: string | null; summary?: string; notes?: string; channel?: string;
  lastActivityAt?: string; updatedAt?: string; createdAt?: string; personId?: string | null; sjId?: string | null;
  tags?: string[]; externalRef?: string | null; capturedAt?: string;
}
export interface MatterRec extends Matter {
  area?: string; summary?: string; priorityId?: string | null; updatedAt?: string; createdAt?: string; closedAt?: string | null;
}
export interface Person {
  id: string; name?: string; everyDays?: number; category?: string; note?: string | null; spoke?: string[]; paused?: boolean;
  createdAt?: string; updatedAt?: string;
}
export interface Entry extends LogEntry { who?: string }

const pad = (n: number) => (n < 10 ? '0' : '') + n;
export const dayOf = (iso: string) => { const d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const dayDiff = (a: string, b: string) => Math.round((new Date(a + 'T00:00:00').getTime() - new Date(b + 'T00:00:00').getTime()) / 86400000);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const plural = (n: number, one: string) => n + ' ' + (n === 1 ? one : one + 's');

export function friendlyDay(dateStr: string | null | undefined, today: string): string {
  if (!dateStr) return '';
  if (dateStr === today) return 'today';
  const diff = dayDiff(dateStr, today), d = new Date(dateStr + 'T00:00:00');
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  if (diff > 1 && diff < 7) return WEEKDAYS[d.getDay()];
  return d.getDate() + ' ' + MONTHS[d.getMonth()];
}
export function sinceLabel(iso: string | undefined, today: string): string {
  if (!iso) return '';
  const days = dayDiff(today, dayOf(iso));
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return days + ' days';
  return Math.round(days / 7) + ' weeks';
}

// ---- conversations ----
export function participantsText(v: Conv): string {
  return (v.participants || []).map((p) => (p.role ? p.name + ' (' + p.role + ')' : String(p.name || ''))).filter(Boolean).join(', ');
}
// "Yusuf (Client), Abi" -> [{ name, role }]
export function parseParticipants(text: string): Participant[] {
  return String(text || '').split(',').map((part) => {
    const t = part.trim();
    if (!t) return null;
    const m = t.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
    return m ? { name: m[1].trim(), role: m[2].trim() } : { name: t, role: '' };
  }).filter((p): p is { name: string; role: string } => !!p && !!p.name);
}
export function convTitle(v: Conv): string {
  return String(v.title || '').trim() || participantNames(v).join(', ') || 'Untitled conversation';
}
export function convIsActive(v: Conv, matters: MatterRec[]): boolean {
  if (!v || v.attentionState === 'closed') return false;
  const m = v.matterId ? matters.find((x) => x.id === v.matterId) : null;
  return !(m && m.status === 'closed');
}
export const convIsWaiting = (v: Conv) => v.attentionState === 'waiting_on_person' || v.attentionState === 'waiting_on_third_party';
export const convFollowUpDue = (v: Conv, matters: MatterRec[], today: string) => convIsActive(v, matters) && !!v.nextFollowUpAt && v.nextFollowUpAt <= today;
export const convInCat = (v: Conv, cat: Cat) => cat === 'all' || v.category === cat;
export const matterInCat = (m: MatterRec, convs: Conv[], cat: Cat) => cat === 'all' || convs.some((v) => v.matterId === m.id && v.category === cat);

export function commsCounts(convs: Conv[], matters: MatterRec[], today: string, cat: Cat = 'all') {
  const active = convs.filter((v) => convIsActive(v, matters) && convInCat(v, cat));
  return {
    needs: active.filter((v) => (v.attentionState || 'needs_me') === 'needs_me').length,
    waiting: active.filter(convIsWaiting).length,
    due: active.filter((v) => convFollowUpDue(v, matters, today)).length,
  };
}

const t = (v: { lastActivityAt?: string; updatedAt?: string }) => v.lastActivityAt || v.updatedAt || '';
export const byTimeDesc = (a: Conv, b: Conv) => (t(b) < t(a) ? -1 : t(b) > t(a) ? 1 : 0);
const has = (text: unknown, q: string) => String(text || '').toLowerCase().indexOf(q.toLowerCase()) > -1;
export function convMatches(v: Conv, q: string, matters: MatterRec[]): boolean {
  const m = v.matterId ? matters.find((x) => x.id === v.matterId) : null;
  return has(convTitle(v), q) || has(participantsText(v), q) || has(v.summary, q) || has(v.waitingOn, q) || has(m && m.title, q);
}
export const matterMatches = (m: MatterRec, q: string) => has(m.title, q) || has(m.summary, q);

// the rows for a filter, in the order that answers its question; null for All (grouped)
export function commsVisible(filter: Filter, query: string, cat: Cat, convs: Conv[], matters: MatterRec[]): { convs: Conv[]; matters: MatterRec[] } | null {
  const active = convs.filter((v) => convIsActive(v, matters) && convInCat(v, cat));
  if (query.trim()) {
    return {
      convs: convs.filter((v) => convMatches(v, query.trim(), matters) && convInCat(v, cat)).sort(byTimeDesc),
      matters: matters.filter((m) => matterMatches(m, query.trim()) && matterInCat(m, convs, cat)),
    };
  }
  if (filter === 'needs') return { convs: active.filter((v) => (v.attentionState || 'needs_me') === 'needs_me').sort(byTimeDesc), matters: [] };
  if (filter === 'waiting') return { convs: active.filter(convIsWaiting).sort((a, b) => -byTimeDesc(a, b)), matters: [] };   // longest wait first
  if (filter === 'follow') {
    return { convs: active.filter((v) => !!v.nextFollowUpAt).sort((a, b) => (String(a.nextFollowUpAt) < String(b.nextFollowUpAt) ? -1 : 1)), matters: [] };
  }
  return null;
}

// All: each open matter with its open conversations, then loose ones, then what's closed
export function commsAll(cat: Cat, convs: Conv[], matters: MatterRec[]) {
  const groups = matters.filter((m) => m.status !== 'closed' && matterInCat(m, convs, cat))
    .sort((a, b) => (String(b.updatedAt || '') < String(a.updatedAt || '') ? -1 : 1))
    .map((m) => ({ matter: m, convs: convs.filter((v) => v.matterId === m.id && v.attentionState !== 'closed' && convInCat(v, cat)).sort(byTimeDesc) }));
  const loose = convs.filter((v) => {
    const m = v.matterId ? matters.find((x) => x.id === v.matterId) : null;
    return v.attentionState !== 'closed' && !m && convInCat(v, cat);
  }).sort(byTimeDesc);
  const closedConvs = convs.filter((v) => !convIsActive(v, matters) && convInCat(v, cat));
  const closedMatters = matters.filter((m) => m.status === 'closed' && matterInCat(m, convs, cat));
  return { groups, loose, closedConvs, closedMatters };
}

export function emptyText(filter: Filter, query: string): string {
  if (query.trim()) return 'Nothing matches “' + query.trim() + '”.';
  if (filter === 'needs') return 'Nothing needs you. When a conversation is waiting on your reply, it shows here.';
  if (filter === 'waiting') return 'Nobody owes you a reply. Conversations waiting on someone else collect here.';
  return 'No follow-ups set. Give a waiting conversation a follow-up date and it comes back here when it’s due.';
}

// the first open Action linked to a record (not a roadblock), soonest first
export function openFirst(list: Action[]): Action | null {
  return list.filter((c) => c.status !== 'completed' && c.category !== 'roadblock')
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1))[0] || null;
}

// what a conversation row says under its name
export function convRowSub(v: Conv, matters: MatterRec[], next: Action | null, underMatter: boolean): string {
  const m = !underMatter && v.matterId ? matters.find((x) => x.id === v.matterId) : null;
  const bits = [m ? String(m.title || '') : ''];
  if (next) bits.push(next.title);
  else if (v.summary) bits.push(v.summary.split('\n')[0]);
  const joined = bits.filter(Boolean).join(' · ');
  if (joined) return joined;
  const people = participantsText(v);
  if (people && people !== convTitle(v)) return people;
  return v.channel && v.channel !== 'other' ? CHANNEL_LABEL[v.channel] || '' : '';
}
export function matterRowSub(m: MatterRec, convCount: number): string {
  const bits = [MATTER_AREA_LABEL[m.area || 'other'] || 'Other'];
  if (m.status && m.status !== 'active') bits.push(MATTER_STATUS_LABEL[m.status] || '');
  bits.push(convCount ? plural(convCount, 'conversation') : 'No conversations yet');
  return bits.join(' · ');
}

// ---- records ----
export function newConversation(id: string, name: string, o: { matterId?: string | null; category: string; state: string; sjId?: string | null }, nowIso: string): Omit<Conv, 'id'> & { id: string } {
  const rec: Conv = {
    id, title: name, matterId: o.matterId || null, participants: [{ name, role: '' }], category: o.category, tags: [],
    channel: 'other', externalRef: null, attentionState: o.state, waitingOn: o.state === 'waiting_on_person' ? name : '',
    lastActivityAt: nowIso, nextFollowUpAt: null, summary: '', notes: '',
    log: [{ at: nowIso, kind: 'state', text: 'Started · ' + (ATTENTION_LABEL[o.state] || 'Needs me') }],
    createdAt: nowIso, updatedAt: nowIso,
  };
  if (o.sjId) rec.sjId = o.sjId;
  return rec as Conv & { id: string };
}
export function newMatter(id: string, title: string, area: string, nowIso: string): MatterRec {
  return { id, title, area, status: 'active', priorityId: null, summary: '', closedAt: null, log: [{ at: nowIso, kind: 'state', text: 'Opened' }], createdAt: nowIso, updatedAt: nowIso };
}
// a movement line; anything but a state change is activity
export function logPatch(rec: { log?: LogEntry[] }, kind: string, text: string, nowIso: string, extra: Record<string, unknown> = {}, conv = true): Record<string, unknown> {
  const p: Record<string, unknown> = { log: [...(rec.log || []), { at: nowIso, kind, text }].slice(-COMMS_LOG_MAX), ...extra, updatedAt: nowIso };
  if (conv && kind !== 'state') p.lastActivityAt = nowIso;
  return p;
}
export function matterStatusPatch(m: MatterRec, next: string, nowIso: string): Record<string, unknown> {
  return logPatch(m, 'state', MATTER_STATUS_LABEL[next] || next, nowIso, { status: next, closedAt: next === 'closed' ? nowIso : null }, false);
}

// the movement: the record's own log with its Actions' creation, newest first
const createdOf = (acts: Action[]): Entry[] => acts.filter((c) => c.createdAt).map((c) => ({ at: String(c.createdAt), kind: 'created', text: c.title }));
const newest = (a: Entry, b: Entry) => (String(a.at) < String(b.at) ? 1 : -1);
export function convEntries(v: Conv, acts: Action[]): Entry[] {
  return [...(v.log || []), ...createdOf(acts)].sort(newest);
}
export function matterEntries(m: MatterRec, convs: Conv[], acts: Action[]): Entry[] {
  const out: Entry[] = [...(m.log || [])];
  convs.forEach((v) => (v.log || []).forEach((e) => out.push({ who: convTitle(v), ...e })));
  return [...out, ...createdOf(acts)].sort(newest);
}
export function actionsInOrder(acts: Action[]): Action[] {
  const open = acts.filter((c) => c.status !== 'completed').sort((a, b) => (a.date < b.date ? -1 : 1));
  const done = acts.filter((c) => c.status === 'completed').sort((a, b) => (a.date < b.date ? 1 : -1));
  return [...open, ...done];
}

// ---- keep in touch ----
export const PEOPLE_RHYTHMS = [
  { d: 7, label: 'Every week' }, { d: 14, label: 'Every 2 weeks' }, { d: 30, label: 'Every month' },
  { d: 60, label: 'Every 2 months' }, { d: 90, label: 'Every 3 months' },
];
const SPOKE_KINDS = ['received', 'sent', 'call', 'meeting'];
const SHORT: Record<number, string> = { 7: 'weekly', 14: 'every 2 wks', 30: 'monthly', 60: 'every 2 mths', 90: 'every 3 mths' };
export const personRhythm = (p: Person) => (Number(p.everyDays) > 0 ? Number(p.everyDays) : 14);
export const rhythmShort = (p: Person) => SHORT[personRhythm(p)] || 'every ' + personRhythm(p) + ' days';
export const personConvs = (p: Person, convs: Conv[]) => convs.filter((v) => v.personId === p.id);
export function personLastSpoke(p: Person, convs: Conv[]): string | null {
  let last: string | null = null;
  (p.spoke || []).forEach((d) => { if (!last || d > last) last = d; });
  personConvs(p, convs).forEach((v) => (v.log || []).forEach((l) => {
    if (!l.kind || SPOKE_KINDS.indexOf(l.kind) === -1 || !l.at) return;
    const d = dayOf(l.at);
    if (!last || d > last) last = d;
  }));
  return last;
}
export interface PersonState { last: string | null; since: number | null; left: number; due: boolean }
export function personState(p: Person, convs: Conv[], today: string): PersonState {
  const last = personLastSpoke(p, convs);
  const since = last ? dayDiff(today, last) : null;
  const left = since == null ? 0 : personRhythm(p) - since;
  return { last, since, left, due: !p.paused && left <= 0 };
}
export function personWhen(st: PersonState): string {
  if (st.since == null) return 'No contact logged';
  const s = st.since;
  return 'Spoke ' + (s === 0 ? 'today' : s === 1 ? 'yesterday' : s < 14 ? s + ' days ago' : Math.round(s / 7) + ' weeks ago');
}
export const personStateText = (p: Person, st: PersonState) => (p.paused ? 'Paused' : st.due ? (st.since == null ? 'Check in' : 'Due') : 'In ' + plural(st.left, 'day'));
export function peopleRows(people: Person[], convs: Conv[], cat: Cat, query: string, today: string) {
  const q = query.trim();
  return people.filter((p) => cat === 'all' || p.category === cat)
    .filter((p) => !q || has(p.name, q) || has(p.note, q))
    .map((p) => ({ p, st: personState(p, convs, today) }))
    .sort((a, b) => {
      if (!!a.p.paused !== !!b.p.paused) return a.p.paused ? 1 : -1;
      return (a.st.left - b.st.left) || String(a.p.name || '').localeCompare(String(b.p.name || ''));
    });
}
export const peopleDue = (people: Person[], convs: Conv[], today: string, cat: Cat = 'all') =>
  people.filter((p) => (cat === 'all' || p.category === cat) && personState(p, convs, today).due);
export function spokeToday(p: Person, today: string): string[] {
  return [...(p.spoke || []).filter((d) => d !== today), today].slice(-60);
}

// ---- Quick capture: one person per line, "Name — what's needed" ----
export const CQ_MAX = 40;
export const CQ_SOURCES = [{ value: 'whatsapp', label: 'WhatsApp' }, { value: 'email', label: 'Email' }, { value: 'phone', label: 'Call' }, { value: 'other', label: 'Other' }];
export const cqSourceLabel = (k: string) => (CQ_SOURCES.find((s) => s.value === k) || { label: 'Other' }).label;
// list lines without their bullets, numbers or checkboxes (index.html hbParse)
export function listLines(text: string): string[] {
  return String(text || '').split(/\r?\n/).map((line) => line
    .replace(/^\s*(?:[-*•·‣▪◦–—+>]+\s*)?(?:\[[ xX✓]?\]\s*)?(?:\(?\d{1,3}[.)\]:]\s+)?/, '')
    .replace(/\s+/g, ' ').trim()).filter(Boolean);
}
export function cqSplit(line: string): { name: string; note: string } {
  const m = /\s*[—–]\s*|\s+-\s+/.exec(line);
  if (m && m.index > 0) return { name: line.slice(0, m.index).trim(), note: line.slice(m.index + m[0].length).trim() };
  return { name: line.trim(), note: '' };
}
export const cqParse = (text: string) => listLines(text).map(cqSplit).filter((x) => x.name);
export const cqNorm = (s: unknown) => String(s || '').toLowerCase().replace(/[.,'’"()]/g, '').replace(/\s+/g, ' ').trim();

export interface CqRow {
  id: string; convId: string; name: string; note: string; source: string | null; category: string | null;
  followUp: string | null; matterId: string | null; target: string; userTarget: boolean; cands?: { exact: Conv[]; near: Conv[] };
}
export interface CqState { source: string; category: string; rows: CqRow[]; computed?: Record<string, Conv> }

// the same name is a match; one that begins the other ("James" / "James Carter") only a suggestion
export function cqCandidates(name: string, convs: Conv[], matters: MatterRec[]): { exact: Conv[]; near: Conv[] } {
  const n = cqNorm(name), exact: Conv[] = [], near: Conv[] = [];
  if (!n) return { exact, near };
  convs.forEach((v) => {
    const names = [v.title, ...participantNames(v)].map(cqNorm).filter(Boolean);
    if (names.indexOf(n) > -1) exact.push(v);
    else if (names.some((x) => (x + ' ').indexOf(n + ' ') === 0 || (n + ' ').indexOf(x + ' ') === 0)) near.push(v);
  });
  const recent = (a: Conv, b: Conv) => ((convIsActive(b, matters) ? 1 : 0) - (convIsActive(a, matters) ? 1 : 0)) || (String(b.lastActivityAt || '') < String(a.lastActivityAt || '') ? -1 : 1);
  return { exact: exact.sort(recent), near: near.sort(recent).slice(0, 3) };
}
// where a line goes unless chosen: the existing conversation with that name; or, for a
// second line about someone new in this list, that same new one
export function cqAutoTarget(st: CqState, row: CqRow, convs: Conv[], matters: MatterRec[]): void {
  if (row.userTarget) return;
  const c = cqCandidates(row.name, convs, matters);
  row.cands = c;
  if (c.exact.length) { row.target = 'conv:' + c.exact[0].id; return; }
  const i = st.rows.indexOf(row);
  const earlier = st.rows.find((x, j) => j < i && x.target === 'new' && cqNorm(x.name) === cqNorm(row.name));
  row.target = earlier ? 'row:' + earlier.id : 'new';
}
export function cqRowCat(st: CqState, r: CqRow, convs: Conv[]): string | null {
  if (r.category) return r.category;
  if (r.target.indexOf('conv:') === 0) { const into = convs.find((v) => v.id === r.target.slice(5)); return into ? into.category || null : null; }
  if (r.target.indexOf('row:') === 0) { const e = st.rows.find((x) => x.id === r.target.slice(4)); return e ? cqRowCat(st, e, convs) : st.category; }
  return st.category;
}
// every record once (a retry writes the same thing, never a second log line)
export function cqPlan(st: CqState, convs: Conv[], nowIso: string): { records: Conv[]; added: number; updated: number } {
  st.computed = st.computed || {};
  const plan: Record<string, Conv> = {}, added: Record<string, true> = {}, updated: Record<string, true> = {}, firstNew: Record<string, string> = {};
  st.rows.forEach((r) => {
    const src = r.source || st.source, name = r.name.trim().slice(0, 120), note = r.note.trim().slice(0, 500);
    const said = cqSourceLabel(src) + (note ? ': ' + note : '');
    if (r.target === 'new') {
      const key = r.convId;
      firstNew[r.id] = key;
      if (st.computed![key]) { plan[key] = st.computed![key]; added[key] = true; return; }
      plan[key] = {
        id: key, title: name, matterId: r.matterId || null, participants: [{ name, role: '' }], category: r.category || st.category, tags: [],
        channel: src, externalRef: null, attentionState: 'needs_me', waitingOn: '', capturedAt: nowIso,
        lastActivityAt: nowIso, nextFollowUpAt: r.followUp || null, summary: note, notes: '', createdAt: nowIso,
        log: [{ at: nowIso, kind: 'state', text: 'Started · Needs me' }, { at: nowIso, kind: 'received', text: said }],
      };
      added[key] = true;
      return;
    }
    const into = r.target.indexOf('row:') === 0 ? firstNew[r.target.slice(4)] || null : r.target.slice(5);
    if (!into) return;
    const ck = into + '|' + r.id;
    if (st.computed![ck]) { plan[into] = st.computed![ck]; if (!added[into]) updated[into] = true; return; }
    const base = plan[into] || convs.find((v) => v.id === into);
    if (!base) return;
    const touched = !!plan[into], log = [...(base.log || [])];
    const patch: Partial<Conv> = { lastActivityAt: nowIso, attentionState: 'needs_me' };
    if (note) {
      if (touched) patch.summary = base.summary ? base.summary + ' · ' + note : note;
      else {
        if (base.summary && base.summary !== note) log.push({ at: nowIso, kind: 'note', text: 'Was: ' + base.summary.split('\n')[0] });
        patch.summary = note;
      }
    }
    log.push({ at: nowIso, kind: 'received', text: said });
    if ((base.attentionState || 'needs_me') !== 'needs_me') log.push({ at: nowIso, kind: 'state', text: 'Needs me' });
    if (r.followUp) patch.nextFollowUpAt = r.followUp;
    if (!base.matterId && r.matterId) patch.matterId = r.matterId;
    if (r.category && r.category !== base.category) { patch.category = r.category; log.push({ at: nowIso, kind: 'note', text: 'Category: ' + CONV_CATEGORY_LABEL[r.category] }); }
    patch.log = log.slice(-COMMS_LOG_MAX);
    const rec = { ...base, ...patch };
    plan[into] = rec; st.computed![ck] = rec;
    if (!added[into]) updated[into] = true;
  });
  Object.keys(plan).forEach((k) => { if (added[k]) st.computed![k] = plan[k]; });
  return { records: Object.keys(plan).map((k) => ({ ...plan[k], updatedAt: nowIso })), added: Object.keys(added).length, updated: Object.keys(updated).length };
}

export const followUpIn = (today: string, days: number) => addDays(today, days);
export { convStateLine };
