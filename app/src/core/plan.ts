// The Plan tab (index.html renderPlan, planDaySummary, the week switcher, renderPlanOutcomes,
// saveOutcome/removeOutcome). Pure, so the screen and the tests share them.
import type { Action, Plan } from './types';
import { addDays, fmtDate } from './dates';
import { CATEGORIES, categoryOf } from './actions';
import { plannedTrainingTypes, TYPE_LABEL } from './flow';
import { planMeals } from './meals';
import { nutritionPlanValue } from './training';
import { Goal, Outcome, weekOf } from './sheet';

export type StartsOn = 'monday' | 'sunday';
export const startsOnOf = (presets: { weekStartsOn?: unknown } | null): StartsOn => (presets && presets.weekStartsOn === 'sunday' ? 'sunday' : 'monday');
export function weekDays(ws: string): string[] { return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(ws, i)); }

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const d0 = (s: string) => new Date(s + 'T00:00:00');
export function dowLabel(dateStr: string): string { return DOW[d0(dateStr).getDay()]; }
export function dayNumLabel(dateStr: string): string { const d = d0(dateStr); return d.getDate() + ' ' + MON[d.getMonth()]; }

// "This week", "Next week", "Last week", "In 3 weeks", "2 weeks ago"
export function relativeWeekLabel(ws: string, today: string, startsOn: StartsOn): string {
  const diff = Math.round((d0(ws).getTime() - d0(weekOf(today, startsOn)).getTime()) / (7 * 86400000));
  if (diff === 0) return 'This week';
  if (diff === 1) return 'Next week';
  if (diff === -1) return 'Last week';
  return diff > 0 ? 'In ' + diff + ' weeks' : -diff + ' weeks ago';
}
// "4 – 10 Oct", "28 Sep – 4 Oct"
export function weekRangeLabel(ws: string): string {
  const a = d0(ws), b = d0(addDays(ws, 6));
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return a.getDate() + ' – ' + b.getDate() + ' ' + MON[b.getMonth()];
  return a.getDate() + ' ' + MON[a.getMonth()] + ' – ' + b.getDate() + ' ' + MON[b.getMonth()];
}

// categoryOrder: Quick capture's order
const catRank = (k: string | null | undefined) => { const i = CATEGORIES.findIndex((c) => c.key === k); return i === -1 ? CATEGORIES.length : i; };

export interface DaySummary { title: string; sub: string; cats: string; constraint: boolean; empty: boolean }
// a day's row (planDaySummary): its actions or what else is planned, then the detail
export function daySummary(plan: Plan | null, dayActions: Action[], dateStr: string): DaySummary {
  const acts = dayActions.filter((c) => c.category !== 'roadblock');
  const key = acts.filter((c) => c.isKeyTask).length;
  const types = plannedTrainingTypes(plan);
  const meals = planMeals(plan, dateStr).filter((m) => (m.text || '').trim());
  const det = ((plan && plan.trainingDetails) || {}) as Record<string, { durationMin?: number | null }>;
  let title = 'Nothing planned';
  if (acts.length) title = acts.length + (acts.length === 1 ? ' action' : ' actions') + (key ? ' · ' + key + ' key' : '');
  else if (plan && plan.restDay) title = 'Rest day';
  else if (types.length) title = types.map((t) => TYPE_LABEL[t]).join(' · ');
  else if (meals.length) title = 'Meals planned';

  const bits: string[] = [];
  let cats = '';
  if (acts.length) {
    const labels: string[] = [];
    acts.slice().sort((a, b) => catRank(a.category) - catRank(b.category)).forEach((c) => {
      const l = categoryOf(c.category)?.label || 'Other';
      if (labels.indexOf(l) === -1) labels.push(l);
    });
    cats = labels.slice(0, 3).join(' · ');
    bits.push(cats);
    if (plan && plan.restDay) bits.push('Rest day');
    types.forEach((t) => bits.push(TYPE_LABEL[t] + (det[t] && det[t].durationMin ? ' ' + det[t].durationMin + ' min' : '')));
  } else types.forEach((t) => { if (det[t] && det[t].durationMin) bits.push(det[t].durationMin + ' min'); });
  if (meals.length) bits.push(meals.length + (meals.length === 1 ? ' meal' : ' meals'));
  const np = nutritionPlanValue(plan as never);
  if (np === 'fasting' || (np && !acts.length)) bits.push(np === 'fasting' ? 'Fasting' : np === 'normal' ? 'Normal nutrition' : np === 'low' ? 'No / Low Carb' : 'High Carb');
  if (!bits.length && plan && plan.restDay) bits.push('Recovery');
  return {
    title, sub: bits.join(' · '), cats, empty: title === 'Nothing planned',
    constraint: !!(plan && String(plan.roadblocks || '').trim()) || dayActions.some((c) => c.category === 'roadblock'),
  };
}

