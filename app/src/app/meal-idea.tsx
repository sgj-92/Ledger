// A meal idea (index.html openMealIdeaSheet): a few lines of text, the first its name.
// ledger_meals: { text, createdAt }.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useList } from '../data/live';
import { Button, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';

export default function MealIdea() {
  const p = useLocalSearchParams<{ id?: string }>();
  const ideas = useList<{ text?: string; createdAt?: string }>('ledger_meals');
  const existing = p.id ? ideas.find((m) => m.id === p.id) || null : null;
  const [text, setText] = useState<string | null>(null);
  const v = text != null ? text : String((existing && existing.text) || '');

  async function save() {
    const t = v.trim();
    router.back();
    if (!t) return;
    await fb.saveMealIdea(p.id ? String(p.id) : null, { text: t.slice(0, 1000), createdAt: (existing && existing.createdAt) || new Date().toISOString() });
  }
  async function remove() { router.back(); await fb.deleteMealIdea(String(p.id)); }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={p.id ? 'Meal idea' : 'New meal idea'} onClose={() => router.back()} />
        <Text style={s.label}>Meal or food</Text>
        <TextInput style={s.input} value={v} onChangeText={setText} multiline autoFocus={!p.id} placeholder={'e.g. Salmon traybake\nwith greens and new potatoes'}
          placeholderTextColor={C.text3} accessibilityLabel="Meal or food" />
        <Text style={[T.meta, { marginTop: S[2] }]}>The first line is its name.</Text>
        <Button title="Save" onPress={save} disabled={!v.trim()} style={{ marginTop: S[7] }} />
        {p.id ? <Button title="Delete" kind="danger" onPress={remove} style={{ marginTop: S[3] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: 12, minHeight: 100, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top' },
});
