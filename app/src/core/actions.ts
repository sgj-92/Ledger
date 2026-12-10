// Actions on Today, ported from index.html (renderCommitments, sortByOrderHint,
// toggleCommitmentQuickStatus, normaliseExecState, actionTimelineEvents, saveCommitment).
// Everything here is pure: it says what to write, and the data layer writes it as a
// field-level update, so fields this app doesn't know about are never touched.

import { Action, Plan } from './types';
import { addDays, clipText, hhmm } from './dates';

export const KEY_TASK_MAX = 3;

export function actionTime(c: Action | null | undefined): string | null {
  return c ? hhmm(c.time) : null;
}

// Untimed items keep their place in the order; timed items keep the places timed items
// hold, sorted by time among themselves.
export function applyTimeOrder<T>(items: T[], timeOf: (x: T) => string | null): T[] {
  const slots: number[] = [];
  const timed: { x: T; t: string; i: number }[] = [];
  items.forEach((x, i) => {
    const t = timeOf(x);
    if (t) { slots.push(i); timed.push({ x, t, i }); }
  });
  if (timed.length < 2) return items;
  timed.sort((a, b) => (a.t === b.t ? a.i - b.i : a.t < b.t ? -1 : 1));
  const out = items.slice();
  slots.forEach((pos, k) => { out[pos] = timed[k].x; });
  return out;
}

export function sortByOrderHint(items: Action[], orderIds: string[] | undefined): Action[] {
  const idx: Record<string, number> = {};
  (orderIds || []).forEach((id, i) => { idx[id] = i; });
  const sorted = items.slice().sort((a, b) => {
    const ai = idx[a.id];
    const bi = idx[b.id];
    if (ai != null && bi != null) return ai - bi;
    if (ai != null) return -1;
    if (bi != null) return 1;
    const ac = a.createdAt || '';
    const bc = b.createdAt || '';
    if (ac !== bc) return ac < bc ? -1 : 1;
    return (a.id || '') < (b.id || '') ? -1 : 1;
  });
  return applyTimeOrder(sorted, actionTime);
}

export interface TodayActions {
  roadblocks: Action[];
  open: Action[];
  done: Action[];
  outstanding: number;
}

// The day's Actions as Today shows them in its Order view: roadblocks apart, then the
// open ones in the day's order, then the done ones.
export function todayActions(all: Action[], dateStr: string, plan: Plan | null): TodayActions {
  const todays = all.filter((c) => c.date === dateStr);
  const roadblocks = todays.filter((c) => c.category === 'roadblock');
  const actionable = sortByOrderHint(todays.filter((c) => c.category !== 'roadblock'), plan?.actionOrder);
  const open = actionable.filter((c) => c.status !== 'completed');
  const done = actionable.filter((c) => c.status === 'completed');
  return { roadblocks, open, done, outstanding: open.length };
}

export function actionExecState(c: Partial<Action> | null | undefined): string {
  if (!c) return 'not_started';
  if (c.status === 'completed') return 'done';
  if (c.status === 'disrupted' || c.status === 'not_done') return c.status;
  if (c.execState === 'waiting' || c.execState === 'blocked') return c.execState;
  if (c.status === 'partial') return 'in_progress';
  return 'not_started';
}

// Done and reopened keep the state honest whichever way the record changed (mutates `item`).
export function normaliseExecState(item: Partial<Action>, prev: Partial<Action> | null): void {
  if (item.status === 'completed') {
    if (item.execState !== 'done' && (item.execState || prev)) { item.execState = 'done'; item.statusContext = null; }
  } else if (item.execState === 'done') {
    item.execState = 'not_started'; item.statusContext = null;
  } else if (item.status === 'disrupted' || item.status === 'not_done') {
    if (item.execState) { item.execState = null; item.statusContext = null; }
  }
}

export interface TimelineEvent { type: 'completed' | 'status' | 'moved'; metadata: Record<string, unknown> }

export function actionTimelineEvents(prev: Partial<Action>, next: Partial<Action>): TimelineEvent[] {
  const evs: TimelineEvent[] = [];
  const from = actionExecState(prev);
  const to = actionExecState(next);
  if (prev.status !== 'completed' && next.status === 'completed') evs.push({ type: 'completed', metadata: { fromStatus: from } });
  else if (prev.status === 'completed' && next.status !== 'completed') evs.push({ type: 'status', metadata: { fromStatus: 'done', toStatus: to, reopened: true } });
  else if (from !== to || ((to === 'waiting' || to === 'blocked') && (prev.statusContext || '') !== (next.statusContext || '')))
    evs.push({ type: 'status', metadata: { fromStatus: from, toStatus: to, context: to === 'waiting' || to === 'blocked' ? next.statusContext || null : null } });
  if ((prev.date || null) !== (next.date || null) && next.date) evs.push({ type: 'moved', metadata: { fromDate: prev.date || null, toDate: next.date } });
  return evs;
}