// the calendar's day on a row: the first timed event (else the first), and how many more
export function calLine(events: { title?: string; start?: string | null; allDay?: boolean }[]): string {
  const evs = events.filter((e) => e && typeof e.title === 'string');
  if (!evs.length) return '';
  const first = evs.filter((e) => !e.allDay && e.start).sort((a, b) => String(a.start).localeCompare(String(b.start)))[0] || evs[0];
  return (first.allDay || !first.start ? 'All day' : first.start) + ' ' + first.title + (evs.length > 1 ? ' · +' + (evs.length - 1) + ' more' : '');
}

// ---- the week's outcomes (ledger_weeks/<week start>.outcomes) ----
export const OUTCOME_RESULTS = [
  { value: '', label: 'Open' }, { value: 'done', label: 'Done' }, { value: 'partly', label: 'Partly' }, { value: 'not', label: 'Not this week' },
];
export const GOAL_AREAS = [{ key: 'business', label: 'Business' }, { key: 'personal', label: 'Personal' }];
export interface WeekOutcome extends Outcome { goalId?: string | null; area?: string | null; note?: string | null }
export interface AreaGoal extends Goal { area?: string; parentId?: string }

export function weekOutcomes(week: { outcomes?: WeekOutcome[] } | null | undefined): WeekOutcome[] {
  return ((week && Array.isArray(week.outcomes) ? week.outcomes : []) as WeekOutcome[]).filter((o) => o && o.id && o.text)
    .slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
}
export function goalArea(g: AreaGoal | null | undefined, goals: AreaGoal[]): string | null {
  if (!g) return null;
  if (g.area === 'business' || g.area === 'personal') return g.area;
  const parent = g.horizon === 'quarter' && g.parentId ? goals.find((x) => x.id === g.parentId) : null;
  return parent && (parent.area === 'business' || parent.area === 'personal') ? parent.area : null;
}
export function outcomeArea(o: WeekOutcome, goals: AreaGoal[]): string | null {
  const a = goalArea(goals.find((g) => g.id === o.goalId) || null, goals);
  return a || (o.area === 'personal' || o.area === 'business' ? o.area : null);
}
export function outcomeMeta(o: WeekOutcome, goals: AreaGoal[], actions: Action[]): string {
  const bits: string[] = [];
  const g = goals.find((x) => x.id === o.goalId);
  if (g && g.title) bits.push(g.title);
  const acts = actions.filter((c) => c.outcomeId === o.id && c.category !== 'roadblock');
  if (acts.length) {
    const done = acts.filter((c) => c.status === 'completed').length;
    bits.push(acts.length + (acts.length === 1 ? ' action' : ' actions') + (done ? ', ' + done + ' done' : ''));
  }
  return bits.join(' · ');
}
// grouped by area as Plan shows them; a heading only when there's more than one group, or Other
export function outcomeGroups(outs: WeekOutcome[], goals: AreaGoal[]): { label: string | null; items: WeekOutcome[] }[] {
  const groups = [...GOAL_AREAS.map((a) => ({ key: a.key, label: a.label, items: [] as WeekOutcome[] })), { key: '', label: 'Other', items: [] as WeekOutcome[] }];
  outs.forEach((o) => { const a = outcomeArea(o, goals) || ''; groups.find((g) => g.key === a)!.items.push(o); });
  const shown = groups.filter((g) => g.items.length);
  return shown.map((g) => ({ label: shown.length > 1 || g.key === '' ? g.label : null, items: g.items }));
}
// saveOutcome: build on the stored one; a new one goes last, open
export function outcomesWith(list: WeekOutcome[], o: WeekOutcome): WeekOutcome[] {
  const out = list.map((x) => { const c = { ...x }; delete c.week; return c; });
  const i = out.findIndex((x) => x.id === o.id);
  if (i > -1) out[i] = { ...out[i], ...o };
  else out.push({ result: null, note: null, order: out.reduce((m, x) => Math.max(m, Number(x.order) || 0), 0) + 1, ...o });
  return out;
}
export function outcomesWithout(list: WeekOutcome[], id: string): WeekOutcome[] {
  return list.filter((x) => x.id !== id).map((x) => { const c = { ...x }; delete c.week; return c; });
}
export const newOutcomeId = () => 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const weekStartOf = (d: Date, startsOn: StartsOn) => weekOf(fmtDate(d), startsOn);
