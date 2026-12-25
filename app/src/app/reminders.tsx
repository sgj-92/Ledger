// Reminders (index.html openRemindersSheet): the coach's nudges, then Morning Prime, Evening
// Wind-down, the Comms sweep and the reviews, each on or off with its time and days, then his
// own. Save writes ledger_meta/reminders whole, built on what is stored, with this phone's
// timezone, as Ledger's Save does. Ledger's server sends them to the devices with Ledger's
// notifications on; this app adds Morning Prime's on this phone (Settings › Morning Prime).
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { useReminders } from '../data/live';
import { saveReminders } from '../data/firebase';
import { askNotifyPermission } from '../data/notify';
import { Button, SheetHead } from '../ui/parts';
import { TimePicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import {
  builtinOf, daySelected, newCustom, newCustomId, nudgesOn, Reminder, REMIND_DAYS, remindItems, savedCfg, toggledDays,
} from '../core/reminders';

const deviceTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London'; } catch { return 'Europe/London'; } };

export default function Reminders() {
  const { say } = useStore();
  const { cfg, loaded } = useReminders(true);
  const [items, setItems] = useState<Reminder[] | null>(null);
  const [nudges, setNudges] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!loaded || items) return;
    setItems(remindItems(cfg));
    setNudges(nudgesOn(cfg));
  }, [loaded, cfg, items]);

  const set = (i: number, patch: Partial<Reminder>) => setItems((l) => (l ? l.map((x, k) => (k === i ? { ...x, ...patch } : x)) : l));
  const remove = (i: number) => setItems((l) => (l ? l.filter((_, k) => k !== i) : l));
  const add = () => setItems((l) => [...(l || []), newCustom(newCustomId())]);

  async function save() {
    if (!items) return;
    setBusy(true);
    try {
      if (items.some((x) => x.on !== false)) askNotifyPermission();
      await saveReminders(savedCfg(cfg, items, nudges, deviceTz(), new Date().toISOString()));
      say('Reminders saved');
      router.back();
    } catch {
      say('Couldn’t save that. Try again.');
    } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead
          title="Reminders"
          sub="A notification on your devices at these times. Morning Prime, Wind-down, the sweep and the reviews stay quiet once they’re done."
          onClose={() => router.back()}
        />

        <View style={[s.item, nudges && s.itemOn]}>
          <View style={s.top}>
            <View style={{ flex: 1 }}>
              <Text style={T.body}>Nudges when the day slips</Text>
              <Text style={[T.meta, { marginTop: 2 }]}>Up to three a day, written by Claude, only when something is slipping: late morning, mid-afternoon, early evening.</Text>
            </View>
            <Switch value={nudges} onValueChange={setNudges} trackColor={{ true: C.gold, false: C.surface3 }} thumbColor={C.text} accessibilityLabel="Nudges when the day slips" />
          </View>
        </View>

        {!items ? <Text style={[T.meta, { marginTop: S[4] }]}>Loading…</Text> : items.map((it, i) => {
          const b = builtinOf(it.kind);
          const on = it.on !== false;
          return (
            <View key={it.id + ':' + i} style={[s.item, on && s.itemOn]}>
              <View style={s.top}>
                {b ? (
                  <View style={{ flex: 1 }}>
                    <Text style={T.body}>{b.label}</Text>
                    {b.hint ? <Text style={[T.meta, { marginTop: 2 }]}>{b.hint}</Text> : null}
                  </View>
                ) : (
                  <TextInput
                    style={s.text} value={String(it.text || '')} onChangeText={(text) => set(i, { text })}
                    placeholder="Remind me to…" placeholderTextColor={C.text3} maxLength={120} accessibilityLabel="Reminder"
                    autoFocus={!it.text && i === items.length - 1}
                  />
                )}
                {b ? (
                  <Switch value={on} onValueChange={(v) => set(i, { on: v })} trackColor={{ true: C.gold, false: C.surface3 }} thumbColor={C.text} accessibilityLabel={b.label} />
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel="Remove this reminder" onPress={() => remove(i)} hitSlop={10} style={s.rm}>
                    <Text style={{ color: C.text2, fontSize: 18 }}>✕</Text>
                  </Pressable>
                )}
              </View>
              {on ? (
                <View style={s.when}>
                  <TimePicker label="Time" value={it.time || '09:00'} onChange={(time) => set(i, { time })} />
                  <View style={s.days} accessibilityRole="none" accessibilityLabel="Days">
                    {REMIND_DAYS.map((d) => {
                      const sel = daySelected(it.days, d.v);
                      return (
                        <Pressable
                          key={d.v} accessibilityRole="checkbox" accessibilityState={{ checked: sel }}
                          accessibilityLabel={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.v]}
                          onPress={() => { const days = toggledDays(it.days, d.v); if (days) set(i, { days }); }}
                          style={[s.day, sel && s.daySel]}
                        >
                          <Text style={[s.dayT, sel && { color: C.ink }]}>{d.l}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}

        {items ? <Button title="+ Add a reminder" kind="quiet" onPress={add} style={{ marginTop: S[4] }} /> : null}
        <Text style={[T.meta, { marginTop: S[4], lineHeight: 18 }]}>
          They reach every device with Ledger’s notifications on. An Action can have its own: Remind me, in the Action. This app notifies you on this phone for Morning Prime (Settings › Morning Prime); the rest come through Ledger’s notifications on the devices you turned them on for.
        </Text>
        <Button title="Notifications" kind="link" onPress={() => router.push('/home-notify')} style={{ marginTop: S[2] }} />
        <Button title={busy ? 'Saving…' : 'Save'} onPress={save} disabled={busy || !items} style={{ marginTop: S[5] }} />
        <Button title="Cancel" kind="quiet" onPress={() => router.back()} style={{ marginTop: S[3] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  item: { backgroundColor: C.surface2, borderRadius: R.md, padding: S[4], marginTop: S[3], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  itemOn: { borderColor: C.line2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: S[3] },
  text: { flex: 1, minHeight: 40, color: C.text, fontSize: 16 },
  rm: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  when: { marginTop: S[3], gap: S[3] },
  days: { flexDirection: 'row', gap: S[2], flexWrap: 'wrap' },
  day: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  daySel: { backgroundColor: C.gold, borderColor: C.gold },
  dayT: { color: C.text2, fontSize: 14, fontWeight: '600' },
});
