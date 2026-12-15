// The Action sheet's rules, ported from index.html's openCommitmentSheet (stateOut, the
// remind chips, the checklist, Moves, Goal, links) and the private timeline
// (actionEventText). Pure: the sheet shows what this returns and saves what it builds.

import { Action } from './types';
import { addDays, minToTime, relativeDayLabel, timeToMin } from './dates';
import { actionExecState } from './actions';

// ---- status ----
export const EXEC_STATES = ['not_started', 'in_progress', 'waiting', 'blocked', 'done'] as const;
export const EXEC_LABEL: Record<string, string> = {
  not_started: 'Not started', in_progress: 'In progress', waiting: 'Waiting', blocked: 'Blocked', done: 'Done',
  disrupted: 'Disrupted', not_done: 'Not done',
};
export const DISRUPTION_REASONS = ['Family', 'Work', 'Health', 'Travel', 'Unexpected event', 'Other'];

// "For the record": how a past day ended stays available
export function showOutcomes(c: Action, today: string): boolean {
  return c.date < today || c.status === 'disrupted' || c.status === 'not_done';
}

// The record's fields for a chosen state (stateOut)
export function stateFields(c: Action, state: string, ctx: string, reason: string | null): Partial<Action> {
  const context = ctx.trim().slice(0, 80) || null;
  if (state === 'done') return { status: 'completed', execState: 'done', statusContext: null, disruptionReason: null };
  if (state === 'disrupted') return { status: 'disrupted', execState: null, statusContext: null, disruptionReason: reason || null };
  if (state === 'not_done') return { status: 'not_done', execState: null, statusContext: null, disruptionReason: null };
  if (state === 'in_progress') return { status: 'partial', execState: 'in_progress', statusContext: null, disruptionReason: null };
  if (state === 'waiting' || state === 'blocked') {
    return { status: c.status === 'partial' ? 'partial' : 'planned', execState: state, statusContext: context, disruptionReason: null };
  }
  return { status: 'planned', execState: 'not_started', statusContext: null, disruptionReason: null };
}

// ---- when ----
export const DURATIONS = [15, 30, 45, 60, 90, 120, 180];
export function durationChoices(current: number | null | undefined): number[] {
  const d = Number(current) || 0;
  return d && !DURATIONS.includes(d) ? [...DURATIONS, d].sort((a, b) => a - b) : DURATIONS;
}
// Remind me: "At its time" and "10 min before" follow the Action's time, clamped at midnight
export function remindAt(kind: 'at' | 'before', time: string): string {
  const t = timeToMin(time);
  return minToTime(Math.max(0, kind === 'at' ? t : t - 10));
}

// ---- the checklist (on the Action: checklist [{id, text, done, doneAt}]) ----
export interface CheckItem { id: string; text: string; done: boolean; doneAt?: string | null }
export const CHECKLIST_MAX = 100;
export function newItemId(): string {
  return 'l' + Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}
// one item per line, as Ledger's paste does; open items keep their order, done ones follow
export function checklistAdd(items: CheckItem[], text: string, makeId: () => string = newItemId): CheckItem[] {
  const lines = text.split(/\n+/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ xX]?\])\s*/, '').trim()).filter(Boolean);
  const add = lines.slice(0, Math.max(0, CHECKLIST_MAX - items.length)).map((t) => ({ id: makeId(), text: t.slice(0, 200), done: false, doneAt: null }));
  return [...items.filter((x) => !x.done), ...add, ...items.filter((x) => x.done)];
}
export function checklistToggle(items: CheckItem[], id: string, nowIso: string): CheckItem[] {
  const next = items.map((x) => (x.id === id ? { ...x, done: !x.done, doneAt: x.done ? null : nowIso } : x));
  return [...next.filter((x) => !x.done), ...next.filter((x) => x.done)];
}
export function checklistEdit(items: CheckItem[], id: string, text: string): CheckItem[] {
  const t = text.trim().slice(0, 200);
  return t ? items.map((x) => (x.id === id ? { ...x, text: t } : x)) : items.filter((x) => x.id !== id);
}
export function hasOwnChecklist(c: Action): boolean {
  return c.sourceType !== 'sweep' && !(c.sourceType === 'home_request' && c.sourceRequestId);
}

// ---- Moves: the open outcomes of the Action's week (ledger_weeks/<week start>) ----
export interface Outcome { id: string; text: string; result?: string | null; order?: number; week?: string }
export function weekOf(dateStr: string, startsOn: 'monday' | 'sunday' = 'monday'): string {
  const d = new Date(dateStr + 'T00:00:00');
  const dow = startsOn === 'sunday' ? 0 : 1;
  return addDays(dateStr, -((d.getDay() - dow + 7) % 7));
}
export function movesList(weeks: Record<string, { outcomes?: Outcome[] }>, dateStr: string, startsOn: 'monday' | 'sunday', linked: string | null): Outcome[] {
  const ws = weekOf(dateStr, startsOn);
  const own = ((weeks[ws] && weeks[ws].outcomes) || []).filter((o) => o && o.id && o.text)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  const list = own.filter((o) => !o.result || o.id === linked);
  if (linked && !list.some((o) => o.id === linked)) {
    for (const w of Object.keys(weeks)) {
      const o = (weeks[w].outcomes || []).find((x) => x && x.id === linked);
      if (o) { list.push({ ...o, week: w }); break; }
    }
  }
  return list;
}

