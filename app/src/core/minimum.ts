// Minimum day (Shaun, 2026-12-16): for a day he feels rough, the smallest thing per area that still
// counts. Settings' minimums (ledger_meta/presets.minimums, keyed by area) are defaults: choosing
// Minimum asks "What will you commit to today?", prefilled from them plus one free "Anything else"
// line, and the day keeps its own (ledger_plans/<date>.minimumDay.items). A minimum day makes one
// Action per text and folds the rest of Today away, moving nothing. "Showed up" counts the days at
// least one minimum was met, only from what was recorded: a logged session, a ticked Action, a
// sweep done. The same rules, under the same names, as index.html's "Minimum day" block
// (minimumsOf, minimumActionPlan, showedUpIndex, showedUpStats …); the rest are native helpers.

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
// the day's own step adds one free line: met only by its Action, done
export const MINIMUM_OTHER: MinimumAreaDef = { key: 'other', label: 'Anything else', placeholder: 'e.g. ten minutes outside', category: 'personal' };
export const minimumStepAreas = (): MinimumAreaDef[] => MINIMUM_AREAS.concat([MINIMUM_OTHER]);
export const MINIMUM_TEXT_MAX = 80;
export const SHOWED_UP_LOOKBACK = 365;
// the training sessions that count (index.html's PLAN_TRAINING_TYPES)
export const MINIMUM_TRAINING_TYPES = ['padel', 'cardio', 'hiit', 'resistance', 'yoga'];

export interface Minimum { area: MinimumArea; label: string; text: string; category: string }
export type MinimumItems = Partial<Record<MinimumArea, string>>;
export interface MinimumDayRec { on?: boolean; at?: string; by?: 'prime' | 'today'; items?: MinimumItems }

const clip = (v: unknown): string => String(v == null ? '' : v).trim().slice(0, MINIMUM_TEXT_MAX);

// the minimums he has set, in the areas' order
export function minimumsOf(presets: Presets | null | undefined): Minimum[] {
  const m = ((presets && (presets as Record<string, unknown>).minimums) || {}) as Record<string, { text?: unknown } | undefined>;
  return MINIMUM_AREAS.filter((a) => m[a.key] && clip(m[a.key]!.text)).map((a) => ({ area: a.key, label: a.label, text: clip(m[a.key]!.text), category: a.category }));
}
// a day's own minimums ({ area: text }) as the same list, in the step's order
export function minimumsFromItems(items: MinimumItems | Record<string, unknown> | null | undefined): Minimum[] {
  const it = (items || {}) as Record<string, unknown>;
  return minimumStepAreas().filter((a) => clip(it[a.key])).map((a) => ({ area: a.key, label: a.label, text: clip(it[a.key]), category: a.category }));
}

// Settings (native): one area's default, built on the minimums as stored; empty deletes it
export function minimumsWith(presets: Presets | null | undefined, area: MinimumArea, text: string): Record<string, { text: string }> {
  const raw = ((presets && (presets as Record<string, unknown>).minimums) || {}) as Record<string, { text: string }>;
  const next: Record<string, { text: string }> = { ...raw };
  const t = clip(text);
  if (t) next[area] = { ...(raw[area] || {}), text: t }; else delete next[area];
  return next;
}

// ---- the day ----
export const minimumDayOf = (plan: Plan | null | undefined): MinimumDayRec | null =>
  (plan && plan.minimumDay && typeof plan.minimumDay === 'object' ? plan.minimumDay as MinimumDayRec : null);
export const minimumDayOn = (plan: Plan | null | undefined): boolean => !!(minimumDayOf(plan) && minimumDayOf(plan)!.on);
// "How's today?": 'minimum' | 'normal' | null (not chosen yet)
export function minimumDayChoice(plan: Plan | null | undefined): 'minimum' | 'normal' | null {
  const md = minimumDayOf(plan);
  return !md ? null : md.on ? 'minimum' : 'normal';
}
// the day's own texts while it's a minimum day that set them, else null
export function minimumDayItems(plan: Plan | null | undefined): MinimumItems | null {
  const md = minimumDayOf(plan);
  return md && md.on && md.items && typeof md.items === 'object' ? md.items : null;
}
// what the step opens with, per area: the day's own texts, else Settings' defaults ('' for none)
export function minimumStepDraft(plan: Plan | null | undefined, presets: Presets | null | undefined): Record<MinimumArea, string> {
  const own = minimumDayItems(plan) as Record<string, unknown> | null;
  const defs = ((presets && (presets as Record<string, unknown>).minimums) || {}) as Record<string, { text?: unknown } | undefined>;
  const out = {} as Record<MinimumArea, string>;
  minimumStepAreas().forEach((a) => {
    out[a.key] = own ? String(own[a.key] || '') : (defs[a.key] && defs[a.key]!.text ? String(defs[a.key]!.text) : '');
  });
  return out;
}
// native: the minimums a day holds — its own once it set them, else the defaults
export function minimumsForDay(plan: Plan | null | undefined, presets: Presets | null | undefined): Minimum[] {
  const own = minimumDayItems(plan);
  return own ? minimumsFromItems(own) : minimumsOf(presets);
}
// native: the items as stored — known areas, trimmed, capped, empty ones left out
export function minimumItemsClean(items: MinimumItems | Record<string, unknown> | null | undefined): MinimumItems {
  const out: MinimumItems = {};
  minimumsFromItems(items).forEach((m) => { out[m.area] = m.text; });
  return out;
}
// Normal, or a day turned back to Normal: { on: false, at, by }
export function minimumDayValue(on: boolean, by: 'prime' | 'today', nowIso: string): MinimumDayRec {
  return { on, at: nowIso, by };
}
// Commit: the plan's minimumDay, built on the record (the first at/by kept when changing)
export function minimumDayCommit(existing: MinimumDayRec | null | undefined, items: MinimumItems, by: 'prime' | 'today', nowIso: string): MinimumDayRec {
  const was = existing && existing.on ? existing : null;
  return { ...(existing || {}), on: true, at: was && was.at ? was.at : nowIso, by: was && was.by ? was.by : by, items: minimumItemsClean(items) };
}

