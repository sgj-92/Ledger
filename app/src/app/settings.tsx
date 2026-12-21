// Settings, as Ledger's (index.html openSettingsSheet): the account and aCcountable, Home's
// people, the look (this phone's own), week start, training targets, Morning Prime's routines
// and reminder, the wind-down routine, and which version is running with a way to get the latest
// now, with Reminders, Calendars and the wind-down hour. Updates arrive on their own
// at launch (§6); Check for updates is for not waiting.
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import { openInLedger } from '../data/links';
import * as fb from '../data/firebase';
import { watchAccountable } from '../data/settings';
import { useReminders } from '../data/live';
import { askNotifyPermission } from '../data/notify';
import { Button, Check, Chip, SectionHead, SheetHead } from '../ui/parts';
import { TimePicker } from '../ui/Pickers';
import { daysLabel, PrimeReminder, primeReminderOf, WEEK_DAYS, withPrimeReminder } from '../core/primeReminder';
import { PRIME_TIMER_CHOICES, primeTimerOf, withPrimeTimer } from '../core/primeAsk';
import { PALETTES } from '../core/appearance';
import { editableRoutine } from '../core/primeRoutine';
import { remindSummary } from '../core/reminders';
import { calSummary } from '../core/calendars';
import { MINIMUM_AREAS, MINIMUM_TEXT_MAX, MinimumArea, minimumsWith } from '../core/minimum';
import { hourLabel, routinesWithHour, WIND_DOWN_HOURS, windDownHour } from '../core/windDown';
import { useCalMeta } from '../ui/useCalMeta';
import { choose } from '../ui/choose';
import { sweepChannels } from '../core/sweep';
import { startsOnOf, trainingTarget, TYPE_COLOR, TYPE_LABEL } from '../core/me';
import {
  AccSync, accSyncText, ModKey, modalityTargetSummary, MODALITY_TARGET_MAX, PLAN_TYPES, routineSummary, steppedTarget,
  toggledTypes, trainingFrequencySummary, trainingTypesSummary, withModalityTarget,
} from '../core/settings';
import { C, PALETTE, R, S, SCHEME, T, THEME_PREF } from '../ui/theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => (n < 10 ? '0' : '') + n;
const fmt = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const THEME_LABEL = { dark: 'Dark', light: 'Light', system: 'System' };

