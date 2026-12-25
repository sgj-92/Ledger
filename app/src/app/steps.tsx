// A day's steps (index.html openStepsSheet): one total for the day, never a sum. Saving replaces
// that day's record, built on it; moving it to a day that already has one replaces that one.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useDaySessions } from '../data/day';
import { Button, SheetHead } from '../ui/parts';
import { DayPicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { Sess, dailySteps, fmtSteps } from '../core/me';

const parse = (v: string) => { const t = v.replace(/[,\s]/g, ''); return /^\d+$/.test(t) ? parseInt(t, 10) : NaN; };

export default function Steps() {
  const p = useLocalSearchParams<{ date?: string }>();
  const { today, say } = useStore();
  const origDate = String(p.date || today);
  const [date, setDate] = useState(origDate);
  const orig = dailySteps(useDaySessions(origDate) as Sess[])[origDate] || null;
  const there = dailySteps(useDaySessions(date) as Sess[])[date] || null;
  const [val, setVal] = useState<string | null>(null);
  const shown = val != null ? val : orig ? String(orig.steps) : '';
  const n = parse(shown);
  const ok = n >= 0 && n <= 200000;
  const [confirm, setConfirm] = useState(false);
  const current = date === origDate ? orig : there;
  const clash = there && date !== origDate && (!orig || there.id !== orig.id);

  async function save() {
    if (!ok) return;
    const now = new Date().toISOString();
    let base: Sess | null = date === origDate ? orig : there || orig;
    if (orig && date !== origDate && there && there.id !== orig.id) { await fb.deleteSession(orig.id); base = there; }
    const { id: _id, ...rest } = (base || {}) as Sess;
    router.back();
    await fb.saveSession(base ? base.id : null, { ...rest, type: 'steps', date, steps: n, loggedAt: now, updatedAt: now, createdAt: (base && base.createdAt) || now });
    say('Steps logged · ' + fmtSteps(n));
  }
  async function remove() {
    if (!current) return;
    if (!confirm) { setConfirm(true); return; }
    router.back();
    await fb.deleteSession(current.id);
    say('Steps deleted');
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Steps" sub="One total for the day." onClose={() => router.back()} />
        <View style={s.dateRow}>
          <Text style={[T.body, { flex: 1 }]}>Date</Text>
          <DayPicker label="Date" value={date} onChange={(d) => { if (d <= today) { setDate(d); setConfirm(false); } }} />
        </View>
        <Text style={s.label}>Steps</Text>
        <TextInput
          style={s.num} value={shown} onChangeText={setVal} keyboardType="number-pad" placeholder="e.g. 8,420" placeholderTextColor={C.text3}
          autoFocus accessibilityLabel="Steps" maxLength={7} returnKeyType="done" onSubmitEditing={save}
        />
        {clash ? <Text style={[T.meta, { marginTop: S[2] }]}>{fmtSteps(Number(there!.steps)) + ' already logged for this day — saving replaces it.'}</Text> : null}
        <Button title="Save" onPress={save} disabled={!ok} style={{ marginTop: S[7] }} />
        {current ? <Button title={confirm ? 'Tap again to delete' : 'Delete'} kind="danger" onPress={remove} style={{ marginTop: S[2] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  dateRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  num: { fontSize: 36, fontWeight: '600', color: C.text, paddingVertical: S[2], borderBottomWidth: 1, borderBottomColor: C.line2, fontVariant: ['tabular-nums'] },
});
