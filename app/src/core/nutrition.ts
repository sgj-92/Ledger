// The day's Nutrition record and a symptom episode (index.html openSheet('nutrition'),
// renderNutritionReadOnly, openSymptomSheet). Both are ledger_sessions records; saving builds on
// the stored record, so whatever this form doesn't show (aCcountable's food, a ticked meal's
// diary line, notes from elsewhere) stays as it was.
import type { Sess } from './me';

export const EXPOSURE_CONFIDENCE_LABEL: Record<string, string> = { suspected: 'Suspected', likely: 'Likely', confirmed: 'Confirmed' };
export const GLUTEN_SYMPTOMS = ['Brain fog', 'Headache', 'Itching', 'Low mood', 'Depressive symptoms'];
export const SEVERITY_LABEL: Record<string, string> = { mild: 'Mild', moderate: 'Moderate', severe: 'Severe' };
export const DAY_RATINGS = [{ value: 'good', label: 'On-track' }, { value: 'neutral', label: 'Neutral' }, { value: 'off-track', label: 'Off-track' }];
export const DIARY_MAX = 1000;

const str = (v: unknown) => (v == null ? '' : String(v));

export interface NutritionForm {
  date: string; activityTime: string; dayRating: string | null; foodDiary: string;
  glutenFree: boolean; minimalProcessed: boolean; sufficientWater: boolean; waterAmount: string;
  glutenExposure: boolean; glutenSource: string; glutenTime: string; glutenConfidence: string; glutenNote: string; calories: string;
}
export function nutritionFormOf(rec: Sess | null, date: string): NutritionForm {
  const d = (rec || {}) as Record<string, unknown>;
  return {
    date: str(d.date) || date, activityTime: str(d.activityTime), dayRating: d.dayRating ? String(d.dayRating) : null,
    foodDiary: str(d.foodDiary), glutenFree: !!d.glutenFree, minimalProcessed: !!d.minimalProcessed, sufficientWater: !!d.sufficientWater,
    waterAmount: str(d.waterAmount), glutenExposure: !!d.glutenExposure, glutenSource: str(d.glutenSource), glutenTime: str(d.glutenTime),
    glutenConfidence: str(d.glutenConfidence) || 'suspected', glutenNote: str(d.glutenNote), calories: d.calories != null ? str(d.calories) : '',
  };
}
const numOrNull = (v: string): number | null => { const t = v.trim(); if (!t) return null; const n = Number(t); return isFinite(n) ? n : null; };

// collectFormData, built on the stored record. Exposure is what was consumed and when; how it
// felt is a symptom episode with its own date.
export function nutritionRecord(existing: Sess | null, f: NutritionForm, nowIso: string): Record<string, unknown> {
  const { id: _id, ...base } = (existing || {}) as Record<string, unknown>;
  const ex = f.glutenExposure;
  return {
    ...base,
    type: 'nutrition', date: f.date, activityTime: f.activityTime,
    createdAt: base.createdAt || nowIso,
    dayRating: f.dayRating, glutenFree: f.glutenFree, minimalProcessed: f.minimalProcessed, sufficientWater: f.sufficientWater,
    waterAmount: f.waterAmount, foodDiary: f.foodDiary.slice(0, DIARY_MAX), calories: numOrNull(f.calories),
    glutenExposure: ex,
    glutenSource: ex ? f.glutenSource : '', glutenTime: ex ? f.glutenTime : '',
    glutenConfidence: ex ? f.glutenConfidence : null, glutenNote: ex ? f.glutenNote : '',
    // plan-linked diary lines and closed state travel with the entry, not through the form
    planMealLines: Array.isArray(base.planMealLines) ? base.planMealLines : [],
    closed: !!base.closed, closedAt: base.closedAt || null,
  };
}
export const closedRecord = (rec: Record<string, unknown>, nowIso: string) => ({ ...rec, closed: true, closedAt: nowIso });
export const reopenedRecord = (rec: Record<string, unknown>) => ({ ...rec, closed: false, closedAt: null });

