// Me (Calendar, Progress, Goals): the evidence helpers they share. A port of index.html's
// "Weeks and rolling periods", "Weight, Steps and Challenges: evidence helpers", the training
// target helpers and life context (lifeContextFor …): a change to those rules in index.html
// should be made here too. Counts and gaps, never a score (decided 2026-09-29).
import { addDays, fmtDate } from './dates';

export interface Sess { id: string; type: string; date: string; [k: string]: unknown }
export type StartsOn = 'monday' | 'sunday';

export const TRAINING_TYPES = ['padel', 'cardio', 'hiit', 'resistance', 'yoga'];
export const TYPE_LABEL: Record<string, string> = {
  padel: 'Padel', resistance: 'Strength', cardio: 'Cardio', hiit: 'HIIT', yoga: 'Mobility', weight: 'Weight', steps: 'Steps',
  photo: 'Daily photo', nutrition: 'Nutrition', gluten: 'Gluten exposure', symptom: 'Symptoms', training: 'Training',
};
export const TYPE_COLOR: Record<string, string> = {
  padel: '#c07a4e', resistance: '#bf9a6a', cardio: '#5b978f', yoga: '#96849a', weight: '#7d93a6', steps: '#5ea3cf',
  photo: '#bb7b83', nutrition: '#8da668', gluten: '#ab5a46', symptom: '#ab5a46', hiit: '#8f7ab8',
};
export const DAY_COLOR = { good: '#7aa561', neutral: '#c3a355', bad: '#8c8171' };

// legacy types read as today's (running is Cardio, gym is Strength)
export function normalizeSession<T extends { type?: unknown; cardioType?: unknown }>(s: T): T {
  if (s.type === 'running') return { ...s, type: 'cardio', cardioType: s.cardioType || 'Running' };
  if (s.type === 'gym') return { ...s, type: 'resistance' };
  return s;
}

