// Minimum day (Shaun, 2026-12-16): for a day he feels rough, the smallest thing per area that still
// counts. Minimums are set once (ledger_meta/presets.minimums, keyed by area); Morning Prime asks
// "How's today?", and a minimum day (ledger_plans/<date>.minimumDay) makes one Action per minimum
// and folds the rest of Today away, moving nothing. "Showed up" counts the days at least one
// minimum was met, only from what was recorded: a logged session, a ticked Action, a sweep done.
// Settings' minimums are defaults: turning a day to Minimum asks "What will you commit to today?",
// prefilled from them, plus one free "Anything else" line, and the day keeps its own (minimumDay.items).
// The same rules as index.html's minimum-day block (minimumsOf, minimumAreaMet, showedUpRun …).

import type { Action, Plan, Presets, RoutineItem } from './types';
import { addDays } from './dates';

export type MinimumArea = 'training' | 'food' | 'comms' | 'work' | 'home' | 'other';
export interface MinimumAreaDef { key: MinimumArea; label: string; placeholder: string; category: string }

export const MINIMUM_AREAS: MinimumAreaDef[] = [
  { key: 'training', label: 'Training', placeholder: 'e.g. 10 press-ups', category: 'training' },
  { key: 'food', label: 'Food', placeholder: 'e.g. log one meal', category: 'personal' },
  { key: 'comms', label: 'Comms', placeholder: 'e.g. reply to one person', category: 'communicate' },
  { key: 'work', label: 'Work', placeholder: 'e.g. 15 min on the key task', category: 'work' },
  { key: 'home', label: 'Home & family', placeholder: 'e.g. one thing for the house', category: 'family' },
];
// the day's free line: met only by its Action being ticked
export const MINIMUM_OTHER: MinimumAreaDef = { key: 'other', label: 'Anything else', placeholder: 'e.g. two sets per muscle group', category: 'personal' };
// the day's step lists every area and the free line; Settings lists MINIMUM_AREAS only
export const MINIMUM_DAY_AREAS: MinimumAreaDef[] = [...MINIMUM_AREAS, MINIMUM_OTHER];
export const MINIMUM_TEXT_MAX = 80;
export const SHOWED_UP_LOOKBACK = 365;
// training sessions that count (the Calendar's training kinds, and the older names)
export const MINIMUM_TRAINING_TYPES = ['padel', 'cardio', 'hiit', 'resistance', 'yoga', 'running', 'gym', 'mobility', 'strength'];
// the Action category whose completion meets an area (food and training are met by sessions)
const AREA_CATEGORY: Partial<Record<MinimumArea, string>> = { comms: 'communicate', work: 'work', home: 'family' };

export interface Minimum { area: MinimumArea; label: string; text: string; category: string }

// the minimums set, in the areas' order (an area with no text has none)
export function minimumsOf(presets: Presets | null | undefined): Minimum[] {
  const raw = (presets && (presets as Record<string, unknown>).minimums) as Record<string, { text?: unknown }> | undefined;
  if (!raw || typeof raw !== 'object') return [];
  const out: Minimum[] = [];
  MINIMUM_AREAS.forEach((a) => {
    const t = raw[a.key] && typeof raw[a.key].text === 'string' ? String(raw[a.key].text).trim().slice(0, MINIMUM_TEXT_MAX) : '';
    if (t) out.push({ area: a.key, label: a.label, text: t, category: a.category });
  });
  return out;
}

// Settings: one area's text, built on the minimums as stored (single field)
export function minimumsWith(presets: Presets | null | undefined, area: MinimumArea, text: string): Record<string, { text: string }> {
  const raw = ((presets && (presets as Record<string, unknown>).minimums) || {}) as Record<string, { text: string }>;
  const next: Record<string, { text: string }> = { ...raw };
  const t = String(text || '').trim().slice(0, MINIMUM_TEXT_MAX);
  if (t) next[area] = { ...(raw[area] || {}), text: t }; else delete next[area];
  return next;
}

// ---- the day ----
export type MinimumItems = Partial<Record<MinimumArea, string>>;
export interface MinimumDayRec { on?: boolean; at?: string; by?: 'prime' | 'today'; items?: MinimumItems }
export const minimumDayOf = (plan: Plan | null | undefined): MinimumDayRec | null =>
  (plan && plan.minimumDay && typeof plan.minimumDay === 'object' ? plan.minimumDay as MinimumDayRec : null);
