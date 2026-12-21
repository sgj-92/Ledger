// "Not yet…" on Morning Prime's reminder (Shaun, 2026-12-21): when can you do it? In so many
// minutes, or at a time today; the same question comes again then (core/primeAsk.ts).
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { schedulePrimeSnooze } from '../data/notify';
import { hhmmOf, PRIME_SNOOZE_CHOICES, snoozeAt, SnoozeChoice, snoozeLabel, snoozeSay } from '../core/primeAsk';
import { Button, Chip, SheetHead } from '../ui/parts';
import { TimePicker } from '../ui/Pickers';
import { C, S, T } from '../ui/theme';

export default function PrimeLater() {
  const { say } = useStore();
  const [choice, setChoice] = useState<SnoozeChoice>({ in: 15 });
  const [time, setTime] = useState(() => hhmmOf(new Date(Date.now() + 60 * 60000)));
  const [busy, setBusy] = useState(false);
  const at = snoozeAt(choice, new Date());
  const isAt = 'at' in choice;

  async function set() {
    const when = snoozeAt(choice, new Date());
    if (!when) return;
    setBusy(true);
    const ok = await schedulePrimeSnooze(when);
    setBusy(false);
    router.back();
    say(ok ? snoozeSay(when) : 'Couldn’t set the reminder. Notifications may be off.');
  }

  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
      <SheetHead title="When can you do it?" sub="Morning Prime will ask again then." onClose={() => router.back()} />
      <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="Ask again in">
        {PRIME_SNOOZE_CHOICES.map((m) => (
          <Chip key={m} title={snoozeLabel(m)} on={!isAt && 'in' in choice && choice.in === m} onPress={() => setChoice({ in: m })} />
        ))}
        <Chip title="At a time" on={isAt} onPress={() => setChoice({ at: time })} />
      </View>
      {isAt ? (
        <View style={s.row}>
          <Text style={[T.body, { flex: 1 }]}>Ask me at</Text>
          <TimePicker label="Ask me at" value={time} onChange={(t) => { setTime(t); setChoice({ at: t }); }} />
        </View>
      ) : null}
      <Text style={[T.meta, { marginTop: S[3], color: at ? C.text2 : C.text3 }]} accessibilityLiveRegion="polite">
        {at ? 'At ' + hhmmOf(at) + ' today' : 'That time has gone. Choose a later one.'}
      </Text>
      <Button title="Set" onPress={set} disabled={!at || busy} style={{ marginTop: S[6] }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48, marginTop: S[3] },
});
