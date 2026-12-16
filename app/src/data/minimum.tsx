// Minimum day's live state (core/minimum.ts): the minimums set, today's choice, the run of days
// showed up. The past is read once per date (data/minimumReads.ts), behind the owner gate and only
// once a minimum is set; today comes live from the store. Turning a minimum day on makes the
// minimums' Actions (fixed ids) and writes the plan's minimumDay; off removes only the ones not done.
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useStore } from './store';
import * as fb from './firebase';
import { MinimumPast, readMinimumPast } from './minimumReads';
import { addDays } from '../core/dates';
import {
  isMinimumDay, Minimum, MinimumArea, minimumActionsToRemove, minimumChanges, minimumDayChoice, minimumDayCommit, minimumDayOf,
  minimumDayValue, minimumDraft, MinimumItems, minimumIndex, minimumsForDay, minimumsOf, minimumsOn, SHOWED_UP_LOOKBACK, ShowedUp,
  showedUpLine, showedUpRun,
} from '../core/minimum';

let cache: { key: string; p: Promise<MinimumPast> } | null = null;
function past(today: string): Promise<MinimumPast> {
  if (!cache || cache.key !== today) {
    const p = readMinimumPast(addDays(today, -SHOWED_UP_LOOKBACK), addDays(today, -1), addDays(today, -35));
    cache = { key: today, p };
    p.catch(() => { if (cache && cache.p === p) cache = null; });
  }
  return cache.p;
}

export interface ShowedUpState { minimums: Minimum[]; r: ShowedUp | null; line: string | null; ready: boolean }

export function useShowedUp(): ShowedUpState {
  const { gate, today, actions, sessions, plan, plans, presets } = useStore();
  const minimums = useMemo(() => minimumsOf(presets), [presets]);
  const want = gate === 'ready' && (minimums.length > 0 || isMinimumDay(plan));
  const [got, setGot] = useState<{ key: string; v: MinimumPast } | null>(null);
  useEffect(() => {
    if (!want) return;
    let live = true;
    past(today).then((v) => { if (live) setGot({ key: today, v }); }).catch(() => { if (live) setGot({ key: today, v: { actions: [], sessions: [], plans: {} } }); });
    return () => { live = false; };
  }, [want, today]);
  const p = got && got.key === today ? got.v : null;
  const r = useMemo(() => {
    if (!want || !p) return null;
    const idx = minimumIndex({
      actions: [...actions, ...p.actions],
      sessions: [...sessions, ...p.sessions],
      plans: { ...p.plans, ...plans, ...(plan ? { [today]: plan } : {}) },
    });
    return { run: showedUpRun(today, minimums, idx), todays: minimumsOn(minimums, today, idx) };
  }, [want, p, actions, sessions, plans, plan, today, minimums]);
  // the line speaks for today's minimums (the day's own on a minimum day, else the defaults)
  return { minimums, r: r ? r.run : null, line: r ? showedUpLine(r.todays, r.run) : null, ready: !want || !!r };
}

export interface MinimumDayState {
  on: boolean; choice: boolean | null;
  minimums: Minimum[];                        // the Settings defaults
  todays: Minimum[];                          // the day's own once it's a minimum day, else the defaults
  draft: Record<MinimumArea, string>;         // the step's fields
  by: 'prime' | 'today' | null;
  commit: (items: MinimumItems, by: 'prime' | 'today') => Promise<void>;
  off: (by: 'prime' | 'today') => Promise<void>;
}

export function useMinimumDay(): MinimumDayState {
  const { today, plan, actions, presets, savePlanField } = useStore();
  const minimums = useMemo(() => minimumsOf(presets), [presets]);
  const todays = useMemo(() => minimumsForDay(plan, presets), [plan, presets]);
  const draft = useMemo(() => minimumDraft(plan, presets), [plan, presets]);
  // Commit: the plan first (so Today folds at once), then the Actions from the day's texts
  const commit = useCallback(async (items: MinimumItems, by: 'prime' | 'today') => {
    const t = new Date().toISOString();
    await savePlanField('minimumDay', minimumDayCommit(minimumDayOf(plan), items, by, t));
    const ch = minimumChanges(today, items, actions, t);
    for (const x of ch.make) await fb.setAction(x.id, x.record);
    for (const x of ch.rename) await fb.patchAction(x.id, { title: x.title });
    for (const id of ch.remove) await fb.deleteAction(id);
  }, [today, plan, actions, savePlanField]);
  // Normal: only the minimum Actions not ticked go; the day's texts stay on the record
  const off = useCallback(async (by: 'prime' | 'today') => {
    const t = new Date().toISOString();
    for (const c of minimumActionsToRemove(today, actions)) await fb.deleteAction(c.id);
    await savePlanField('minimumDay', { ...(minimumDayOf(plan) || {}), ...minimumDayValue(false, by, t) });
  }, [today, plan, actions, savePlanField]);
  const rec = minimumDayOf(plan);
  return { on: isMinimumDay(plan), choice: minimumDayChoice(plan), minimums, todays, draft, by: rec && rec.by ? rec.by : null, commit, off };
}
