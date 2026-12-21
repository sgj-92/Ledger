// Morning Prime's daily reminder, kept running behind the owner gate (core/primeReminder.ts):
// the phone's notifications for the coming days (none for today once Prime is done); a tap on
// one opens Prime; and opening the app after the time opens Prime by itself, once a day, until
// it's done. It waits for a tab to be showing, so it never lands on top of another sheet.
// The notification asks "Ready to start your Morning Prime?" (core/primeAsk.ts): Yes, start sets
// Prime as the focus with its timer and opens Prime; Not yet… opens "When can you do it?".
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { router, usePathname } from 'expo-router';

import { useStore } from '../data/store';
import { useReminders } from '../data/live';
import { cancelPrimeSnooze, setPrimeCategory, syncPrimeAlerts, usePrimeResponse } from '../data/notify';
import { getPref, setPref } from '../data/prefs';
import { primeDue, primeReminderOf, primeTimes } from '../core/primeReminder';
import { primeTimerOf } from '../core/primeAsk';
import { focusForPrime } from '../core/focus';

const SHOWN = 'primeShownOn', TAPPED = 'primeTapHandled';

export function PrimeReminder() {
  const { plan, today, loaded, setFocus, say } = useStore();
  const { cfg, loaded: haveCfg } = useReminders(true);
  const path = usePathname();
  const tap = usePrimeResponse();
  const [tick, setTick] = useState(0);
  const r = primeReminderOf(cfg);
  const timerMin = primeTimerOf(cfg);
  const done = !!(plan && plan.morningPrime && plan.morningPrime.completedAt);
  const onTab = path === '/' || path === '/plan';

  // a minute's tick, and coming back to the app, look again
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setTick((n) => n + 1); });
    return () => { clearInterval(t); sub.remove(); };
  }, []);

  // the buttons name the timer's length, so they're set before the notifications
  useEffect(() => {
    if (haveCfg) setPrimeCategory(timerMin);
  }, [haveCfg, timerMin]);
  // Prime done (or skipped): no "ask again" left for today
  useEffect(() => {
    if (done) cancelPrimeSnooze();
  }, [done]);

  useEffect(() => {
    if (!haveCfg || !loaded) return;
    syncPrimeAlerts(primeTimes(r, new Date(), done));
  }, [haveCfg, loaded, r.on, r.time, r.days.join(','), done, today]); // eslint-disable-line react-hooks/exhaustive-deps

  // the notification's tap or buttons, once for each: Yes starts Prime as the focus with its
  // timer (unless it's done already) and opens it; Not yet… asks when; a tap opens Prime
  useEffect(() => {
    if (!tap || !loaded || !haveCfg || getPref<string>(TAPPED) === tap.key) return;
    setPref(TAPPED, tap.key);
    setPref(SHOWN, today);
    if (tap.action === 'later' && !done) { router.navigate('/prime-later'); return; }
    if (tap.action === 'yes' && !done) {
      setFocus(focusForPrime(today), timerMin).catch(() => say('Couldn’t start the timer. Try again.'));
    }
    router.navigate('/prime');
  }, [tap && tap.key, loaded, haveCfg]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!haveCfg || !loaded || !onTab || AppState.currentState !== 'active') return;
    if (!primeDue(r, new Date(), done, getPref<string>(SHOWN), today)) return;
    setPref(SHOWN, today);
    router.push('/prime');
  }, [haveCfg, loaded, onTab, tick, done, today, r.on, r.time, r.days.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
