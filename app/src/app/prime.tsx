// Morning Prime: Plan and Move. The intention, key tasks and the focus block are done here;
// the steps with their own records elsewhere (meals, the plan review, the Comms sweep,
// weighing in, the photo) open in Ledger. Completion is earned when both halves are
// resolved — never asserted by tapping.
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { Button, SectionHead, SheetHead, Tick } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { checkPatch, ItemState, NATIVE_STEP_KEYS, primeState, SectionState, savePatch, skipPatch } from '../core/prime';
import { openPrimeStepInLedger } from '../data/links';
import { focusForPrime } from '../core/focus';

export default function Prime() {
  const { plan, presets, actions, today, sessionTypes, patchPrime, setFocus, focus } = useStore();
  const [draft, setDraft] = useState<string | null>(null);
  const [skipMode, setSkipMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const rec = (plan && plan.morningPrime) || {};
  const st = useMemo(() => primeState(presets, {
    plan, actions, dateStr: today, intentionDraft: draft,
    weighedIn: sessionTypes.includes('weight'), bodyPhoto: sessionTypes.includes('photo'),
  }), [presets, plan, actions, today, draft, sessionTypes]);
  const now = () => new Date().toISOString();
  const primeFocused = !!(focus && focus.status === 'active' && focus.type === 'prime' && focus.sourceId === today);

  function open(x: ItemState) {
    const k = x.item.key;
    if (k === 'intention') return;        // the field above
    if (k === 'keys') { router.push('/keys'); return; }
    if (k === 'focusBlock') { router.push('/focus-block'); return; }
    if (k === 'sweep') { router.push('/sweep'); return; }
    openPrimeStepInLedger(k);
  }

  async function save() {
    setBusy(true);
    try {
      await patchPrime(savePatch(st, st.intention, now()));
      setDraft(null);
      if (st.complete) router.back();
    } finally { setBusy(false); }
  }

  const remaining = st.total - st.resolved;

  function rows(sec: SectionState) {
    return sec.items.map((x) => (
          <StepRow
            key={x.item.id} x={x} skipMode={skipMode}
            onTick={() => { if (!x.fromRecord) patchPrime(checkPatch(rec, x.section, x.item.id, !x.done, now())); }}
            onOpen={() => open(x)}
            onSkip={(on) => patchPrime(skipPatch(rec, x.item.id, on, now()))}
          />
    ));
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead
          title="Morning Prime"
          sub={st.skippedDay ? 'Skipped today' : st.completedAt ? 'Complete' : remaining ? remaining + ' still to go' : 'Every step resolved — save to complete'}
          onClose={() => router.back()}
        />

        <Text style={[T.label, { marginBottom: S[2] }]}>Today’s intention</Text>
        <TextInput
          style={s.intention} value={st.intention} onChangeText={setDraft} placeholder="One line for the day"
          placeholderTextColor={C.text3} maxLength={200} accessibilityLabel="Today’s intention" returnKeyType="done"
          onSubmitEditing={() => { if (draft != null) patchPrime({ intention: draft.trim() }); }}
        />

        {st.plan.total ? <SectionHead label="Plan" value={st.plan.complete ? 'Complete' : st.plan.resolved + ' of ' + st.plan.total} /> : null}
        {rows(st.plan)}
        {st.move.total ? <SectionHead label="Move" value={st.move.complete ? 'Complete' : st.move.resolved + ' of ' + st.move.total} /> : null}
        {rows(st.move)}

        <Button title={st.completedAt ? 'Update Morning Prime' : 'Save Morning Prime'} onPress={save} disabled={busy} style={{ marginTop: S[7] }} />
        {!st.completedAt && remaining ? (
          <Button title={skipMode ? 'Done skipping' : 'Skip a step for today'} kind="link" onPress={() => setSkipMode(!skipMode)} style={{ marginTop: S[2] }} />
        ) : null}
        {!st.completedAt ? (
          <Button
            title={primeFocused ? 'Clear it as my focus' : 'Make it my focus now'} kind="link"
            onPress={() => setFocus(primeFocused ? null : focusForPrime(today))}
          />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function StepRow({ x, skipMode, onTick, onOpen, onSkip }: {
  x: ItemState; skipMode: boolean; onTick: () => void; onOpen: () => void; onSkip: (on: boolean) => void;
}) {
  const here = !!x.item.key && NATIVE_STEP_KEYS.includes(x.item.key);
  const value = x.skipped ? 'Skipped today' : x.later ? 'Later today' : x.value;
  const opens = x.linked && x.item.key !== 'intention';
  return (
    <View style={[s.row, x.skipped && { opacity: 0.6 }]}>
      {x.tickable ? (
        <Tick done={x.done} onPress={onTick} label={(x.done ? 'Undo ' : 'Complete ') + x.item.label} disabled={x.fromRecord} />
      ) : (
        <View style={[s.mark, x.done && { backgroundColor: C.gold, borderColor: C.gold }]}>
          <Text style={{ color: x.done ? C.ink : C.text3, fontSize: 12 }}>{x.done ? '✓' : x.skipped ? '–' : '•'}</Text>
        </View>
      )}
      <Pressable
        accessibilityRole={opens ? 'button' : 'text'}
        disabled={!opens}
        onPress={onOpen}
        style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.6 }]}
      >
        <Text style={[T.body, x.done && { color: C.text2 }]}>{x.item.label}</Text>
        {value ? <Text style={T.meta}>{value}</Text> : null}
        {opens && !here && !x.done ? <Text style={[T.meta, { color: C.gold2 }]}>Opens in Ledger</Text> : null}
      </Pressable>
      {x.skipped ? (
        <Pressable accessibilityRole="button" accessibilityLabel={'Undo skip: ' + x.item.label} hitSlop={10} onPress={() => onSkip(false)}><Text style={s.small}>Undo</Text></Pressable>
      ) : skipMode && !x.resolved ? (
        <Pressable accessibilityRole="button" accessibilityLabel={'Skip ' + x.item.label + ' for today'} hitSlop={10} onPress={() => onSkip(true)}><Text style={s.small}>Skip</Text></Pressable>
      ) : opens ? <Text style={{ color: C.text3, fontSize: 20 }}>›</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  intention: {
    minHeight: 52, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 17, fontStyle: 'italic',
    paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowMain: { flex: 1, paddingVertical: S[3] },
  mark: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.4, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  small: { color: C.gold, fontWeight: '600', fontSize: 15, paddingHorizontal: 4 },
});