// the folded Daily checks line: "Gluten-free ✓ · Processed ✕ · Water ✓ · Gluten flagged"
export function dailyChecksSummary(f: Pick<NutritionForm, 'glutenFree' | 'minimalProcessed' | 'sufficientWater' | 'glutenExposure'>): string {
  const part = (label: string, v: boolean) => label + (v ? ' ✓' : ' ✕');
  const parts = [part('Gluten-free', f.glutenFree), part('Processed', f.minimalProcessed), part('Water', f.sufficientWater)];
  if (f.glutenExposure) parts.push('Gluten flagged');
  return parts.join(' · ');
}
export const diaryLinesOf = (rec: Sess | null) => str(rec && rec.foodDiary).split('\n').map((l) => l.trim()).filter(Boolean);

// ---- the day's food from aCcountable: read-only here; food added goes to it as an entry ----
export interface AccFood { eatenKcal?: number | null; targetKcal?: number | null; proteinG?: number | null; targetProteinG?: number | null;
  carbsG?: number | null; targetCarbsG?: number | null; fatG?: number | null; targetFatG?: number | null; dayType?: string; diary?: string[]; syncedAt?: string }
export const accFoodOf = (rec: Sess | null): AccFood | null =>
  rec && rec.foodDiarySource === 'accountable' && rec.accountable && typeof rec.accountable === 'object' ? (rec.accountable as AccFood) : null;
export interface AccAdd { id: string; text: string; at: string }
export function accAddList(rec: Sess | null): AccAdd[] { return Array.isArray(rec && rec.accAdd) ? (rec!.accAdd as AccAdd[]).filter((x) => x && typeof x.text === 'string') : []; }
// still on its way: added after aCcountable last sent the day
export function accPending(rec: Sess | null): AccAdd[] {
  const since = str(accFoodOf(rec) && accFoodOf(rec)!.syncedAt);
  return accAddList(rec).filter((x) => x.at > since);
}
export function withAccAdd(rec: Sess, text: string, id: string, nowIso: string): Record<string, unknown> | null {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!t) return null;
  const { id: _id, ...base } = rec as Record<string, unknown>;
  return { ...base, accAdd: [...accAddList(rec), { id, text: t, at: nowIso }].slice(-50) };
}
// "1,840 / 2,200", "120 / 160 g"
export function accPair(v: number | null | undefined, t: number | null | undefined, unit: string): string | null {
  if (v == null && t == null) return null;
  const f = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (v == null ? '–' : f(v)) + (t != null ? ' / ' + f(t) + unit : unit);
}

// ---- a symptom episode: dated by when symptoms were noticed, never by when the food was eaten ----
export interface SymptomForm { date: string; onsetTime: string; symptoms: string[]; severity: string | null; recoveryTime: string; possibleExposureId: string; notes: string }
export function symptomFormOf(rec: Sess | null, date: string, exposureId: string, nowHm: string): SymptomForm {
  const d = (rec || {}) as Record<string, unknown>;
  return {
    date: rec ? str(d.date) : date, onsetTime: rec ? str(d.onsetTime) : nowHm,
    symptoms: Array.isArray(d.symptoms) ? (d.symptoms as unknown[]).map(str) : [], severity: d.severity ? String(d.severity) : null,
    recoveryTime: str(d.recoveryTime), possibleExposureId: rec ? str(d.possibleExposureId) : exposureId, notes: str(d.notes),
  };
}
export function symptomRecord(existing: Sess | null, f: SymptomForm, nowIso: string): Record<string, unknown> {
  const { id: _id, ...base } = (existing || {}) as Record<string, unknown>;
  return {
    ...base, type: 'symptom', date: f.date, onsetTime: f.onsetTime || null, symptoms: f.symptoms.slice(), severity: f.severity,
    recoveryTime: f.recoveryTime, notes: f.notes, possibleExposureId: f.possibleExposureId || null, createdAt: base.createdAt || nowIso,
  };
}
export function toggleSymptom(list: string[], s: string): string[] { return list.includes(s) ? list.filter((x) => x !== s) : [...list, s]; }

// a legacy exposure (type 'gluten', from before gluten tracking moved into Nutrition): the web
// opens it in the plain form, date, time and notes; the rest is read as it was
export function legacyGlutenRecord(existing: Sess, f: { date: string; activityTime: string; notes: string }): Record<string, unknown> {
  const { id: _id, ...base } = existing as Record<string, unknown>;
  return { ...base, date: f.date, activityTime: f.activityTime, notes: f.notes };
}
