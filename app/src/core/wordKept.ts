// Word kept (Shaun, 2026-12-19: "a brutally honest assessment … on how many times I signed that
// I'll commit to my tasks vs what I actually ended up doing"). Morning Prime's signature keeps the
// list he signed for (primeSignature.commits: Actions as 'a:<id>', training as 't:<type>'); this
// sets each item against what happened, over the last 30 days:
//   kept     — done on the day he signed
//   late     — done the next day (a day's grace)
//   moved    — not done in grace, and its date is now after the day he signed
//   deleted  — the Action is gone
//   broken   — anything else not done in grace (moved and deleted count as broken in the rate)
//   pending  — still in grace: today's and yesterday's items not yet settled
// Signatures from before the list was kept have no commits: those days are counted as noList
// and left out of the tally. The rules and names are the same as index.html's wordKeptSummary.
import { addDays, fmtDate } from './dates';
import { primeSignatureOf } from './signature';
import type { Action, Plan } from './types';

export type WkOutcome = 'kept' | 'late' | 'broken' | 'moved' | 'deleted' | 'pending';
export interface WkItem { k: string; t: string; outcome: WkOutcome }
export interface WkDay { date: string; items: WkItem[] }
export interface WkRepeat { t: string; signed: number; broken: number }
export interface WkWeekday { d: string; items: number; kept: number }
export interface WordKeptSummary {
  v: 1;
  from: string;
  to: string;
  signedDays: number;
  noList: number;
  items: number;
  kept: number;
  late: number;
  broken: number;          // includes moved and deleted
  moved: number;
  deleted: number;
  pending: number;
  rate: number | null;     // (kept + late) of what's settled, %; null with nothing settled
  onTimeRate: number | null;   // kept of what's settled, %
  streak: number;
  bestStreak: number;
  repeat: WkRepeat[];
  byWeekday: WkWeekday[];
  days: WkDay[];           // newest first
}

export const WK_DAYS = 30;
export const WK_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// what was signed for: the list as it was when he signed (or an empty one for older signatures)
export function signedCommits(plan: Plan | null | undefined): { k: string; t: string }[] {
  const sig = primeSignatureOf(plan);
  return sig && sig.commits ? sig.commits : [];
}

const localDay = (iso: unknown): string | null => {
  if (typeof iso !== 'string' || !iso) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : fmtDate(d);
};
const trainingDone = (plan: Plan | null | undefined, type: string): boolean => {
  const d = plan && (plan.trainingDetails as Record<string, { completed?: boolean }> | undefined);
  return !!(d && d[type] && d[type].completed);
};

// one item's outcome (index.html's wkOutcome). In grace: signed today or yesterday, so an item
// not yet settled is pending. Actions don't keep a completion time yet, so (as Following through
// does) a done Action's date says when: still the signed day is kept, the next day late, later
// moved; a completedAt, when there is one, is used instead.
export function wkOutcome(
  k: string, date: string, today: string, actionsById: Record<string, Action>, plans: Record<string, Plan | null | undefined>,
): WkOutcome {
  const grace = addDays(date, 1);
  const inGrace = today <= grace;
  if (k.indexOf('t:') === 0) {
    const type = k.slice(2);
    if (trainingDone(plans[date], type)) return 'kept';
    if (trainingDone(plans[grace], type)) return 'late';
    return inGrace ? 'pending' : 'broken';
  }
  if (k.indexOf('a:') !== 0) return inGrace ? 'pending' : 'broken';
  const a = actionsById[k.slice(2)] as (Action & { deletedAt?: unknown }) | undefined;
  if (!a || a.deletedAt || (a.status as string) === 'deleted') return 'deleted';
  const on = localDay(a.date) || date;
  if (a.status === 'completed') {
    const when = localDay(a.completedAt) || (on < date ? date : on);
    if (when <= date) return 'kept';
    if (when === grace) return 'late';
    return 'moved';
  }
  // disrupted or not done: settled as broken, wherever it was put
  if (a.status === 'disrupted' || a.status === 'not_done') return 'broken';
  if (on > grace) return 'moved';
  return inGrace ? 'pending' : on > date ? 'moved' : 'broken';
}

const pct = (n: number, d: number): number | null => (d > 0 ? Math.round((100 * n) / d) : null);
const isBroken = (o: WkOutcome) => o === 'broken' || o === 'moved' || o === 'deleted';
// a day with something broken ends a streak; one with only pending items is skipped
const dayState = (d: WkDay): 'kept' | 'broken' | 'skip' => {
  if (d.items.some((x) => isBroken(x.outcome))) return 'broken';
  return d.items.some((x) => x.outcome === 'kept' || x.outcome === 'late') ? 'kept' : 'skip';
};