// ---- dates ----
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const d0 = (s: string) => new Date(s + 'T00:00:00');
export function daysBetween(a: string, b: string): number {
  const x = d0(a), y = d0(b);
  return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
}
export const startsOnOf = (presets: { weekStartsOn?: unknown } | null): StartsOn => (presets && presets.weekStartsOn === 'sunday' ? 'sunday' : 'monday');
export function weekStart(ds: string, so: StartsOn): string { const dow = so === 'sunday' ? 0 : 1; return addDays(ds, -((d0(ds).getDay() - dow + 7) % 7)); }
export const weekEnd = (ds: string, so: StartsOn) => addDays(weekStart(ds, so), 6);
export const weekIndexOf = (ds: string, so: StartsOn) => (d0(ds).getDay() - (so === 'sunday' ? 0 : 1) + 7) % 7;
export function weekdayLetters(so: StartsOn): string[] { const b = ['S', 'M', 'T', 'W', 'T', 'F', 'S']; const k = so === 'sunday' ? 0 : 1; return [...b.slice(k), ...b.slice(0, k)]; }
// today and the n-1 days before it, oldest first
export function rollingDays(n: number, end: string): string[] { const out: string[] = []; for (let i = n - 1; i >= 0; i--) out.push(addDays(end, -i)); return out; }
export const shortDate = (ds: string) => { const d = d0(ds); return d.getDate() + ' ' + MON[d.getMonth()]; };
export const longDate = (ds: string) => { const d = d0(ds); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
export const niceDate = (ds: string) => { const d = d0(ds); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; };
export const weekdayName = (ds: string) => DAYS[d0(ds).getDay()];
// "4 – 10 Oct", "28 Sep – 4 Oct"
export function dateRangeLabel(a: string, b: string): string {
  const x = d0(a), y = d0(b);
  if (x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth()) return x.getDate() + ' – ' + y.getDate() + ' ' + MON[y.getMonth()];
  return x.getDate() + ' ' + MON[x.getMonth()] + ' – ' + y.getDate() + ' ' + MON[y.getMonth()];
}
export const monthStart = (y: number, m: number) => fmtDate(new Date(y, m, 1));
export const monthEnd = (y: number, m: number) => fmtDate(new Date(y, m + 1, 0));
export const sameMonth = (ds: string, today: string) => ds.slice(0, 7) === today.slice(0, 7);
export const inRolling = (ds: string, n: number, today: string) => ds >= addDays(today, -(n - 1)) && ds <= today;
export function plural(n: number, one: string, many?: string): string { return n + ' ' + (n === 1 ? one : many || one + 's'); }

// ---- quarters ----
export const quarterOf = (ds: string) => ds.slice(0, 4) + '-Q' + Math.ceil(Number(ds.slice(5, 7)) / 3);
export const quarterStart = (q: string) => q.slice(0, 4) + '-' + ('0' + ((Number(q.slice(6)) - 1) * 3 + 1)).slice(-2) + '-01';
export const quarterEnd = (q: string) => fmtDate(new Date(Number(q.slice(0, 4)), Number(q.slice(6)) * 3, 0));
export function nextQuarterOf(q: string): string { const y = Number(q.slice(0, 4)), n = Number(q.slice(6)); return n === 4 ? (y + 1) + '-Q1' : y + '-Q' + (n + 1); }
export function prevQuarterOf(q: string): string { const y = Number(q.slice(0, 4)), n = Number(q.slice(6)); return n === 1 ? (y - 1) + '-Q4' : y + '-Q' + (n - 1); }
export function quarterLabel(q: string, today: string): string {
  const n = Number(q.slice(6));
  return 'Q' + n + ' · ' + ['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'][n - 1] + (q.slice(0, 4) === today.slice(0, 4) ? '' : ' ' + q.slice(0, 4));
}

// ---- weight: one value per date; a weigh-in beats a Strength session's bodyweight ----
export interface DailyWeight { date: string; kg: number; rank: number; session: Sess }
const stamp = (x: Sess) => String(x.updatedAt || x.loggedAt || x.createdAt || '');
export function dailyWeights(sessions: Sess[]): DailyWeight[] {
  const by: Record<string, DailyWeight> = {};
  sessions.forEach((x) => {
    const kg = x.type === 'weight' ? parseFloat(String(x.weightKg)) : x.type === 'resistance' ? parseFloat(String(x.bodyweight)) : NaN;
    if (!(kg > 0) || !x.date) return;
    const rank = x.type === 'weight' ? 2 : 1, cur = by[x.date];
    if (!cur || rank > cur.rank || (rank === cur.rank && stamp(x) > stamp(cur.session))) by[x.date] = { date: x.date, kg, rank, session: x };
  });
  return Object.keys(by).sort().map((k) => by[k]);
}
// the mean of the weigh-ins in the date and the six before it; nothing interpolated
export function weightAvgOn(ds: string, daily: DailyWeight[]): number | null {
  const from = addDays(ds, -6);
  const w = daily.filter((x) => x.date >= from && x.date <= ds);
  return w.length ? w.reduce((a, x) => a + x.kg, 0) / w.length : null;
}
export function weightCheckIn(daily: DailyWeight[], today: string): number | null {
  const now = weightAvgOn(today, daily), before = weightAvgOn(addDays(today, -7), daily);
  return now == null || before == null ? null : now - before;
}
export const latestWeight = (daily: DailyWeight[]) => (daily.length ? daily[daily.length - 1].kg : null);
export function signedKg(n: number): string { const r = Math.round(n * 10) / 10; return (r > 0 ? '+' : r < 0 ? '−' : '±') + Math.abs(r).toFixed(1) + ' kg'; }
// "x.xkg to go", "x.xkg under", "at target"
export function weightGap(latest: number, target: number): string {
  const diff = latest - target;
  return Math.abs(diff) < 0.05 ? 'at target' : diff > 0 ? diff.toFixed(1) + 'kg to go' : Math.abs(diff).toFixed(1) + 'kg under';
}

// ---- steps: one total per date, the latest logged; an unlogged day is unknown, not zero ----
export function dailySteps(sessions: Sess[]): Record<string, Sess> {
  const by: Record<string, Sess> = {};
  sessions.forEach((x) => {
    if (x.type !== 'steps' || !x.date || !(parseInt(String(x.steps), 10) >= 0)) return;
    if (!by[x.date] || stamp(x) > stamp(by[x.date])) by[x.date] = x;
  });
  return by;
}
export function stepsAverage(map: Record<string, Sess>, end: string, n = 7): number | null {
  const vals = rollingDays(n, end).map((d) => (map[d] ? parseInt(String(map[d].steps), 10) : null)).filter((v): v is number => v != null);
  return vals.length ? Math.round(vals.reduce((a, v) => a + v, 0) / vals.length) : null;
}
export const fmtSteps = (n: number | null | undefined) => (n == null ? '—' : String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ','));