export const isMinimumDay = (plan: Plan | null | undefined): boolean => !!(minimumDayOf(plan) && minimumDayOf(plan)!.on);
// "How's today?" answered: Normal (false) or Minimum (true); null until chosen
export function minimumDayChoice(plan: Plan | null | undefined): boolean | null {
  const r = minimumDayOf(plan);
  return r ? !!r.on : null;
}
export function minimumDayValue(on: boolean, by: 'prime' | 'today', nowIso: string): MinimumDayRec {
  return on ? { on: true, at: nowIso, by } : { on: false, at: nowIso, by };
}

// the day's items, cleaned: known areas, trimmed, capped, empty ones left out
export function minimumItemsClean(items: Record<string, unknown> | null | undefined): MinimumItems {
  const out: MinimumItems = {};
  if (!items || typeof items !== 'object') return out;
  MINIMUM_DAY_AREAS.forEach((a) => {
    const v = items[a.key];
    const t = typeof v === 'string' ? v.trim().slice(0, MINIMUM_TEXT_MAX) : '';
    if (t) out[a.key] = t;
  });
  return out;
}
// the items as minimums, in the step's order
export function minimumsFromItems(items: MinimumItems | null | undefined): Minimum[] {
  const clean = minimumItemsClean(items as Record<string, unknown>);
  return MINIMUM_DAY_AREAS.filter((a) => clean[a.key]).map((a) => ({ area: a.key, label: a.label, text: clean[a.key] as string, category: a.category }));
}
// the minimums a day holds: its own items once it's a minimum day with them, else the defaults
export function minimumsForDay(plan: Plan | null | undefined, presets: Presets | null | undefined): Minimum[] {
  const r = minimumDayOf(plan);
  if (r && r.on && r.items && typeof r.items === 'object') return minimumsFromItems(r.items);
  return minimumsOf(presets);
}
// the step's fields: the day's own texts while it's on, else each area's Settings default ('' if none)
export function minimumDraft(plan: Plan | null | undefined, presets: Presets | null | undefined): Record<MinimumArea, string> {
  const out = {} as Record<MinimumArea, string>;
  const from = isMinimumDay(plan) ? minimumsForDay(plan, presets) : minimumsOf(presets);
  MINIMUM_DAY_AREAS.forEach((a) => { out[a.key] = ''; });
  from.forEach((m) => { out[m.area] = m.text; });
  return out;
}
// Commit: the plan's minimumDay, built on what's there (first at/by kept when changing)
export function minimumDayCommit(existing: MinimumDayRec | null | undefined, items: MinimumItems, by: 'prime' | 'today', nowIso: string): MinimumDayRec {
  const was = existing && existing.on ? existing : null;
  return { ...(existing || {}), on: true, at: was && was.at ? was.at : nowIso, by: was && was.by ? was.by : by, items: minimumItemsClean(items as Record<string, unknown>) };
}
// what Commit does to the day's minimum Actions: make the newly filled, rename the changed, remove
// the cleared — a ticked one is evidence and is never renamed or removed
export function minimumChanges(dateStr: string, items: MinimumItems, actions: Action[], nowIso: string): {
  make: { id: string; record: Omit<Action, 'id'> }[]; rename: { id: string; title: string }[]; remove: string[];
} {
  const want = minimumsFromItems(items);
  const byId: Record<string, Action> = {};
  actions.forEach((c) => { if (c.date === dateStr && isMinimumAction(c)) byId[c.id] = c; });
  const make: { id: string; record: Omit<Action, 'id'> }[] = [], rename: { id: string; title: string }[] = [], remove: string[] = [];
  const keep = new Set<string>();
  want.forEach((m) => {
    const x = minimumAction(dateStr, m, nowIso);
    keep.add(x.id);
    const have = byId[x.id];
    const title = m.text.slice(0, 200);
    if (!have) make.push(x);
    else if (have.status !== 'completed' && have.title !== title) rename.push({ id: x.id, title });
  });
  Object.keys(byId).forEach((id) => {
    if (!keep.has(id) && id.startsWith('minimum-' + dateStr + '-') && byId[id].status !== 'completed') remove.push(id);
  });
  return { make, rename, remove };
}

