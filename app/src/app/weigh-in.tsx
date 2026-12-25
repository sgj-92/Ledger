// A weigh-in (Ledger's weight session): the weight, the time and a note, today's unless the
// Calendar asks for another day (?date=). Saving writes that day's ledger_sessions record, built
// on it, which Morning Prime reads and aCcountable receives.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useDaySessions } from '../data/day';
import { Button, SheetHead } from '../ui/parts';
import { TimePicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { niceDate } from '../core/me';

const nowHm = () => { const d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };

export default function WeighIn() {
  const p = useLocalSearchParams<{ date?: string }>();
  const { today, saveSession, say } = useStore();
  const date = String(p.date || today);
  const sessions = useDaySessions(date);
  const rec = sessions.find((x) => x.type === 'weight') || null;
  // another day's record arrives after the sheet opens, so each field follows it until edited
  const [kgIn, setKg] = useState<string | null>(null);
  const [timeIn, setTime] = useState<string | null>(null);
  const [notesIn, setNotes] = useState<string | null>(null);
  const kg = kgIn != null ? kgIn : rec && rec.weightKg != null ? String(rec.weightKg) : '';
  const time = timeIn != null ? timeIn : String((rec && rec.activityTime) || nowHm());
  const notes = notesIn != null ? notesIn : String((rec && rec.notes) || '');
  const num = Number(kg.replace(',', '.'));
  const ok = kg.trim() !== '' && isFinite(num) && num > 20 && num < 400;

  async function save() {
    if (!ok) return;
    const out = {
      ...(rec || {}), type: 'weight', date, weightKg: Math.round(num * 10) / 10, activityTime: time, notes: notes.trim(),
      createdAt: (rec && rec.createdAt) || new Date().toISOString(),
    };
    router.back();
    await saveSession(rec ? rec.id : null, out);
    say('Weigh-in logged · ' + out.weightKg + ' kg');
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Weigh-in" sub={date !== today ? niceDate(date) + (rec ? ' · logged' : '') : rec ? 'Logged today' : undefined} onClose={() => router.back()} />
        <Text style={s.label}>Weight</Text>
        <View style={s.kgRow}>
          <TextInput
            style={s.kg} value={kg} onChangeText={setKg} keyboardType="decimal-pad" placeholder="00.0" placeholderTextColor={C.text3}
            autoFocus={!rec} accessibilityLabel="Weight in kilograms" maxLength={5}
          />
          <Text style={[T.h2, { color: C.text2 }]}>kg</Text>
        </View>
        <View style={s.timeRow}>
          <Text style={[T.body, { flex: 1 }]}>Time</Text>
          <TimePicker label="Time" value={time} onChange={setTime} />
        </View>
        <Text style={s.label}>Notes</Text>
        <TextInput style={s.input} value={notes} onChangeText={setNotes} placeholder="Optional" placeholderTextColor={C.text3} multiline accessibilityLabel="Notes" />
        <Button title={rec ? 'Save' : 'Log weigh-in'} onPress={save} disabled={!ok} style={{ marginTop: S[7] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  kgRow: { flexDirection: 'row', alignItems: 'baseline', gap: S[3] },
  kg: { fontSize: 44, fontWeight: '600', color: C.text, minWidth: 140, paddingVertical: S[2], borderBottomWidth: 1, borderBottomColor: C.line2 },
  timeRow: { flexDirection: 'row', alignItems: 'center', marginTop: S[6], minHeight: 44 },
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, padding: S[4], minHeight: 70, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top' },
});