// ---- evidence ----
export const EVIDENCE_TYPES = [
  { key: 'weight', label: 'Weight' }, { key: 'training', label: 'All training' }, { key: 'padel', label: 'Padel' }, { key: 'resistance', label: 'Strength' },
  { key: 'hiit', label: 'HIIT' }, { key: 'cardio', label: 'Cardio' }, { key: 'yoga', label: 'Mobility' }, { key: 'nutrition', label: 'Nutrition' },
  { key: 'steps', label: 'Steps' }, { key: 'actions', label: 'Linked actions' },
];
export const EVIDENCE_WITH_DETAIL = ['weight', 'training', 'padel', 'resistance', 'hiit', 'cardio', 'yoga', 'nutrition', 'steps'];
export function evidenceMatches(key: string, s: Sess): boolean {
  if (key === 'weight') return (s.type === 'weight' && !!s.weightKg) || (s.type === 'resistance' && !!s.bodyweight);
  if (key === 'training') return TRAINING_TYPES.includes(s.type);
  return s.type === key;
}
export function evidenceSupports(key: string | null | undefined, detail: string): boolean {
  if (!key) return false;
  return key === detail || (key === 'training' && TRAINING_TYPES.includes(detail));
}
export function hasNutritionEvidence(s: Sess | null | undefined): boolean {
  if (!s) return false;
  return !!(s.closed || String(s.foodDiary || '').trim() || s.dayRating || s.calories || s.glutenFree || s.minimalProcessed || s.sufficientWater
    || s.waterAmount || s.glutenExposure || (Array.isArray(s.planMealLines) && s.planMealLines.length));
}
export const nutritionFor = (sessions: Sess[], ds: string) => sessions.find((s) => s.type === 'nutrition' && s.date === ds) || null;

// ---- training targets (presets.trainingTarget) ----
export interface TrainingTarget { types: string[]; daysPerWeek: number | null; modalities: Record<string, { weeklyTarget: number | null; monthlyTarget: number | null }> }
const targetNum = (v: unknown, max: number) => { const n = parseInt(String(v), 10); return n >= 1 && n <= max ? n : null; };
export function trainingTarget(presets: Record<string, unknown> | null): TrainingTarget {
  const t = ((presets && presets.trainingTarget) || {}) as { types?: string[]; daysPerWeek?: unknown; modalities?: Record<string, Record<string, unknown>> };
  const types = (t.types || []).filter((x) => TRAINING_TYPES.includes(x));
  const modalities: TrainingTarget['modalities'] = {};
  TRAINING_TYPES.forEach((type) => {
    const m = (t.modalities && t.modalities[type]) || {};
    modalities[type] = { weeklyTarget: targetNum(m.weeklyTarget, 14), monthlyTarget: targetNum(m.monthlyTarget, 60) };
  });
  return { types: types.length ? types : TRAINING_TYPES.slice(), daysPerWeek: targetNum(t.daysPerWeek, 7), modalities };
}
export function targetStatus(count: number, target: number | null, ended: boolean): string {
  if (target == null) return '';
  if (count > target) return 'Target exceeded';
  if (count === target) return 'Target met';
  return (target - count) + (ended ? ' short' : ' to go');
}
export function trainingDaysBetween(sessions: Sess[], from: string, to: string, types: string[]): number {
  const seen: Record<string, true> = {};
  sessions.forEach((x) => { if (x.date >= from && x.date <= to && types.includes(x.type)) seen[x.date] = true; });
  return Object.keys(seen).length;
}
export const sessionsOfTypeBetween = (sessions: Sess[], type: string, from: string, to: string) => sessions.filter((x) => x.type === type && x.date >= from && x.date <= to).length;
export type Period = 'week' | 'month' | 'quarter' | 'year';
export function periodRange(period: Period, ref: string, so: StartsOn): { start: string; end: string; label: string } {
  const d = d0(ref), y = d.getFullYear(), m = d.getMonth();
  if (period === 'week') { const a = weekStart(ref, so), b = addDays(a, 6); return { start: a, end: b, label: dateRangeLabel(a, b) }; }
  if (period === 'month') return { start: monthStart(y, m), end: monthEnd(y, m), label: MONTHS[m] + ' ' + y };
  if (period === 'quarter') {
    const q = Math.floor(m / 3);
    return { start: monthStart(y, q * 3), end: monthEnd(y, q * 3 + 2), label: 'Q' + (q + 1) + ' ' + y + ' · ' + MON[q * 3] + ' – ' + MON[q * 3 + 2] };
  }
  return { start: y + '-01-01', end: y + '-12-31', label: String(y) };
}