export default function Settings() {
  const { user, signOut, presets } = useStore();
  const h = useHome();
  const p = presets as Record<string, unknown> | null;
  const [acc, setAcc] = useState<AccSync | null>(null);
  const [typesOpen, setTypesOpen] = useState(false);
  const [modOpen, setModOpen] = useState<string | null>(null);
  const reminders = useReminders(true);
  const calMeta = useCalMeta();
  // Wind-down's hour, kept with the routines (saveWindDownHour)
  const pickWdHour = async () => {
    const cur = windDownHour(presets);
    const i = await choose('Wind-down hour', WIND_DOWN_HOURS.map(hourLabel), Math.max(0, WIND_DOWN_HOURS.indexOf(cur)));
    if (i >= 0 && WIND_DOWN_HOURS[i] !== cur) fb.setPresetField('routines', routinesWithHour(presets, WIND_DOWN_HOURS[i]));
  };
  useEffect(() => watchAccountable(setAcc), []);

  const target = trainingTarget(p);
  const startsOn = startsOnOf(p as { weekStartsOn?: unknown } | null);
  const name = user && user.displayName, email = user && user.email;
  const who = 'Signed in as ' + (name || email || 'the owner') + (name && email ? ' · ' + email : '');

  function confirmSignOut() {
    Alert.alert('Sign out of Ledger Native?', 'Ledger itself stays signed in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => { router.back(); signOut(); } },
    ]);
  }
  // week start and training targets are presets, so they follow him across devices
  const setWeekStart = (v: 'monday' | 'sunday') => { if (v !== startsOn) fb.setPresetField('weekStartsOn', v); };
  const saveTarget = (next: Record<string, unknown>) => fb.setPresetField('trainingTarget', next);
  const toggleType = (t: string) => {
    const types = toggledTypes(target.types, t);
    if (types) saveTarget({ ...((p && (p.trainingTarget as Record<string, unknown>)) || {}), types });
  };
  const stepMod = (t: string, key: ModKey, d: 1 | -1) =>
    saveTarget(withModalityTarget(p && (p.trainingTarget as Record<string, unknown>), t, key, steppedTarget(target.modalities[t][key], d, key)));

  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <SheetHead title="Settings" sub="How Ledger behaves, and what the day asks of you." onClose={() => router.back()} />

      <SectionHead label="Account" />
      <View style={s.card}>
        <View style={[s.row, s.static]}>
          <Text style={[T.sub, { flex: 1 }]}>{who}</Text>
          <Pressable accessibilityRole="button" onPress={confirmSignOut} hitSlop={8}><Text style={s.link}>Sign out</Text></Pressable>
        </View>
        <Row label="Notifications" onPress={() => router.push('/home-notify')} />
        <Row label="Reminders" value={reminders.loaded ? remindSummary(reminders.cfg) : ''} onPress={() => router.push('/reminders')} />
        <View style={[s.row, s.static, s.divider]}>
          <Text style={[T.body, { flex: 1 }]}>aCcountable</Text>
          <Text style={s.val}>{accSyncText(acc, new Date())}</Text>
        </View>
        <Row label="Calendars" value={calSummary(calMeta)} onPress={() => router.push('/calendars')} />
      </View>

      {h.state === 'ready' ? (
        <>
          <SectionHead label="Home" />
          <View style={s.card}>
            <Row first label="People at Home" value={String(h.ctx.members.filter((m) => m.status === 'active').length)} onPress={() => router.push('/home-people')} />
          </View>
        </>
      ) : null}

      <SectionHead label="Appearance" />
      <View style={s.card}>
        <Row first label="Look" value={THEME_LABEL[THEME_PREF] + ' · ' + PALETTES[PALETTE][SCHEME]} onPress={() => router.push('/appearance')} />
      </View>

      <SectionHead label="Calendar & weeks" />
      <View style={s.card}>
        <View style={[s.row, s.static]}>
          <Text style={[T.body, { flex: 1 }]}>Week starts</Text>
          <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel="Week starts">
            {(['monday', 'sunday'] as const).map((v) => (
              <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: startsOn === v }} onPress={() => setWeekStart(v)} style={[s.segBtn, startsOn === v && s.segOn]}>
                <Text style={[s.segT, startsOn === v && s.segTOn]}>{v === 'monday' ? 'Monday' : 'Sunday'}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
      <Text style={s.note}>Plan and Calendar show weeks this way. Recent views such as Last 7 days always mean today and the six days before.</Text>

      <SectionHead label="Overall training" />
      <View style={s.card}>
        <Row first label="Training day target" value={trainingFrequencySummary(target)} onPress={() => router.push('/training-target')} />
        <Row label="Activities that count" value={trainingTypesSummary(target)} open={typesOpen} onPress={() => setTypesOpen(!typesOpen)} />
        {typesOpen ? (
          <View style={s.inset}>
            {PLAN_TYPES.map((t) => {
              const on = target.types.includes(t);
              return (
                <Pressable key={t} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleType(t)} style={s.checkRow}>
                  <View style={[s.box, on && s.boxOn]}>{on ? <Check size={12} /> : null}</View>
                  <View style={[s.dot, { backgroundColor: TYPE_COLOR[t] }]} />
                  <Text style={T.body}>{TYPE_LABEL[t]}</Text>
                </Pressable>
              );
            })}
            <Text style={[T.meta, { marginTop: S[2] }]}>The Calendar can still show any activity; this only decides what counts.</Text>
          </View>
        ) : null}
      </View>
      <Text style={s.note}>Counts training days, not sessions: two on one day make one day.</Text>

      <SectionHead label="By activity" />
      <View style={s.card}>
        {PLAN_TYPES.map((t, i) => {
          const m = target.modalities[t], open = modOpen === t;
          return (
            <View key={t}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setModOpen(open ? null : t)} style={[s.row, i > 0 && s.divider]}>
                <View style={[s.dot, { backgroundColor: TYPE_COLOR[t] }]} />
                <Text style={[T.body, { flex: 1 }]}>{TYPE_LABEL[t]}</Text>
                <Text style={s.val}>{modalityTargetSummary(m)}</Text>
                <Text style={s.chev}>{open ? '⌃' : '⌄'}</Text>
              </Pressable>
              {open ? (
                <View style={s.inset}>
                  <Stepper label="Weekly target" v={m.weeklyTarget} max={MODALITY_TARGET_MAX.weeklyTarget} onStep={(d) => stepMod(t, 'weeklyTarget', d)} />
                  <Stepper label="Monthly target" v={m.monthlyTarget} max={MODALITY_TARGET_MAX.monthlyTarget} onStep={(d) => stepMod(t, 'monthlyTarget', d)} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <Text style={s.note}>Counts sessions: two on one day make two. Weekly and monthly are set separately; leave either empty to see the count alone.</Text>

      <SectionHead label="Morning Prime" />
      <View style={s.card}>
        <Row first label="Plan routine" value={routineSummary(editableRoutine('plan', presets))} onPress={() => router.push({ pathname: '/routine-edit', params: { section: 'plan' } })} />
        <Row label="Comms sweep channels" value={String(sweepChannels(p).length)} onPress={() => router.push('/sweep')} />
        <Row label="Move routine" value={routineSummary(editableRoutine('move', presets))} onPress={() => router.push({ pathname: '/routine-edit', params: { section: 'move' } })} />
      </View>
      <Text style={s.note}>Plan is what you can do from the phone before getting up. Move is the physical start.</Text>
      <PrimeReminderSettings />

      <SectionHead label="Evening Wind-down" />
      <View style={s.card}>
        <Row first label="Routine" value={routineSummary(editableRoutine('windDown', presets))} onPress={() => router.push({ pathname: '/routine-edit', params: { section: 'windDown' } })} />
        <Row label="Becomes prominent at" value={hourLabel(windDownHour(presets))} onPress={pickWdHour} />
      </View>

      <MinimumSettings />

      <Version />

      <Pressable accessibilityRole="link" onPress={() => openInLedger()} style={s.foot} hitSlop={6}>
        <Text style={T.meta}>Open Ledger</Text>
      </Pressable>
    </ScrollView>
  );
}

// Minimum day (core/minimum.ts): one small act per area, each saved on its own as it's left
function MinimumSettings() {
  const { presets } = useStore();
  const stored = (area: MinimumArea) => {
    const m = presets && (presets as Record<string, unknown>).minimums as Record<string, { text?: string }> | undefined;
    return (m && m[area] && typeof m[area].text === 'string' ? String(m[area].text) : '');
  };
  const [draft, setDraft] = useState<Partial<Record<MinimumArea, string>>>({});
  const save = (area: MinimumArea) => {
    const v = draft[area];
    if (v == null) return;
    if (v.trim() !== stored(area).trim()) fb.setPresetField('minimums', minimumsWith(presets, area, v));
    setDraft((d) => { const n = { ...d }; delete n[area]; return n; });
  };
  return (
    <>
      <SectionHead label="Minimum day" />
      <View style={s.card}>
        {MINIMUM_AREAS.map((a, i) => (
          <View key={a.key} style={[s.row, s.static, i > 0 && s.divider]}>
            <Text style={[T.body, { width: 112 }]}>{a.label}</Text>
            <TextInput
              value={draft[a.key] ?? stored(a.key)} onChangeText={(t) => setDraft((d) => ({ ...d, [a.key]: t }))} onBlur={() => save(a.key)}
              onSubmitEditing={() => save(a.key)} placeholder={a.placeholder} placeholderTextColor={C.text3} maxLength={MINIMUM_TEXT_MAX}
              returnKeyType="done" accessibilityLabel={'Minimum for ' + a.label} style={s.minInput}
            />
          </View>
        ))}
      </View>
      <Text style={s.note}>The smallest thing that still counts, for days you feel rough. One is enough.</Text>
    </>
  );
}

function Row({ label, value, onPress, first, open }: { label: string; value?: string; onPress: () => void; first?: boolean; open?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={open === undefined ? undefined : { expanded: open }} onPress={onPress}
      style={({ pressed }) => [s.row, !first && s.divider, pressed && { backgroundColor: C.surface2 }]}>
      <Text style={[T.body, { flex: 1 }]}>{label}</Text>
      {value ? <Text style={s.val} numberOfLines={1}>{value}</Text> : null}
      <Text style={s.chev}>{open === undefined ? '›' : open ? '⌃' : '⌄'}</Text>
    </Pressable>
  );
}

// a stepper runs — (none), 1, 2 …; minus from 1 returns to none
function Stepper({ label, v, max, onStep }: { label: string; v: number | null; max: number; onStep: (d: 1 | -1) => void }) {
  return (
    <View style={s.stepLine}>
      <Text style={[T.sub, { flex: 1 }]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label + ': fewer'} disabled={v == null} onPress={() => onStep(-1)} style={[s.step, v == null && { opacity: 0.35 }]}><Text style={s.stepT}>−</Text></Pressable>
      <Text style={[s.stepV, v == null && { color: C.text3 }]} accessibilityLiveRegion="polite">{v == null ? '—' : String(v)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label + ': more'} disabled={v != null && v >= max} onPress={() => onStep(1)} style={[s.step, v != null && v >= max && { opacity: 0.35 }]}><Text style={s.stepT}>+</Text></Pressable>
    </View>
  );
}

function Version() {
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

  return (
    <>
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
    </>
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
      <View style={[s.row, { marginTop: S[4] }]}>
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
      <View style={[s.row, { marginTop: S[3] }]}>
        <Text style={[T.body, { flex: 1 }]}>Prime timer</Text>
        <Text style={s.val}>{primeTimerOf(cfg) + ' min'}</Text>
      </View>
      <View style={[s.days, { paddingHorizontal: S[4] }]} accessibilityRole="radiogroup" accessibilityLabel="Prime timer">
        {PRIME_TIMER_CHOICES.map((m) => (
          <Chip key={m} title={m + ' min'} on={primeTimerOf(cfg) === m} onPress={() => { if (loaded) fb.saveReminders(withPrimeTimer(cfg, m, tz, new Date().toISOString())); }} />
        ))}
      </View>
      <Text style={[T.meta, { marginTop: S[3] }]}>
        The notification asks “Ready to start your Morning Prime?”. Yes starts Prime as your focus with this timer, on the Lock Screen; Not yet asks when you can do it.
      </Text>
      <Text style={[T.meta, { marginTop: S[3] }]}>
        A notification at this time, and Prime opens by itself when you open the app after it, until it’s done. It’s the same reminder as in Ledger’s Settings › Reminders, which also sends it to your other devices.
      </Text>
    </>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  card: { backgroundColor: C.surface2, borderRadius: R.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48, paddingHorizontal: S[4] },
  static: { paddingVertical: S[3] },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  val: { color: C.text2, fontSize: 14, maxWidth: '55%' },
  chev: { color: C.text3, fontSize: 18, width: 14, textAlign: 'center' },
  link: { color: C.gold, fontSize: 15, fontWeight: '600' },
  note: { ...T.meta, marginTop: S[2], lineHeight: 18 },
  minInput: { flex: 1, color: C.text, fontSize: 15, minHeight: 36, textAlign: 'right' },
  seg: { flexDirection: 'row', gap: S[2] },
  segBtn: { minHeight: 36, borderRadius: R.sm, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S[3] },
  segOn: { borderColor: C.gold, backgroundColor: C.goldSoft },
  segT: { color: C.text2, fontSize: 14 },
  segTOn: { color: C.text, fontWeight: '600' },
  inset: { paddingHorizontal: S[4], paddingBottom: S[3] },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 44 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.gold, borderColor: C.gold },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stepLine: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48 },
  step: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  stepT: { color: C.text, fontSize: 20 },
  stepV: { color: C.text, fontSize: 16, minWidth: 28, textAlign: 'center' },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[2] },
  foot: { alignSelf: 'center', marginTop: S[7], minHeight: 36, justifyContent: 'center' },
});
