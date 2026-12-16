// Evening Wind-down's live state: today's day record (ledger_day_status/<today>), tomorrow's
// plan and today's Actions, read the way Catch-up and the Day Plan read them. Ticks go on the
// day record through Catch-up's own write (merged, never rebuilt).
import { useEffect, useMemo, useState } from 'react';

import { useStore } from './store';
import { useDayPlan } from './day';
import { saveDayStatus, watchDayRecords } from './catchup';
import { addDays } from '../core/dates';
import { wdCheckPatch, windDownState, WdState } from '../core/windDown';
import type { DayRec } from '../core/catchup';
import { minimumDayOn } from '../core/minimum';

export function useWindDown(): { st: WdState; dayRec: DayRec | null; ready: boolean; tick: (itemId: string, on: boolean) => Promise<void> } {
  const { today, presets, actions, plan } = useStore();
  const minimum = minimumDayOn(plan);
  const tomorrowStr = addDays(today, 1);
  const { plan: tomorrow } = useDayPlan(tomorrowStr);
  const [day, setDay] = useState<{ date: string; rec: DayRec | null } | null>(null);
  useEffect(() => watchDayRecords(today, today, (d) => setDay({ date: today, rec: d[today] || null }), () => setDay({ date: today, rec: null })), [today]);
  const dayRec = day && day.date === today ? day.rec : null;
  const st = useMemo(() => windDownState({ presets, dateStr: today, dayRec, tomorrow, actions, minimum }), [presets, today, dayRec, tomorrow, actions, minimum]);
  const tick = (itemId: string, on: boolean) => saveDayStatus(today, wdCheckPatch(dayRec, itemId, on, new Date().toISOString()));
  return { st, dayRec, ready: !!day && day.date === today, tick };
}
