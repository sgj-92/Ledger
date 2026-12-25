// The target weight (index.html's Target weight sheet): one number in Ledger's settings
// (presets.targetWeightKg), which the weight goal, its chart and Progress read. Empty clears it.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { Button, SheetHead } from '../ui/parts';
import { C, S, T } from '../ui/theme';

export default function TargetWeight() {
  const { targetWeightKg } = useMe();
  const { say } = useStore();
  const [v, setV] = useState(targetWeightKg != null ? String(targetWeightKg) : '');
  const t = v.replace(',', '.').trim();
  const n = Number(t);
  const ok = t === '' || (isFinite(n) && n > 20 && n < 400);

  function save() {
    if (!ok) return;
    const value = t === '' ? null : Math.round(n * 10) / 10;
    fb.setPresetField('targetWeightKg', value);
    router.back();
    say(value == null ? 'Target weight cleared' : 'Target weight · ' + value + ' kg');
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Target weight" onClose={() => router.back()} />
        <Text style={s.label}>Target weight (kg)</Text>
        <View style={s.kgRow}>
          <TextInput
            style={s.kg} value={v} onChangeText={setV} keyboardType="decimal-pad" placeholder="95" placeholderTextColor={C.text3}
            autoFocus accessibilityLabel="Target weight in kilograms" maxLength={5} returnKeyType="done" onSubmitEditing={save}
          />
          <Text style={[T.h2, { color: C.text2 }]}>kg</Text>
        </View>
        <Button title="Save" onPress={save} disabled={!ok} style={{ marginTop: S[7] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[4], marginBottom: S[2] } as object,
  kgRow: { flexDirection: 'row', alignItems: 'baseline', gap: S[3] },
  kg: { fontSize: 44, fontWeight: '600', color: C.text, minWidth: 140, paddingVertical: S[2], borderBottomWidth: 1, borderBottomColor: C.line2 },
});
