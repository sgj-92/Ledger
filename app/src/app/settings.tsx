// Settings: Morning Prime's daily reminder (shared with Ledger's Reminders), which version is
// running, a way to get the latest now (as aCcountable has it), Ledger itself, and signing out. Updates arrive on their own at launch (docs/NATIVE_EXPO.md
// §6); this is for not waiting.
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

import { useStore } from '../data/store';
import { openInLedger } from '../data/links';
import * as fb from '../data/firebase';
import { useReminders } from '../data/live';
import { askNotifyPermission } from '../data/notify';
import { Button, Chip, SectionHead, SheetHead } from '../ui/parts';
import { TimePicker } from '../ui/Pickers';
import { daysLabel, PrimeReminder, primeReminderOf, WEEK_DAYS, withPrimeReminder } from '../core/primeReminder';
import { C, S, T } from '../ui/theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => (n < 10 ? '0' : '') + n;
const fmt = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;

export default function Settings() {
  const { user, signOut } = useStore();
  const { isUpdatePending } = Updates.useUpdates();
  const [busy, setBusy] = useState(false);
  const version = Constants.expoConfig?.version ?? '';
  const fromUpdate = Updates.isEnabled && !Updates.isEmbeddedLaunch && !!Updates.createdAt;
  const running = !Updates.isEnabled ? 'Development build'
    : fromUpdate ? 'Update from ' + fmt(Updates.createdAt as Date) : 'The version installed from TestFlight';

  async function check() {
    setBusy(true);
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) { Alert.alert('Up to date', 'You have the latest version.'); return; }
      await Updates.fetchUpdateAsync();
      Alert.alert('Update ready', 'Ledger Native restarts to use it.', [{ text: 'Restart', onPress: () => { Updates.reloadAsync().catch(() => {}); } }]);
    } catch {
      Alert.alert('Couldn’t check for updates', 'Check your connection and try again.');
    } finally { setBusy(false); }
  }

  function confirmSignOut() {
    Alert.alert('Sign out of Ledger Native?', 'Ledger itself stays signed in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => { router.back(); signOut(); } },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Settings" onClose={() => router.back()} />

      <PrimeReminderSettings />

      <SectionHead label="Version" />
      <Text style={T.body}>{'Ledger Native ' + version}</Text>
      <Text style={[T.sub, { marginTop: 2 }]}>{running}</Text>
      {Updates.isEnabled && Updates.updateId ? <Text style={[T.meta, { marginTop: 2 }]}>{'Update ' + Updates.updateId.slice(0, 8)}</Text> : null}
      {Updates.isEnabled ? (
        isUpdatePending ? (
          <>
            <Text style={[T.sub, { marginTop: S[4], color: C.gold }]}>A new version is downloaded and ready.</Text>
            <Button title="Restart to update" onPress={() => { Updates.reloadAsync().catch(() => {}); }} style={{ marginTop: S[3] }} />
          </>
        ) : (
          <Button title={busy ? 'Checking…' : 'Check for updates'} kind="quiet" onPress={check} disabled={busy} style={{ marginTop: S[4] }} />
        )
      ) : null}

      <SectionHead label="Ledger" />
      <Button title="Open Ledger" kind="quiet" onPress={() => openInLedger()} />

      <SectionHead label="Account" />
      {user && user.email ? <Text style={[T.sub, { marginBottom: S[3] }]}>{'Signed in as ' + user.email}</Text> : null}
      <View>
        <Button title="Sign out" kind="danger" onPress={confirmSignOut} />
      </View>
    </ScrollView>
  );
}

// Morning Prime's reminder: on, the time, the days. The same setting as Ledger's Reminders,
// which also sends it to his other devices.
function PrimeReminderSettings() {
  const { cfg, loaded } = useReminders(true);
  const r = primeReminderOf(cfg);
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London'; } catch { return 'Europe/London'; } })();
  const save = (patch: Partial<PrimeReminder>) => {
    // first turned on here: every day, rather than Ledger's weekday suggestion
    const stored = !!(cfg && Array.isArray(cfg.items) && cfg.items.some((x) => x && x.kind === 'prime'));
    const next = { ...r, ...(patch.on && !stored ? { days: [] } : {}), ...patch };
    if (patch.on) askNotifyPermission();
    fb.saveReminders(withPrimeReminder(cfg, next, tz, new Date().toISOString()));
  };
  const toggleDay = (d: number) => {
    const all = r.days.length ? r.days : WEEK_DAYS.map((x) => x.v);
    const days = all.includes(d) ? all.filter((x) => x !== d) : [...all, d];
    if (days.length) save({ days: days.length === 7 ? [] : days });
  };
  return (
    <>
      <SectionHead label="Morning Prime" />
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={T.body}>Daily reminder</Text>
          <Text style={T.meta}>{r.on ? daysLabel(r.days) + ' at ' + r.time : 'Off'}</Text>
        </View>
        <Switch
          value={r.on} disabled={!loaded} onValueChange={(on) => save({ on })}
          trackColor={{ true: C.gold, false: C.surface3 }} thumbColor={C.text} accessibilityLabel="Morning Prime daily reminder"
        />
      </View>
      {r.on ? (
        <>
          <View style={s.row}>
            <Text style={[T.body, { flex: 1 }]}>Time</Text>
            <TimePicker label="Reminder time" value={r.time} onChange={(time) => save({ time })} />
          </View>
          <View style={s.days}>
            <Chip title="Every day" on={!r.days.length} onPress={() => save({ days: [] })} />
            {WEEK_DAYS.map((d) => (
              <Chip key={d.v} title={d.l} on={!r.days.length || r.days.includes(d.v)} onPress={() => toggleDay(d.v)} />
            ))}
          </View>
        </>
      ) : null}
      <Text style={[T.meta, { marginTop: S[3] }]}>
        A notification at this time, and Prime opens by itself when you open the app after it, until it’s done. It’s the same reminder as in Ledger’s Settings › Reminders, which also sends it to your other devices.
      </Text>
    </>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[2] },
});