// ---- life context (ledger_life_context) ----
export interface LifeContext { id: string; category?: string; label?: string; startDate?: string; endDate?: string | null; status?: string; areas?: string[]; note?: string; createdAt?: string; updatedAt?: string }
export const LC_CATEGORIES = [
  { key: 'illness', label: 'Illness / unwell' }, { key: 'injury', label: 'Injury / recovery' }, { key: 'sleep', label: 'Poor sleep / fatigue' },
  { key: 'family', label: 'Family' }, { key: 'work', label: 'Unexpected work' }, { key: 'travel', label: 'Travel / disruption' }, { key: 'other', label: 'Other' },
];
export const LC_AREAS = [
  { key: 'day', label: 'General day' }, { key: 'training', label: 'Training' }, { key: 'steps', label: 'Steps' }, { key: 'challenges', label: 'Challenges' },
  { key: 'actions', label: 'Actions' }, { key: 'nutrition', label: 'Nutrition' }, { key: 'routines', label: 'Routines' },
];
export const lcEnd = (r: LifeContext, today: string) => r.endDate || (r.status === 'resolved' ? String(r.startDate) : today);
export const lcCovers = (r: LifeContext, ds: string, today: string) => !!r.startDate && ds >= r.startDate && ds <= lcEnd(r, today) && ds <= today;
export function lifeContextFor(all: LifeContext[], ds: string, today: string, area?: string): LifeContext[] {
  return all.filter((r) => lcCovers(r, ds, today) && (!area || !(r.areas || []).length || (r.areas || []).includes(area) || (r.areas || []).includes('day')))
    .sort((a, b) => (String(a.startDate || '') < String(b.startDate || '') ? -1 : 1));
}
export function lcCategoryLabel(r: LifeContext): string {
  if (r.category === 'other') return String(r.label || '').trim() || 'Other';
  const c = LC_CATEGORIES.find((x) => x.key === r.category);
  return c ? c.label : 'Life context';
}
export function lcSpanLabel(r: LifeContext, today: string): string {
  const start = String(r.startDate || '');
  if (!r.endDate && r.status !== 'resolved') return 'since ' + shortDate(start);
  const e = lcEnd(r, today);
  if (e === start) return shortDate(start);
  return (d0(start).getMonth() === d0(e).getMonth() ? String(d0(start).getDate()) : shortDate(start)) + '–' + shortDate(e);
}
export function lcAreasLabel(r: LifeContext): string {
  const a = (r.areas || []).filter((k) => k !== 'day');
  if (!a.length) return 'General day';
  return a.map((k) => (LC_AREAS.find((y) => y.key === k) || { label: k }).label).join(', ');
}