// ---- Goal (ledger_priorities) ----
export interface Goal { id: string; title?: string; horizon?: string; period?: string; status?: string; createdAt?: string }
export function goalPickList(goals: Goal[], keep: string | null): Goal[] {
  return goals.filter((g) => (g.status || 'active') === 'active' || g.id === keep).sort((a, b) => {
    const qa = a.horizon === 'quarter' ? 0 : 1, qb = b.horizon === 'quarter' ? 0 : 1;
    return qa - qb || String(a.period || '').localeCompare(String(b.period || '')) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });
}
export function goalLabel(g: Goal): string {
  const t = String(g.title || 'Untitled goal');
  return g.horizon === 'quarter' && g.period ? 'Q' + String(g.period).slice(6) + ' · ' + t : t;
}

// ---- links (ledger_matters, ledger_conversations) and S&J (ledger_sj) ----
export interface LogEntry { at?: string; kind?: string; text?: string }
export interface Matter { id: string; title?: string; status?: string; log?: LogEntry[] }
export interface Conversation {
  id: string; title?: string; participants?: { name?: string }[]; attentionState?: string; matterId?: string | null;
  waitingOn?: string; log?: LogEntry[]; nextFollowUpAt?: string | null;
}
export interface SJRecord {
  id: string; kind?: string; name?: string; status?: string; detail?: string | null; notes?: string; createdAt?: string; updatedAt?: string;
}
export function convName(v: Conversation): string {
  const t = String(v.title || '').trim();
  if (t) return t;
  const names = (v.participants || []).map((p) => String((p && p.name) || '').trim()).filter(Boolean);
  return names.length ? names.join(', ') : 'Untitled conversation';
}
export function openMatters(ms: Matter[], keep: string | null): Matter[] {
  return ms.filter((m) => m.status !== 'closed' || m.id === keep).sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
}
export function openConversations(cs: Conversation[], keep: string | null): Conversation[] {
  return cs.filter((v) => v.attentionState !== 'closed' || v.id === keep).sort((a, b) => convName(a).localeCompare(convName(b)));
}
export function sjList(all: SJRecord[], kind: 'client' | 'team', keep: string | null): SJRecord[] {
  return all.filter((r) => r.kind === kind && (r.status !== 'archived' || r.id === keep))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
}

// ---- the private timeline (ledger_action_updates) ----
export interface ActionUpdate {
  id: string; type: string; actorRole?: string; text?: string | null; metadata?: Record<string, unknown>; at: number;
}
function dayWord(dateStr: string, today: string): string {
  const diff = Math.round((new Date(dateStr + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) / 86400000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  if (diff > 1 && diff < 7) return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(dateStr + 'T00:00:00').getDay()];
  return relativeDayLabel(dateStr, today);
}
export function actionEventText(e: ActionUpdate, today: string): string {
  const m = e.metadata || {};
  if (e.type === 'comment') return String(e.text || '');
  if (e.type === 'completed') return 'Done ✓';
  if (e.type === 'moved') return m.toDate ? 'Moved to ' + dayWord(String(m.toDate), today) : 'Moved';
  if (e.type === 'status') {
    if (m.reopened) return 'Reopened';
    const to = String(m.toStatus || '');
    if (to === 'not_started') return 'Not started';
    const x = String(m.context || '').trim();
    const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
    if (to === 'waiting') return x ? (/^waiting\b/i.test(x) ? cap(x) : 'Waiting on ' + x) : 'Waiting';
    if (to === 'blocked') return x ? (/^blocked\b/i.test(x) ? cap(x) : 'Blocked by ' + x) : 'Blocked';
    return EXEC_LABEL[to] || 'Updated';
  }
  return 'Updated';
}
export function sortUpdates(list: ActionUpdate[]): ActionUpdate[] {
  return list.slice().sort((a, b) => a.at - b.at || (Number((a.metadata || {}).order) || 0) - (Number((b.metadata || {}).order) || 0));
}

// ---- origin notes ----
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function addedLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return isNaN(d.getTime()) ? '' : 'Added ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}
export function createdLabel(c: Action, now: Date = new Date()): string {
  if (typeof c.createdAt !== 'string') return '';
  const d = new Date(c.createdAt);
  if (isNaN(d.getTime()) || d.getTime() > now.getTime() + 5 * 60000) return '';
  return 'Created ' + d.getDate() + ' ' + LONG_MONTHS[d.getMonth()] + ' ' + d.getFullYear();
}

export { actionExecState };
