// Current Focus, its timer and the day's focus block — ported from index.html (focusDoc,
// clearedFocusDoc, setFocusTimer, extendFocusTimer, focusBlockOf, focusBlockPhase,
// focusBlockLeft, startFocusBlock). The focus lives at ledger_meta/currentFocus and must
// pass the rules' focusShape; the block lives on the day's plan record.

import { Action, FocusBlock, FocusDoc, Plan } from './types';
import { clipText, hhmm, timeToMin } from './dates';

export const FOCUS_TIMER_CHOICES = [10, 15, 25, 30, 45, 60, 90];
export const FOCUS_BLOCK_LENGTHS = [30, 45, 60, 90, 120];

export interface FocusTarget { type: 'action' | 'prime' | 'training' | 'sprint_item'; sourceId: string; childId?: string | null; title: string }

export function focusForAction(c: Action): FocusTarget {
  return { type: 'action', sourceId: c.id, childId: null, title: c.title };
}
export function focusForPrime(today: string): FocusTarget {
  return { type: 'prime', sourceId: today, childId: null, title: 'Morning Prime' };
}

export function focusDoc(t: FocusTarget, ownerUid: string, deviceId: string, today: string, nowIso: string): FocusDoc {
  return {
    ownerUid, type: t.type, sourceId: t.sourceId, childId: t.childId || null, title: clipText(t.title, 300),
    date: today, setAt: nowIso, updatedAt: nowIso, sourceDeviceId: deviceId, status: 'active',
  };
}

export function clearedFocusDoc(ownerUid: string, deviceId: string, nowIso: string): FocusDoc {
  return { ownerUid, status: 'cleared', clearedAt: nowIso, updatedAt: nowIso, sourceDeviceId: deviceId };
}

export function focusActive(f: FocusDoc | null | undefined): FocusDoc | null {
  return f && f.status === 'active' ? f : null;
}

export function focusIsAction(f: FocusDoc | null | undefined, id: string): boolean {
  const a = focusActive(f);
  return !!(a && a.type === 'action' && a.sourceId === id);
}

export function focusLeftMs(f: FocusDoc | null | undefined, nowMs: number = Date.now()): number {
  if (!f || !f.endsAt) return 0;
  const end = new Date(f.endsAt).getTime();
  return isNaN(end) ? 0 : Math.max(0, end - nowMs);
}

export function withTimer(f: FocusDoc, min: number | null, deviceId: string, nowMs: number): FocusDoc {
  const nowIso = new Date(nowMs).toISOString();
  return {
    ...f, updatedAt: nowIso, sourceDeviceId: deviceId,
    timerMin: min ? min : null, endsAt: min ? new Date(nowMs + min * 60000).toISOString() : null,
  };
}

export function extendTimer(f: FocusDoc, min: number, deviceId: string, nowMs: number): FocusDoc {
  const from = Math.max(nowMs, f.endsAt ? new Date(f.endsAt).getTime() : 0);
  return {
    ...f, updatedAt: new Date(nowMs).toISOString(), sourceDeviceId: deviceId,
    timerMin: (f.timerMin || 0) + min, endsAt: new Date(from + min * 60000).toISOString(),
  };
}

export function fmtClock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? h + ':' : '') + mm + ':' + String(sec).padStart(2, '0');
}

// ---- the focus block ----
export function focusBlockOf(plan: Plan | null | undefined): FocusBlock | null {
  const fb = plan && plan.focusBlock;
  const t = fb ? hhmm(fb.time) : null;
  return fb && t ? { time: t, durationMin: Number(fb.durationMin) || 60, actionId: fb.actionId || null, lockedAt: fb.lockedAt || null } : null;
}

function minutesOfDay(now: Date): number {
  return now.getHours() * 60 + now.getMinutes();
}

// 'before' | 'now' | 'after' for a block on `dateStr`, seen from `today` at `now`
export function focusBlockPhase(fb: FocusBlock | null, dateStr: string, today: string, now: Date = new Date()): 'before' | 'now' | 'after' {
  if (!fb || dateStr !== today) return dateStr > today ? 'before' : 'after';
  const n = minutesOfDay(now);
  const start = timeToMin(fb.time);
  const end = start + fb.durationMin;
  return n < start ? 'before' : n < end ? 'now' : 'after';
}

export function focusBlockLeft(fb: FocusBlock, now: Date = new Date()): number {
  return Math.max(5, timeToMin(fb.time) + fb.durationMin - minutesOfDay(now));
}

// Start: the focus timer on the block's Action, for what the block has left (or its whole
// length before it starts). Null when there's no open Action to focus on.
export function focusBlockStartDoc(fb: FocusBlock, action: Action | null, ownerUid: string, deviceId: string, today: string, now: Date = new Date()): FocusDoc | null {
  if (!action || action.status === 'completed') return null;
  const min = focusBlockPhase(fb, today, today, now) === 'now' ? focusBlockLeft(fb, now) : fb.durationMin;
  const d = focusDoc(focusForAction(action), ownerUid, deviceId, today, now.toISOString());
  d.timerMin = min;
  d.endsAt = new Date(now.getTime() + min * 60000).toISOString();
  return d;
}

// The block's Action choices, as the web sheet lists them: today's open Actions (not
// roadblocks or Prime steps), in the day's order, key tasks first.
export function focusBlockChoices(ordered: Action[]): Action[] {
  const acts = ordered.filter((c) => c.status !== 'completed' && c.category !== 'roadblock' && c.sourceType !== 'prime');
  return acts.slice().sort((a, b) => (b.isKeyTask ? 1 : 0) - (a.isKeyTask ? 1 : 0));
}

// The default start for a new block: the next half hour at least 15 minutes away (before
// 21:00), otherwise 09:30
export function defaultBlockTime(dateStr: string, today: string, now: Date = new Date()): string {
  const next = Math.ceil((minutesOfDay(now) + 15) / 30) * 30;
  if (dateStr === today && next < 21 * 60) {
    return ('0' + Math.floor(next / 60)).slice(-2) + ':' + ('0' + (next % 60)).slice(-2);
  }
  return '09:30';
}