export const minimumActionId = (dateStr: string, area: MinimumArea | string): string => 'minimum-' + dateStr + '-' + area;
export const isMinimumAction = (c: Action): boolean => c.sourceType === 'minimum';

// the Action a minimum becomes for the day (fixed id, so making it twice makes it once)
export function minimumAction(dateStr: string, m: Minimum, nowIso: string): { id: string; record: Omit<Action, 'id'> } {
  return {
    id: minimumActionId(dateStr, m.area),
    record: {
      date: dateStr, originalDate: dateStr, title: m.text.slice(0, 200), category: m.category, status: 'planned',
      priorityId: null, minVersion: null, disruptionReason: null, sourceType: 'minimum', minimumArea: m.area, createdAt: nowIso,
    },
  };
}
// turning it off: only the day's minimum Actions not done (done ones are evidence and stay)
export function minimumActionsToRemove(dateStr: string, actions: Action[]): Action[] {
  return actions.filter((c) => c.date === dateStr && isMinimumAction(c) && c.status !== 'completed' && c.id.startsWith('minimum-' + dateStr + '-'));
}

// ---- evidence ----
interface DayFacts { types: Set<string>; doneCats: Set<string>; doneMin: Set<string>; swept: boolean }
// dayMinimums: a minimum day's own minimums (from its plan's items), which count that day
export interface MinimumIndex { days: Record<string, DayFacts>; minimumDays: Set<string>; dayMinimums: Record<string, Minimum[]> }

export interface MinimumSources {
  actions: Action[];
  sessions: { type?: unknown; date?: unknown }[];
  plans: Record<string, Plan | null | undefined>;
}

const fresh = (): DayFacts => ({ types: new Set(), doneCats: new Set(), doneMin: new Set(), swept: false });

// every date's evidence, read once
export function minimumIndex(src: MinimumSources): MinimumIndex {
  const days: Record<string, DayFacts> = {};
  const day = (d: string) => (days[d] = days[d] || fresh());
  const seen = new Set<string>();
  src.actions.forEach((c) => {
    if (!c || !c.date || c.status !== 'completed' || seen.has(c.id)) return;
    seen.add(c.id);
    const f = day(c.date);
    if (c.category) f.doneCats.add(String(c.category));
    if (isMinimumAction(c) && c.minimumArea) f.doneMin.add(String(c.minimumArea));
  });
  src.sessions.forEach((x) => { if (x && typeof x.date === 'string' && x.type) day(x.date).types.add(String(x.type)); });
  const minimumDays = new Set<string>();
  const dayMinimums: Record<string, Minimum[]> = {};
  Object.keys(src.plans).forEach((d) => {
    const p = src.plans[d];
    if (!p) return;
    const sw = p.sweep as { sweptAt?: unknown } | undefined;
    if (sw && sw.sweptAt) day(d).swept = true;
    if (isMinimumDay(p)) {
      minimumDays.add(d);
      const it = (p.minimumDay as MinimumDayRec).items;
      if (it && typeof it === 'object') dayMinimums[d] = minimumsFromItems(it);
    }
  });
  return { days, minimumDays, dayMinimums };
}

// one area met on a date, by the record alone
export function minimumAreaMet(area: MinimumArea, dateStr: string, idx: MinimumIndex): boolean {
  const f = idx.days[dateStr];
  if (!f) return false;
  if (f.doneMin.has(area)) return true;
  if (area === 'other') return false;
  if (area === 'training') return MINIMUM_TRAINING_TYPES.some((t) => f.types.has(t));
  if (area === 'food') return f.types.has('nutrition');
  if (area === 'comms' && f.swept) return true;
  const cat = AREA_CATEGORY[area];
  return !!cat && f.doneCats.has(cat);
}
export const minimumsMet = (minimums: Minimum[], dateStr: string, idx: MinimumIndex): Minimum[] =>
  minimums.filter((m) => minimumAreaMet(m.area, dateStr, idx));
// the minimums that count on a date: that day's own when it set them, else the defaults
export const minimumsOn = (defaults: Minimum[], dateStr: string, idx: MinimumIndex): Minimum[] =>
  idx.dayMinimums[dateStr] || defaults;
// at least one of that day's minimums met — any day, minimum or normal. A ticked minimum Action
// always counts, even if its area was cleared from the day's minimum after it was ticked.
export function showedUpOn(defaults: Minimum[], dateStr: string, idx: MinimumIndex): boolean {
  const f = idx.days[dateStr];
  if (f && f.doneMin.size) return true;
  return minimumsOn(defaults, dateStr, idx).some((m) => minimumAreaMet(m.area, dateStr, idx));
}

