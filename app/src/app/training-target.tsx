// The weekly training day target (index.html openTrainingFrequencySheet, from the Calendar's
// "Set a weekly target"): days with any training that counts, per calendar week. Written onto
// presets.trainingTarget, built on what's stored there (types and per-type targets kept).
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { Button, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { trainingTarget } from '../core/me';

export default function TrainingTarget() {
  const { presets, say } = useStore();
  const p = presets as Record<string, unknown> | null;
  const cur = trainingTarget(p).daysPerWeek;
  function pick(n: number) {
    const old = ((p && p.trainingTarget) || {}) as Record<string, unknown>;
    router.back();
    fb.setPresetField('trainingTarget', { ...old, daysPerWeek: n || null, types: trainingTarget(p).types })
      .catch(() => say('Couldn’t save that. Try again.'));
  }
  const row = (n: number, label: string, tag: string) => (
    <Pressable
      key={n} accessibilityRole="button" accessibilityState={{ selected: tag === 'Current' }} onPress={() => pick(n)}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: C.surface3 }]}
    >
      <Text style={[T.body, { flex: 1 }]}>{label}</Text>
      {tag ? <Text style={[T.meta, tag === 'Current' && { color: C.gold }]}>{tag}</Text> : null}
    </Pressable>
  );
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Training day target" sub="Days with any training that counts, per calendar week." onClose={() => router.back()} />
      <View style={s.card}>
        {[1, 2, 3, 4, 5, 6, 7].map((n) => row(n, n + (n === 1 ? ' day' : ' days') + ' per week', n === cur ? 'Current' : !cur && n === 4 ? 'Suggested' : ''))}
        {row(0, 'No target', cur ? '' : 'Current')}
      </View>
      <Button title="Close" kind="quiet" onPress={() => router.back()} style={{ marginTop: S[5] }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  card: { backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: S[4], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