export const minimumActionId = (dateStr: string, area: MinimumArea | string): string => 'minimum-' + dateStr + '-' + area;
export const isMinimumAction = (c: Action | null | undefined): boolean => !!(c && c.sourceType === 'minimum');
export function minimumActionRecord(dateStr: string, m: { area: MinimumArea; text: string; category: string }, nowIso: string): Action {
  return {
    id: minimumActionId(dateStr, m.area), date: dateStr, originalDate: dateStr, title: String(m.text).slice(0, 200),
    category: m.category, status: 'planned', priorityId: null, minVersion: null, disruptionReason: null,
    sourceType: 'minimum', minimumArea: m.area, createdAt: nowIso,
  } as Action;
}
// the Action writes that bring a day's minimum Actions in line with its texts:
// { add: [record], rename: [{ id, title }], remove: [id] }. Done ones are never touched.
export function minimumActionPlan(dateStr: string, items: MinimumItems | null | undefined, existing: Action[], nowIso: string): {
  add: Action[]; rename: { id: string; title: string }[]; remove: string[];
} {
  const out = { add: [] as Action[], rename: [] as { id: string; title: string }[], remove: [] as string[] };
  const it = (items || {}) as Record<string, unknown>;
  minimumStepAreas().forEach((a) => {
    const text = clip(it[a.key]);
    const id = minimumActionId(dateStr, a.key);
    const have = (existing || []).find((c) => c.id === id);
    if (text && !have) out.add.push(minimumActionRecord(dateStr, { area: a.key, text, category: a.category }, nowIso));
    else if (text && have && have.status !== 'completed' && have.title !== text) out.rename.push({ id, title: text });
    else if (!text && have && have.status !== 'completed') out.remove.push(id);
  });
  return out;
}
// native: turning a day back to Normal removes only its minimum Actions not done (done ones stay)
export function minimumActionsToRemove(dateStr: string, actions: Action[]): Action[] {
  return actions.filter((c) => c.date === dateStr && isMinimumAction(c) && c.status !== 'completed' && c.id.startsWith('minimum-' + dateStr + '-'));
}

// ---- evidence ----
// what each date holds, built once: that day's own minimums (or null), done categories, ticked minimums
export interface ShowedUpDay {
  training: boolean; nutrition: boolean; swept: boolean; minimumDay: boolean; items: MinimumItems | null;
  done: Record<string, true>; minimumDone: Record<string, true>;
}
export type ShowedUpIx = Record<string, ShowedUpDay>;

export function showedUpIndex(
  sessionList: { type?: unknown; date?: unknown }[], actionList: Action[], planList: (Plan | null | undefined)[],
): ShowedUpIx {
  const ix: ShowedUpIx = {};
  const day = (d: string) => ix[d] || (ix[d] = { training: false, nutrition: false, swept: false, minimumDay: false, items: null, done: {}, minimumDone: {} });
  (sessionList || []).forEach((s) => {
    if (!s || typeof s.date !== 'string' || !s.date) return;
    if (MINIMUM_TRAINING_TYPES.indexOf(String(s.type)) > -1) day(s.date).training = true;
    else if (s.type === 'nutrition') day(s.date).nutrition = true;
  });
  (actionList || []).forEach((c) => {
    if (!c || !c.date || c.status !== 'completed' || c.category === 'roadblock') return;
    const d = day(c.date);
    if (c.category) d.done[String(c.category)] = true;
    if (isMinimumAction(c) && c.minimumArea) d.minimumDone[String(c.minimumArea)] = true;
  });
  (planList || []).forEach((p) => {
    if (!p || !p.date) return;
    const sw = p.sweep as { sweptAt?: unknown } | undefined;
    if (sw && sw.sweptAt) day(p.date).swept = true;
    if (minimumDayOn(p)) { day(p.date).minimumDay = true; day(p.date).items = minimumDayItems(p); }
  });
  return ix;
}
// is one area's minimum met by that date's evidence?
export function minimumAreaMet(area: MinimumArea, d: ShowedUpDay | null | undefined): boolean {
  if (!d) return false;
  if (d.minimumDone[area]) return true;
  if (area === 'training') return d.training;
  if (area === 'food') return d.nutrition;
  if (area === 'comms') return !!d.done.communicate || d.swept;
  if (area === 'work') return !!d.done.work;
  if (area === 'home') return !!d.done.family;
  return false;   // 'other': only its own Action, done
}
// the areas that count on a date: the day's own minimums when it set them, else the defaults
export const minimumAreasOn = (mins: Minimum[], d: ShowedUpDay | null | undefined): MinimumArea[] =>
  (d && d.items ? minimumsFromItems(d.items) : mins).map((m) => m.area);
