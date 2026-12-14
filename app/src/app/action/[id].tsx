// The Action sheet: what it is, why it matters, which day, key task, focus — and done.
// Saves only what changed, so everything else on the record stays as it is.
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../../data/store';
import { Button, Chip, SheetHead } from '../../ui/parts';
import { C, R, S, T } from '../../ui/theme';
import { Action } from '../../core/types';
import { completesInLedger, KEY_TASK_MAX, keyTaskCount, moveTargets, whyChange } from '../../core/actions';
import { focusForAction, focusIsAction, FOCUS_TIMER_CHOICES } from '../../core/focus';
import { fmtDuration, relativeDayLabel } from '../../core/dates';
import { openInLedger } from '../../data/links';
import { askNotifyPermission } from '../../data/notify';
import { Loading } from '../../ui/Gate';

export default function ActionSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { findAction, loaded } = useStore();
  if (!loaded) return <Loading />;
  const a = findAction(String(id)) || null;
  if (!a) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Action" onClose={() => router.back()} />
        <Text style={T.sub}>This Action isn’t here any more. It may have been moved or deleted in Ledger.</Text>
      </View>
    );
  }
  return <Editor a={a} />;
}

function Editor({ a }: { a: Action }) {
  const { actions, today, editAction, toggle, setFocus, focus } = useStore();
  const [title, setTitle] = useState(a.title);
  const [why, setWhy] = useState(a.why || '');
  const [date, setDate] = useState(a.date);
  const [key, setKey] = useState(!!a.isKeyTask);
  const [busy, setBusy] = useState(false);
  const done = a.status === 'completed';
  const ledger = completesInLedger(a);
  const keysLeft = KEY_TASK_MAX - keyTaskCount(actions, a.date) + (a.isKeyTask ? 1 : 0);
  const focused = focusIsAction(focus, a.id);
  const targets = useMemo(() => {
    const t = moveTargets(today);
    return t.some((x) => x.date === a.date) ? t : [{ label: relativeDayLabel(a.date, today), date: a.date }, ...t];
  }, [today, a.date]);

  function changes(): Partial<Action> {
    const ch: Partial<Action> = {};
    const t = title.replace(/\s+/g, ' ').trim();
    if (t && t !== a.title) ch.title = t.slice(0, 200);
    Object.assign(ch, whyChange(a, why));
    if (date !== a.date) ch.date = date;
    if (key !== !!a.isKeyTask && date === a.date) ch.isKeyTask = key;
    return ch;
  }

  async function save(close = true) {
    const ch = changes();
    setBusy(true);
    try {
      if (Object.keys(ch).length) await editAction(a, ch);
      if (close) router.back();
    } catch {
      Alert.alert('Couldn’t save', 'Check your connection and try again.');
    } finally { setBusy(false); }
  }

  async function markDone() {
    if (ledger) { openInLedger({ openAction: a.id }); return; }
    const ch = changes();
    setBusy(true);
    try {
      if (Object.keys(ch).length) await editAction(a, ch);
      await toggle({ ...a, ...ch });
      router.back();
    } finally { setBusy(false); }
  }

  async function focusOn(min: number | null) {
    if (min) askNotifyPermission();
    await save(false);
    await setFocus(focusForAction({ ...a, title: title.trim() || a.title }), min);
    router.back();
    router.push('/focus');
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={done ? 'Done' : 'Action'} onClose={() => save(true)} closeLabel="Done" />

        <Text style={s.label}>What</Text>
        <TextInput style={[s.input, { minHeight: 56 }]} value={title} onChangeText={setTitle} multiline maxLength={200} accessibilityLabel="What" placeholderTextColor={C.text3} />

        <View style={s.labelRow}>
          <Text style={s.label}>Why it matters</Text>
          {a.whySuggested && why === (a.why || '') && a.why ? <Text style={s.by}>Suggested by Claude</Text> : null}
        </View>
        <TextInput
          style={[s.input, s.whyInput]} value={why} onChangeText={setWhy} multiline maxLength={140}
          placeholder="One line on why this matters" placeholderTextColor={C.text3} accessibilityLabel="Why it matters"
        />

        <Text style={s.label}>Day</Text>
        <View style={s.chips}>
          {targets.map((t) => <Chip key={t.date} title={t.label} on={date === t.date} onPress={() => setDate(t.date)} />)}
        </View>
        {date !== a.date && a.isKeyTask ? <Text style={[T.meta, { marginTop: S[2] }]}>Moving it ends its key-task place on {relativeDayLabel(a.date, today).toLowerCase()}.</Text> : null}

        <View style={s.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={T.body}>Key task</Text>
            <Text style={T.meta}>{key ? 'One of today’s key tasks' : keysLeft > 0 ? 'Up to three a day' : 'Three already chosen'}</Text>
          </View>
          <Switch
            value={key} onValueChange={setKey} disabled={date !== a.date || (!key && keysLeft <= 0) || done}
            trackColor={{ true: C.gold, false: C.surface3 }} thumbColor={C.text} accessibilityLabel="Key task"
          />
        </View>

        {!done ? (
          <>
            <Text style={[s.label, { marginTop: S[6] }]}>{focused ? 'In focus now' : 'Focus on this'}</Text>
            <View style={s.chips}>
              {FOCUS_TIMER_CHOICES.slice(0, 6).map((m) => <Chip key={m} title={fmtDuration(m)} on={false} onPress={() => focusOn(m)} />)}
              <Chip title="No timer" on={false} onPress={() => focusOn(null)} />
            </View>
          </>
        ) : null}

        <Button title={done ? 'Reopen' : ledger ? 'Finish in Ledger' : 'Mark done'} onPress={markDone} disabled={busy} style={{ marginTop: S[7] }} kind={done ? 'quiet' : 'primary'} />
        {ledger ? <Text style={[T.meta, { marginTop: S[2], textAlign: 'center' }]}>{ledger}</Text> : null}
        <Button title="Open in Ledger" kind="link" onPress={() => openInLedger({ openAction: a.id })} style={{ marginTop: S[2] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[5], marginBottom: S[2] } as object,
  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  by: { fontSize: 12, color: C.gold2, marginTop: S[5] },
  input: {
    backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingTop: 14, paddingBottom: 14,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top',
  },
  whyInput: { fontStyle: 'italic', minHeight: 50 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: S[6], gap: S[3] },
});
