// Morning Prime's daily reminder, kept running behind the owner gate (core/primeReminder.ts):
// the phone's notifications for the coming days (none for today once Prime is done); a tap on
// one opens Prime; and opening the app after the time opens Prime by itself, once a day, until
// it's done. It waits for a tab to be showing, so it never lands on top of another sheet.
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { router, usePathname } from 'expo-router';

import { useStore } from '../data/store';
import { useReminders } from '../data/live';
import { syncPrimeAlerts, usePrimeTap } from '../data/notify';
import { getPref, setPref } from '../data/prefs';
import { primeDue, primeReminderOf, primeTimes } from '../core/primeReminder';

const SHOWN = 'primeShownOn', TAPPED = 'primeTapHandled';

export function PrimeReminder() {
  const { plan, today, loaded } = useStore();
  const { cfg, loaded: haveCfg } = useReminders(true);
  const path = usePathname();
  const tap = usePrimeTap();
  const [tick, setTick] = useState(0);
  const r = primeReminderOf(cfg);
  const done = !!(plan && plan.morningPrime && plan.morningPrime.completedAt);
  const onTab = path === '/' || path === '/plan';

  // a minute's tick, and coming back to the app, look again
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setTick((n) => n + 1); });
    return () => { clearInterval(t); sub.remove(); };
  }, []);

  useEffect(() => {
    if (!haveCfg || !loaded) return;
    syncPrimeAlerts(primeTimes(r, new Date(), done));
  }, [haveCfg, loaded, r.on, r.time, r.days.join(','), done, today]); // eslint-disable-line react-hooks/exhaustive-deps

  // the notification's tap: Prime, once for that notification
  useEffect(() => {
    if (!tap || !loaded || getPref<string>(TAPPED) === tap) return;
    setPref(TAPPED, tap);
    setPref(SHOWN, today);
    router.navigate('/prime');
  }, [tap, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!haveCfg || !loaded || !onTab || AppState.currentState !== 'active') return;
    if (!primeDue(r, new Date(), done, getPref<string>(SHOWN), today)) return;
    setPref(SHOWN, today);
    router.push('/prime');
  }, [haveCfg, loaded, onTab, tick, done, today, r.on, r.time, r.days.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