// a ticked minimum Action always counts, even for an area later cleared from the day
export function showedUpOn(mins: Minimum[], d: ShowedUpDay | null | undefined): boolean {
  if (!d) return false;
  if (Object.keys(d.minimumDone).length) return true;
  return minimumAreasOn(mins, d).some((a) => minimumAreaMet(a, d));
}
// is there anything to count yet: defaults, or any day that set its own
export const showedUpAny = (mins: Minimum[], ix: ShowedUpIx): boolean => mins.length > 0 || Object.keys(ix).some((k) => !!ix[k].items);

export interface ShowedUpStats { run: number; metToday: boolean; longest: number; minimumDays30: number; capped: boolean }
// The run ends today once today is met, else yesterday: a today not met yet never breaks it.
// Looks back a year at most.
export function showedUpStats(today: string, mins: Minimum[], ix: ShowedUpIx): ShowedUpStats {
  const out: ShowedUpStats = { run: 0, metToday: false, longest: 0, minimumDays30: 0, capped: false };
  if (!showedUpAny(mins, ix)) return out;
  out.metToday = showedUpOn(mins, ix[today]);
  let d = out.metToday ? today : addDays(today, -1), n = 0;
  while (n < SHOWED_UP_LOOKBACK && showedUpOn(mins, ix[d])) { n++; d = addDays(d, -1); }
  out.run = n; out.capped = n >= SHOWED_UP_LOOKBACK;
  let cur = 0, best = 0;
  d = today;
  for (let i = 0; i < SHOWED_UP_LOOKBACK; i++) {
    if (showedUpOn(mins, ix[d])) { cur++; if (cur > best) best = cur; } else if (i > 0) cur = 0;
    if (i < 30 && ix[d] && ix[d].minimumDay) out.minimumDays30++;
    d = addDays(d, -1);
  }
  out.longest = Math.max(best, n);
  return out;
}
// never "missed", "broke" or "lost": what's true, and what keeps it going (shown once showedUpAny)
export function showedUpLine(st: ShowedUpStats): string {
  const n = st.capped ? SHOWED_UP_LOOKBACK + '+' : String(st.run);
  if (st.metToday) return st.run >= 2 ? '✓ Showed up today · ' + n + ' days running' : '✓ Showed up today';
  if (st.run >= 1) return 'Showed up ' + n + ' day' + (st.run === 1 ? '' : 's') + ' running — one minimum keeps it going';
  return 'One minimum starts a run';
}
export const SHOWED_UP_NOTE = 'Counted from what you logged and ticked.';

// ---- Morning Prime and Wind-down on a minimum day ----
// Prime keeps only the intention; the rest folds under "The rest, if you feel like it", still there
export const minimumRoutineKeep = (section: string, item: RoutineItem | null | undefined): boolean =>
  section === 'plan' && !!item && item.key === 'intention';
// native: Prime's count on a minimum day — only the intention (the minimums are Actions)
export function primeMinimumProgress(planItems: { item: RoutineItem; resolved: boolean }[], intention: string): { resolved: number; total: number; complete: boolean } {
  const keep = planItems.filter((x) => minimumRoutineKeep('plan', x.item));
  const resolved = keep.length ? keep.filter((x) => x.resolved).length : (intention.trim() ? 1 : 0);
  const total = Math.max(1, keep.length);
  return { resolved, total, complete: resolved === total };
}
// Wind-down keeps only "Review today"
export const WIND_DOWN_MINIMUM_CHECK = 'wd-check-review';
export const windDownMinimumKeeps = (checkId: string): boolean => checkId === WIND_DOWN_MINIMUM_CHECK;

// Catch-up's overall day: offered every day; a minimum day starts on it (still changeable)
export const DAY_STATUS_MINIMUM = 'minimum';
export const DAY_STATUS_MINIMUM_LABEL = 'Minimum day';
export function minimumPreselect(status: string | null | undefined, plan: Plan | null | undefined): string | null {
  return status || (minimumDayOn(plan) ? DAY_STATUS_MINIMUM : null);
}
// Today on a minimum day: the minimum Actions in the areas' order, and the rest
export function minimumSplit(actions: Action[]): { minimum: Action[]; rest: Action[] } {
  const order = minimumStepAreas().map((a) => a.key as string);
  const minimum = actions.filter(isMinimumAction).sort((a, b) => order.indexOf(String(a.minimumArea)) - order.indexOf(String(b.minimumArea)));
  return { minimum, rest: actions.filter((c) => !isMinimumAction(c)) };
}