export interface ShowedUp { run: number; today: boolean; longest: number; minimumDays30: number; capped: boolean }

// the run: consecutive days met, ending today if today is met, else yesterday (today not yet
// met never ends it); at most a year back. Longest run and minimum days in the last 30 too.
export function showedUpRun(today: string, minimums: Minimum[], idx: MinimumIndex): ShowedUp {
  const any = minimums.length > 0 || Object.keys(idx.dayMinimums).some((k) => idx.dayMinimums[k].length > 0);
  const met = (d: string) => showedUpOn(minimums, d, idx);
  const todayMet = any ? met(today) : false;
  let run = 0, d = todayMet ? today : addDays(today, -1);
  const stop = addDays(today, -SHOWED_UP_LOOKBACK);
  if (any) while (d > stop && met(d)) { run++; d = addDays(d, -1); }
  let longest = 0, cur = 0;
  if (any) {
    for (let i = SHOWED_UP_LOOKBACK - 1; i >= 0; i--) {
      if (met(addDays(today, -i))) { cur++; if (cur > longest) longest = cur; } else if (i > 0) cur = 0;
    }
  }
  let minimumDays30 = 0;
  for (let i = 0; i < 30; i++) if (idx.minimumDays.has(addDays(today, -i))) minimumDays30++;
  return { run, today: todayMet, longest: Math.max(longest, run), minimumDays30, capped: run >= SHOWED_UP_LOOKBACK };
}

const n = (r: ShowedUp) => (r.capped ? SHOWED_UP_LOOKBACK + '+' : String(r.run));
// Today's line (never "missed", "broke" or "lost"); null when no minimum is set
export function showedUpLine(minimums: Minimum[], r: ShowedUp): string | null {
  if (!minimums.length) return null;
  if (r.today) return r.run >= 2 ? '✓ Showed up today · ' + n(r) + ' days running' : '✓ Showed up today';
  if (r.run >= 1) return 'Showed up ' + n(r) + (r.run === 1 ? ' day' : ' days') + ' running — one minimum keeps it going';
  return 'One minimum starts a run';
}
export const SHOWED_UP_NOTE = 'Counted from what you logged and ticked.';

// ---- Morning Prime and Wind-down shrink on a minimum day ----
// Prime keeps only the intention; every other step folds under "The rest, if you feel like it"
export const primeMinimumKeeps = (item: RoutineItem): boolean => item.key === 'intention';
export function primeMinimumSplit<T extends { item: RoutineItem }>(items: T[]): { keep: T[]; rest: T[] } {
  return { keep: items.filter((x) => primeMinimumKeeps(x.item)), rest: items.filter((x) => !primeMinimumKeeps(x.item)) };
}
// Prime on a minimum day: done once the intention is resolved (the minimums are Actions)
export function primeMinimumProgress(items: { item: RoutineItem; resolved: boolean }[], intention: string): { resolved: number; total: number; complete: boolean } {
  const keep = items.filter((x) => primeMinimumKeeps(x.item));
  const total = Math.max(1, keep.length);
  const resolved = keep.length ? keep.filter((x) => x.resolved).length : (intention.trim() ? 1 : 0);
  return { resolved, total, complete: resolved === total };
}
// Wind-down keeps only "Review today"
export const WIND_DOWN_MINIMUM_CHECK = 'wd-check-review';
export const windDownMinimumKeeps = (checkId: string): boolean => checkId === WIND_DOWN_MINIMUM_CHECK;

// Catch-up's overall day: a minimum day starts on "Minimum day" (still changeable)
export const DAY_STATUS_MINIMUM = 'minimum';
export const DAY_STATUS_MINIMUM_LABEL = 'Minimum day';
export function minimumPreselect(status: string | null | undefined, plan: Plan | null | undefined): string | null {
  return status || (isMinimumDay(plan) ? DAY_STATUS_MINIMUM : null);
}

// Today on a minimum day: the minimum Actions, and everything else counted for its fold
export function minimumSplit(actions: Action[]): { minimum: Action[]; rest: Action[] } {
  return { minimum: actions.filter(isMinimumAction), rest: actions.filter((c) => !isMinimumAction(c)) };
}
