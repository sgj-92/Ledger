// Start a challenge, or edit one (index.html openChallengeForm). The dates decide the length —
// never typed as "75 days". Save builds on the stored record, so its tasks survive an edit; a
// new challenge goes straight on to its daily tasks. Editing also marks it completed or cancels
// it (kept as a record), and its open Actions from today on go with it.
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { commit, useCzData } from '../data/challengeData';
import { Button, SheetHead } from '../ui/parts';
import { DayPicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { addDays } from '../core/dates';
import { CzChallenge, challengeDerived, czUid } from '../core/challenges';

export default function ChallengeForm() {
  const p = useLocalSearchParams<{ id?: string }>();
  const { loaded, challenges } = useMe();
  const existing = p.id ? (challenges as CzChallenge[]).find((x) => x.id === String(p.id)) || null : null;
  if (p.id && !existing) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Edit challenge" onClose={() => router.back()} />
        <Text style={T.sub}>{loaded ? 'This challenge has been removed.' : 'Loading…'}</Text>
      </View>
    );
  }
  return <Form key={existing ? existing.id : 'new'} c={existing} />;
}

function Form({ c }: { c: CzChallenge | null }) {
  const { today, editAction } = useStore();
  const { challenges } = useMe();
  const { d } = useCzData(c);
  const [title, setTitle] = useState(c ? String(c.title || '') : '');
  const [start, setStart] = useState(c ? String(c.startDate || today) : today);
  const [end, setEnd] = useState(c ? String(c.endDate || addDays(today, 29)) : addDays(today, 29));
  const [notes, setNotes] = useState(c ? String(c.notes || '') : '');
  const [sure, setSure] = useState(false);
  const titleRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const derived = challengeDerived(start, end, today);
  const list = challenges as CzChallenge[];

  async function save() {
    const name = title.trim();
    if (!name) { titleRef.current?.focus(); return; }
    if (derived.warn) return;
    const now = new Date().toISOString();
    // build on the record, so its tasks (and anything later) survive an edit
    const saved: CzChallenge = {
      ...(c || { id: czUid(), status: 'active', createdAt: now, completedAt: null, tasks: [] }),
      title: name, startDate: start, endDate: end, notes: notes.trim(), updatedAt: now,
    };
    if (c) {
      router.back();
      await commit(d, c, { challenge: saved, plans: {} }, editAction, list, {});      // new dates: Actions outside them go
    } else {
      router.replace({ pathname: '/challenge', params: { id: saved.id } });
      await commit(d, saved, { challenge: saved, plans: {} }, editAction, list, null);
    }
  }
  async function complete() {
    if (!c) return;
    const done = { ...c, status: 'completed', completedAt: new Date().toISOString() };
    router.dismissAll();
    await commit(d, c, { challenge: done, plans: {} }, editAction, list, {});          // its open Actions from today on go with it
  }
  async function cancel() {
    if (!c) return;
    if (!sure) { setSure(true); return; }
    const gone = { ...c, status: 'cancelled', cancelledAt: new Date().toISOString() };
    router.dismissAll();
    await commit(d, c, { challenge: gone, plans: {} }, editAction, list, {});
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={c ? 'Edit challenge' : 'Start a challenge'} sub={c ? undefined : 'A named stretch of days. Add its daily tasks next.'} onClose={() => router.back()} />
        <Text style={s.label}>Challenge name</Text>
        <TextInput
          ref={titleRef} style={s.input} value={title} onChangeText={setTitle} maxLength={60} autoFocus={!c} placeholder="e.g. Autumn Reset"
          placeholderTextColor={C.text3} accessibilityLabel="Challenge name" returnKeyType="done"
        />
        <View style={s.dateRow}>
          <Text style={[T.body, { flex: 1 }]}>Start date</Text>
          <DayPicker label="Start date" value={start} onChange={setStart} />
        </View>
        <View style={s.dateRow}>
          <Text style={[T.body, { flex: 1 }]}>End date</Text>
          <DayPicker label="End date" value={end} onChange={setEnd} />
        </View>
        <Text style={[s.derived, derived.warn && { color: C.danger }]}>{derived.text}</Text>
        <Text style={s.label}>Notes</Text>
        <TextInput
          style={[s.input, { minHeight: 70, textAlignVertical: 'top' }]} value={notes} onChangeText={setNotes} multiline placeholder="Optional"
          placeholderTextColor={C.text3} accessibilityLabel="Notes"
        />
        <Button title={c ? 'Save changes' : 'Start challenge'} onPress={save} disabled={derived.warn} style={{ marginTop: S[6] }} />
        {c ? (
          <View style={s.actions}>
            <Button title="Mark completed" kind="link" onPress={complete} />
            {sure ? <Text style={s.confirm}>It is kept as a record, but no longer shown.</Text> : null}
            <Button title={sure ? 'Tap again to cancel the challenge' : 'Cancel challenge'} kind="danger" onPress={cancel} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[5], marginBottom: S[2] } as object,
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: S[3], minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  dateRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginTop: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  derived: { ...T.meta, marginTop: S[3] } as object,
  actions: { marginTop: S[4], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2, paddingTop: S[2] },
  confirm: { ...T.sub, textAlign: 'center', marginTop: S[2] } as object,
});