export interface ActionChange {
  patch: Record<string, unknown>;     // only the fields that change
  events: TimelineEvent[];            // the private timeline's facts (ledger_action_updates)
}

// An edit to an Action: the fields named in `changes`, plus what Ledger derives from them
// (the exec state on done/reopen, the move count and key-task standing on a move).
export function changeAction(prev: Action, changes: Partial<Action>): ActionChange {
  const next: Partial<Action> = { ...prev, ...changes };
  normaliseExecState(next, prev);
  const patch: Record<string, unknown> = { ...changes };
  if (next.execState !== prev.execState) patch.execState = next.execState ?? null;
  if (next.statusContext !== prev.statusContext && 'statusContext' in next) patch.statusContext = next.statusContext ?? null;
  if (changes.date && prev.date && changes.date !== prev.date) {
    patch.moveCount = (Number(prev.moveCount) || 0) + 1;
    // key-task standing belongs to the day it was chosen for
    if (prev.isKeyTask) patch.isKeyTask = false;
    if (!prev.originalDate) patch.originalDate = actionOriginalDate(prev);
  }
  for (const k of Object.keys(patch)) {
    if (JSON.stringify(patch[k]) === JSON.stringify(prev[k])) delete patch[k];
  }
  return { patch, events: actionTimelineEvents(prev, { ...prev, ...patch }) };
}

export function actionOriginalDate(c: Partial<Action>): string | undefined {
  if (c.originalDate) return c.originalDate;
  if (typeof c.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(c.createdAt)) return c.createdAt.slice(0, 10);
  return c.date;
}

// Which Actions this app hands to Ledger to complete, because completing them there does
// more than tick (the Comms sweep marks channels replied; a linked conversation asks what
// happens next; a matter logs the movement). One implementation of those, not two.
export function completesInLedger(c: Action): string | null {
  if (c.status === 'completed') return null;
  if (c.sourceType === 'sweep') return 'The Comms sweep is finished in Ledger.';
  if (c.conversationId) return 'This Action belongs to a conversation — finish it in Ledger.';
  if (c.matterId) return 'This Action belongs to a matter — finish it in Ledger.';
  return null;
}

export function toggleDone(c: Action): ActionChange {
  return changeAction(c, { status: c.status === 'completed' ? 'planned' : 'completed' });
}

// The "why it matters" line, as the web sheet writes it: only when it changed, and then it
// is his (no longer Claude's suggestion).
export function whyChange(c: Action, text: string): Partial<Action> {
  const now = clipText(text, 140);
  const was = c.why != null ? c.why : null;
  if (now !== (was || '') || (was === null && now)) return { why: now, whySuggested: false };
  return {};
}

export function newAction(dateStr: string, title: string, nowIso: string, extra: Partial<Action> = {}): Omit<Action, 'id'> {
  return {
    date: dateStr,
    originalDate: dateStr,
    title: clipText(title, 200),
    priorityId: null,
    minVersion: null,
    status: 'planned',
    disruptionReason: null,
    category: 'work',
    createdAt: nowIso,
    ...extra,
  };
}

export function keyTaskCount(all: Action[], dateStr: string): number {
  return all.filter((c) => c.date === dateStr && c.isKeyTask && c.category !== 'roadblock').length;
}

export function moveTargets(today: string): { label: string; date: string }[] {
  return [
    { label: 'Today', date: today },
    { label: 'Tomorrow', date: addDays(today, 1) },
    { label: 'In 2 days', date: addDays(today, 2) },
    { label: 'Next week', date: addDays(today, 7) },
  ];
}

// The categories, labels and colours of Quick capture (index.html QUICK_CAPTURE_CATEGORIES)
export const CATEGORIES: { key: string; label: string; color: string }[] = [
  { key: 'mind', label: 'Mind Dump', color: '#8f7ab8' },
  { key: 'success', label: 'Success', color: '#7aa561' },
  { key: 'work', label: 'Work', color: '#7d93a6' },
  { key: 'communicate', label: 'Communicate', color: '#5b978f' },
  { key: 'family', label: 'Family', color: '#96849a' },
  { key: 'personal', label: 'Personal', color: '#bb7b83' },
  { key: 'training', label: 'Training', color: '#bf9a6a' },
  { key: 'roadblock', label: 'Roadblock', color: '#c66a54' },
];

export function categoryOf(key: string | null | undefined) {
  return CATEGORIES.find((c) => c.key === key) || null;
}
