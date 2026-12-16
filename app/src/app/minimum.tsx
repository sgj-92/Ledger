// Today's minimum (core/minimum.ts): "What will you commit to today?" Each area starts from its
// Settings default (empty if none) and can be changed or cleared for today, plus one free line.
// Commit makes the day a minimum day with these texts; opened again while it's on, it renames,
// adds or removes the day's minimum Actions (a ticked one stays). Cancel changes nothing.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useMinimumDay } from '../data/minimum';
import { useStore } from '../data/store';
import { MINIMUM_DAY_AREAS, MINIMUM_TEXT_MAX, MinimumArea, MinimumItems } from '../core/minimum';
import { Button, SheetHead } from '../ui/parts';
import { C, S, T } from '../ui/theme';

export default function TodaysMinimum() {
  const { by: byParam } = useLocalSearchParams<{ by?: string }>();
  const { say } = useStore();
  const md = useMinimumDay();
  const [v, setV] = useState<Record<MinimumArea, string>>(() => ({ ...md.draft }));
  const [busy, setBusy] = useState(false);
  const any = MINIMUM_DAY_AREAS.some((a) => (v[a.key] || '').trim());
  const by: 'prime' | 'today' = byParam === 'prime' ? 'prime' : 'today';

  async function commit() {
    if (!any || busy) return;
    setBusy(true);
    const items: MinimumItems = {};
    MINIMUM_DAY_AREAS.forEach((a) => { const t = (v[a.key] || '').trim(); if (t) items[a.key] = t; });
    const was = md.on;
    try {
      await md.commit(items, by);
      router.back();
      say(was ? 'Today’s minimum changed' : 'Minimum day · one is enough');
    } catch {
      setBusy(false);
      say('Couldn’t save that. Try again.');
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <SheetHead title="What will you commit to today?" sub="Just the smallest version. One is enough." onClose={() => router.back()} closeLabel="Cancel" />
        {MINIMUM_DAY_AREAS.map((a) => (
          <View key={a.key} style={s.field}>
            <Text style={s.label}>{a.label}</Text>
            <TextInput
              value={v[a.key]} onChangeText={(t) => setV((o) => ({ ...o, [a.key]: t }))} placeholder={a.placeholder} placeholderTextColor={C.text3}
              maxLength={MINIMUM_TEXT_MAX} returnKeyType="done" accessibilityLabel={'Today’s minimum for ' + a.label} style={s.input}
            />
          </View>
        ))}
        <Text style={[T.meta, { marginTop: S[3] }]}>
          {md.on ? 'A ticked one stays as it is. Your Settings defaults don’t change.' : 'Leave an area empty to skip it today. Your Settings defaults don’t change.'}
        </Text>
        <Button title={busy ? 'Saving…' : 'Commit'} onPress={commit} disabled={!any || busy} style={{ marginTop: S[6] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  field: { marginTop: S[4] },
  label: { ...T.label, marginBottom: S[2] } as object,
  input: { color: C.text, fontSize: 16, minHeight: 44, paddingHorizontal: S[3], borderRadius: 10, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg },
});
