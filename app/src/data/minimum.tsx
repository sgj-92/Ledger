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
  Minimum, MinimumArea, minimumActionPlan, minimumActionsToRemove, minimumDayChoice, minimumDayCommit, minimumDayOf, minimumDayOn,
  minimumDayValue, MinimumItems, minimumsForDay, minimumsOf, minimumStepDraft, SHOWED_UP_LOOKBACK, showedUpAny, showedUpIndex,
  showedUpLine, ShowedUpStats, showedUpStats,
} from '../core/minimum';
import type { Plan } from '../core/types';

let cache: { key: string; p: Promise<MinimumPast> } | null = null;
function past(today: string): Promise<MinimumPast> {
  if (!cache || cache.key !== today) {
    const p = readMinimumPast(addDays(today, -SHOWED_UP_LOOKBACK), addDays(today, -1), addDays(today, -35));
    cache = { key: today, p };
    p.catch(() => { if (cache && cache.p === p) cache = null; });
  }
  return cache.p;
}

export interface ShowedUpState { minimums: Minimum[]; r: ShowedUpStats | null; line: string | null; ready: boolean }

export function useShowedUp(): ShowedUpState {
  const { gate, today, actions, sessions, plan, plans, presets } = useStore();
  const minimums = useMemo(() => minimumsOf(presets), [presets]);
  // read once there's something to count: defaults, or today set its own
  const want = gate === 'ready' && (minimums.length > 0 || minimumDayOn(plan));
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
    const byDate: Record<string, Plan | null | undefined> = { ...p.plans, ...plans, ...(plan ? { [today]: plan } : {}) };
    const ix = showedUpIndex([...sessions, ...p.sessions], [...actions, ...p.actions], Object.keys(byDate).map((d) => (byDate[d] ? { ...byDate[d]!, date: d } : null)));
    return showedUpAny(minimums, ix) ? showedUpStats(today, minimums, ix) : null;
  }, [want, p, actions, sessions, plans, plan, today, minimums]);
  return { minimums, r, line: r ? showedUpLine(r) : null, ready: !want || !!p };
}

export interface MinimumDayState {
  on: boolean; choice: 'minimum' | 'normal' | null;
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
  const draft = useMemo(() => minimumStepDraft(plan, presets), [plan, presets]);
  // Commit: the plan first (so Today folds at once), then the Actions from the day's texts
  const commit = useCallback(async (items: MinimumItems, by: 'prime' | 'today') => {
    const t = new Date().toISOString();
    await savePlanField('minimumDay', minimumDayCommit(minimumDayOf(plan), items, by, t));
    const ch = minimumActionPlan(today, items, actions, t);
    for (const { id, ...rec } of ch.add) await fb.setAction(id, rec);
    for (const x of ch.rename) await fb.patchAction(x.id, { title: x.title });
    for (const id of ch.remove) await fb.deleteAction(id);
  }, [today, plan, actions, savePlanField]);
  // Normal ({ on: false, at, by }): only the minimum Actions not ticked go
  const off = useCallback(async (by: 'prime' | 'today') => {
    const t = new Date().toISOString();
    for (const c of minimumActionsToRemove(today, actions)) await fb.deleteAction(c.id);
    await savePlanField('minimumDay', minimumDayValue(false, by, t));
  }, [today, actions, savePlanField]);
  const rec = minimumDayOf(plan);
  return { on: minimumDayOn(plan), choice: minimumDayChoice(plan), minimums, todays, draft, by: rec && rec.by ? rec.by : null, commit, off };
}
