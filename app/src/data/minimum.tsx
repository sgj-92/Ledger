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
  isMinimumDay, Minimum, minimumActionsToMake, minimumActionsToRemove, minimumDayChoice, minimumDayValue, minimumIndex, minimumsOf,
  SHOWED_UP_LOOKBACK, ShowedUp, showedUpLine, showedUpRun,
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
  const want = gate === 'ready' && minimums.length > 0;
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
    return showedUpRun(today, minimums, idx);
  }, [want, p, actions, sessions, plans, plan, today, minimums]);
  return { minimums, r, line: r ? showedUpLine(minimums, r) : null, ready: !want || !!r };
}

export function useMinimumDay(): { on: boolean; choice: boolean | null; minimums: Minimum[]; set: (on: boolean, by: 'prime' | 'today') => Promise<void> } {
  const { today, plan, actions, presets, savePlanField } = useStore();
  const minimums = useMemo(() => minimumsOf(presets), [presets]);
  const set = useCallback(async (on: boolean, by: 'prime' | 'today') => {
    const t = new Date().toISOString();
    if (on) {
      await savePlanField('minimumDay', minimumDayValue(true, by, t));
      for (const x of minimumActionsToMake(today, minimums, actions, t)) await fb.setAction(x.id, x.record);
    } else {
      for (const c of minimumActionsToRemove(today, actions)) await fb.deleteAction(c.id);
      await savePlanField('minimumDay', minimumDayValue(false, by, t));
    }
  }, [today, minimums, actions, savePlanField]);
  return { on: isMinimumDay(plan), choice: minimumDayChoice(plan), minimums, set };
}