// ---- a recorded session in one line (sessionDetailText) ----
export const DAY_RATING_LABEL: Record<string, string> = { good: 'On-track', neutral: 'Neutral', 'off-track': 'Off-track' };
const SEVERITY_LABEL: Record<string, string> = { mild: 'Mild', moderate: 'Moderate', severe: 'Severe' };
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export function sessionDetailText(s: Sess, all: Sess[] = []): string {
  const str = (v: unknown) => String(v == null ? '' : v);
  if (s.type === 'steps') return fmtSteps(Number(s.steps)) + ' steps';
  if (s.type === 'padel') {
    const parts: string[] = [], pt = str(s.padelType);
    if (pt && pt !== 'match') parts.push(pt.charAt(0).toUpperCase() + pt.slice(1));
    if (pt === 'match' || !pt) {
      if (s.result) parts.push(s.result === 'win' ? 'Won' : s.result === 'loss' ? 'Lost' : 'Played');
      const sets = arr(s.sets) as { yourGames?: unknown; oppGames?: unknown }[];
      if (sets.length) parts.push(sets.map((x) => str(x.yourGames) + '-' + str(x.oppGames)).join(', '));
      else if (s.gamesWon != null && s.gamesLost != null) parts.push(str(s.gamesWon) + '–' + str(s.gamesLost));
    }
    const players = arr(s.players).filter(Boolean).map(str);
    if (players.length) parts.push('w/ ' + players.join(', '));
    else if (s.opponent) parts.push('vs ' + str(s.opponent));
    if (s.venue) parts.push('@ ' + str(s.venue));
    return parts.join(' · ') || 'Session logged';
  }
  if (s.type === 'resistance') {
    const bw = s.bodyweight ? ' · ' + str(s.bodyweight) + 'kg' : '';
    if (s.className) return 'Class: ' + str(s.className) + bw;
    if (s.workoutType && str(s.workoutType).trim()) return str(s.workoutType).trim() + bw;
    const n = arr(s.exercises).length;
    return n ? n + ' exercise' + (n === 1 ? '' : 's') + bw : 'Session logged';
  }
  if (s.type === 'cardio') {
    const b = [s.cardioType ? str(s.cardioType) : '', s.distance ? str(s.distance) + ' ' + str(s.distanceUnit || 'km') : '', s.durationMin ? str(s.durationMin) + ' min' : ''];
    return b.filter(Boolean).join(' · ') || 'Session logged';
  }
  if (s.type === 'yoga') return [s.focus ? str(s.focus) : '', s.durationMin ? str(s.durationMin) + ' min' : ''].filter(Boolean).join(' · ') || 'Session logged';
  if (s.type === 'hiit') {
    const b: string[] = [];
    if (s.durationMin) b.push(str(s.durationMin) + ' min');
    else if (s.outline) { const first = str(s.outline).split('\n').map((x) => x.trim()).filter(Boolean)[0]; if (first) b.push(first); }
    if (s.venue) b.push('@ ' + str(s.venue));
    return b.join(' · ') || 'Session logged';
  }
  if (s.type === 'weight') return s.weightKg ? str(s.weightKg) + ' kg' : 'Weight logged';
  if (s.type === 'photo') return str(s.notes) || 'Photo added';
  if (s.type === 'nutrition') {
    const nb = [s.closed ? 'Day logged' : 'In progress'];
    if (s.dayRating) nb.push(DAY_RATING_LABEL[str(s.dayRating)] || str(s.dayRating));
    if (s.glutenFree) nb.push('GF');
    if (s.closed) { if (s.calories) nb.push(str(s.calories) + ' kcal'); if (s.glutenExposure) nb.push('Gluten exposure'); }
    return nb.join(' · ');
  }
  if (s.type === 'symptom') {
    const b: string[] = [];
    const sy = arr(s.symptoms).map(str);
    if (sy.length) b.push(sy.join(', '));
    if (s.severity) b.push(SEVERITY_LABEL[str(s.severity)] || str(s.severity));
    if (s.recoveryTime) b.push('recovery ' + str(s.recoveryTime));
    if (s.possibleExposureId) { const ex = all.find((x) => x.id === s.possibleExposureId); if (ex) b.push('possible link: ' + shortDate(ex.date)); }
    return b.join(' · ') || 'Symptoms noted';
  }
  if (s.type === 'gluten') {
    const sy = arr(s.symptoms).map(str);
    return [s.source ? str(s.source) : '', s.severity ? SEVERITY_LABEL[str(s.severity)] || '' : '', sy.length ? sy.join(', ') : ''].filter(Boolean).join(' · ') || 'Exposure logged';
  }
  return str(s.notes);
}
export const isRecordedSession = (s: Sess) => (s.type === 'nutrition' ? hasNutritionEvidence(s) : true);
