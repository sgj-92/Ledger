// A focus area (index.html openFocusSheet): what he's practising now, in a category, optionally
// supporting a goal. Save builds on the stored record; Delete removes it at once, as on the web.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useMe } from '../data/meStore';
import type { FocusItem } from '../data/meStore';
import { Button, Chip, SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { FOCUS_CATEGORIES } from '../ui/me/Goals';
import { C, R, S, T } from '../ui/theme';

export default function FocusArea() {
  const p = useLocalSearchParams<{ id?: string }>();
  const { focus, loaded } = useMe();
  const existing = p.id ? focus.find((f) => f.id === p.id) || null : null;
  if (p.id && !existing) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Edit focus area" onClose={() => router.back()} />
        <Text style={T.sub}>{loaded ? 'This focus area has been deleted.' : 'Loading…'}</Text>
      </View>
    );
  }
  return <Form key={existing ? existing.id : 'new'} existing={existing} />;
}

function Form({ existing }: { existing: FocusItem | null }) {
  const { goals } = useMe();
  const [category, setCategory] = useState(String((existing && existing.category) || 'technique'));
  const [text, setText] = useState(String((existing && existing.text) || ''));
  const [priorityId, setPriorityId] = useState<string | null>((existing && existing.priorityId) || null);
  const [done, setDone] = useState(!!(existing && existing.done));
  const goal = priorityId ? goals.find((g) => g.id === priorityId) : null;

  async function pickGoal() {
    const i = await choose('Supports a goal (optional)', ['None', ...goals.map((g) => String(g.title || 'Untitled goal'))], goal ? goals.indexOf(goal) + 1 : 0);
    if (i >= 0) setPriorityId(i === 0 ? null : goals[i - 1].id);
  }
  function save() {
    const t = text.trim();
    if (!t) { router.back(); return; }
    const { id: _drop, ...base } = (existing || {}) as FocusItem;
    const out: Record<string, unknown> = {
      ...base, category, text: t, done: existing ? done : false, createdAt: (existing && existing.createdAt) || new Date().toISOString(),
    };
    if (goals.length) out.priorityId = priorityId;
    fb.setRecord('ledger_focus', existing ? existing.id : fb.newRecordId('ledger_focus'), out);
    router.back();
  }
  function del() {
    if (!existing) return;
    fb.deleteRecord('ledger_focus', existing.id);
    router.back();
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={existing ? 'Edit focus area' : 'New focus area'} onClose={() => router.back()} />
        <Text style={s.label}>Category</Text>
        <View style={s.chips}>{FOCUS_CATEGORIES.map((c) => <Chip key={c.key} title={c.label} on={category === c.key} onPress={() => setCategory(c.key)} />)}</View>
        <Text style={s.label}>Description</Text>
        <TextInput
          style={[s.input, { minHeight: 80, textAlignVertical: 'top' }]} value={text} onChangeText={setText} multiline autoFocus={!existing}
          placeholder="e.g. Bent-knee volleys at the net" placeholderTextColor={C.text3} accessibilityLabel="Description"
        />
        {goals.length ? (
          <>
            <Text style={s.label}>Supports a goal (optional)</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Supports a goal" onPress={pickGoal} style={s.select}>
              <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>{goal ? goal.title : 'None'}</Text>
              <Text style={{ color: C.text3, fontSize: 18 }}>⌄</Text>
            </Pressable>
          </>
        ) : null}
        {existing ? (
          <View style={s.toggle}>
            <Text style={[T.body, { flex: 1 }]}>Mark as completed</Text>
            <Switch value={done} onValueChange={setDone} trackColor={{ true: C.gold, false: C.surface3 }} accessibilityLabel="Mark as completed" />
          </View>
        ) : null}
        <Button title="Save" onPress={save} style={{ marginTop: S[6] }} />
        {existing ? <Button title="Delete" kind="danger" onPress={del} style={{ marginTop: S[2] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[5], marginBottom: S[2] } as object,
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, padding: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  select: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface2, borderRadius: R.md, paddingHorizontal: S[4], minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: 52, marginTop: S[4] },
});