export function wordKeptSummary(
  plans: Record<string, Plan | null | undefined>, actions: Action[], today: string, days = WK_DAYS,
): WordKeptSummary {
  const from = addDays(today, -(days - 1));
  const byId: Record<string, Action> = {};
  actions.forEach((a) => { if (a && a.id) byId[a.id] = a; });
  const out: WkDay[] = [];
  let noList = 0;
  for (let i = 0; i < days; i++) {
    const date = addDays(today, -i);
    const p = plans[date];
    if (!primeSignatureOf(p)) continue;
    const commits = signedCommits(p);
    if (!commits.length) { noList++; continue; }
    out.push({ date, items: commits.map((c) => ({ k: c.k, t: c.t || 'Untitled', outcome: wkOutcome(c.k, date, today, byId, plans) })) });
  }
  const all = out.reduce<WkItem[]>((l, d) => l.concat(d.items), []);
  const n = (o: WkOutcome) => all.filter((x) => x.outcome === o).length;
  const kept = n('kept'), late = n('late'), moved = n('moved'), deleted = n('deleted'), pending = n('pending');
  const broken = n('broken') + moved + deleted;
  const settled = all.length - pending;

  // streaks run over the signed days (as index.html's): something broken ends one; a day with
  // only pending items neither ends nor adds to it
  let streak = 0;
  for (const d of out) {
    const st = dayState(d);
    if (st === 'broken') break;
    if (st === 'kept') streak++;
  }
  let bestStreak = 0, run = 0;
  for (let i = out.length - 1; i >= 0; i--) {
    const st = dayState(out[i]);
    if (st === 'broken') run = 0;
    else if (st === 'kept') run++;
    if (run > bestStreak) bestStreak = run;
  }

  // the things signed for again and again and not done
  const rep: Record<string, WkRepeat & { last: string }> = {};
  out.forEach((d) => {
    const seen: Record<string, boolean> = {};
    d.items.forEach((x) => {
      const key = x.t.trim().toLowerCase();
      if (!key || seen[key]) return;
      seen[key] = true;
      const r = rep[key] || (rep[key] = { t: x.t, signed: 0, broken: 0, last: d.date });
      r.signed++;
      if (isBroken(x.outcome)) r.broken++;
      if (d.date > r.last) { r.last = d.date; r.t = x.t; }
    });
  });
  const repeat = Object.keys(rep).map((k) => rep[k])
    .filter((r) => r.signed >= 2 && r.broken >= 2)
    .sort((a, b) => b.broken - a.broken || b.signed - a.signed || (a.t < b.t ? -1 : 1))
    .slice(0, 5)
    .map((r) => ({ t: r.t, signed: r.signed, broken: r.broken }));

  const byWeekday: WkWeekday[] = WK_WEEKDAYS.map((d) => ({ d, items: 0, kept: 0 }));
  out.forEach((d) => {
    const w = (new Date(d.date + 'T00:00:00').getDay() + 6) % 7;   // Monday first
    d.items.forEach((x) => {
      if (x.outcome === 'pending') return;
      byWeekday[w].items++;
      if (x.outcome === 'kept' || x.outcome === 'late') byWeekday[w].kept++;
    });
  });

  return {
    v: 1, from, to: today, signedDays: out.length, noList, items: all.length, kept, late, broken, moved, deleted, pending,
    rate: pct(kept + late, settled), onTimeRate: pct(kept, settled), streak, bestStreak, repeat, byWeekday, days: out,
  };
}

// a short, stable key for what Claude last saw: it asks again only when this changes
export function wordKeptBasis(s: WordKeptSummary): string {
  return [s.from, s.to, s.days.length ? s.days[0].date : '-', s.signedDays, s.items, s.kept, s.late, s.broken, s.moved, s.deleted, s.pending].join('|');
}

// how many items are settled (not in grace): Claude is asked only once there are 3 or more
export const wkSettled = (s: WordKeptSummary): number => s.items - s.pending;
export const WK_MIN_SETTLED = 3;

// the card's lines
export function wkLines(s: WordKeptSummary): { headline: string; split: string; streak: string } {
  const settled = wkSettled(s);
  const extra = [s.moved ? s.moved + ' moved' : '', s.deleted ? s.deleted + ' deleted' : ''].filter(Boolean).join(', ');
  return {
    headline: 'Kept ' + (s.kept + s.late) + ' of ' + settled + ' you signed for · ' + WK_DAYS + ' days',
    split: s.kept + ' on the day · ' + s.late + ' late · ' + s.broken + ' broken' + (extra ? ' (' + extra + ')' : ''),
    streak: s.streak + (s.streak === 1 ? ' day' : ' days') + ' in a row kept · best ' + s.bestStreak,
  };
}

export const WK_OUTCOME_LABEL: Record<WkOutcome, string> = {
  kept: 'Kept', late: 'Late', broken: 'Broken', moved: 'Moved', deleted: 'Deleted', pending: 'In grace',
};
