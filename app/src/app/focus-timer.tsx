// The focus timer (index.html openFocusTimerStartSheet): how long, then what to focus on — one of
// today's open things, or something new, which becomes an Action for today. It starts the timer on
// the focus record (so the web, the widgets and the Lock Screen count down the same one) and goes
// full screen. The timer of a focus already set is changed on the focus itself (/focus).
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { currentDeviceId, useStore } from '../data/store';
import { createAction } from '../data/firebase';
import { askNotifyPermission } from '../data/notify';
import { newAction, todayActions } from '../core/actions';
import { clipText, fmtDuration } from '../core/dates';
import { focusActive, FOCUS_TIMER_CHOICES } from '../core/focus';
import { Choice, FocusAny, focusChoices, FOCUS_START_DEFAULT, startTimerDoc } from '../core/focusTimer';
import { primeState, progressLabel } from '../core/prime';
import { sprintOpenItems } from '../core/sprint';
import { useSprints } from '../ui/Sprint';
import { Chip, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';

export default function FocusTimer() {
  const { today, actions, plan, presets, focus, sessionTypes, user, writeFocusDoc } = useStore();
  const sp = useSprints(today);
  const [min, setMin] = useState(FOCUS_START_DEFAULT);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const rows: Choice[] = useMemo(() => {
    const prime = primeState(presets, { plan, actions, dateStr: today, weighedIn: sessionTypes.includes('weight'), bodyPhoto: sessionTypes.includes('photo') });
    const s = sp.active;
    return focusChoices({
      today, focus: focusActive(focus), plan,
      openActions: todayActions(actions, today, plan).open,
      prime: { open: !prime.completedAt, label: progressLabel(prime) },
      sprint: s ? { id: s.id, items: sprintOpenItems(s) } : null,
    });
  }, [today, actions, plan, presets, focus, sessionTypes, sp.active]);

  async function start(t: FocusAny) {
    if (busy) return;
    setBusy(true);
    askNotifyPermission();
    await writeFocusDoc(startTimerDoc(focusActive(focus), t, min, user ? user.uid : '', await currentDeviceId(), today, Date.now()));
    router.replace('/focus');
  }
  async function startNew() {
    const title = text.trim();
    if (!title || busy) return;
    const id = await createAction(newAction(today, title, new Date().toISOString()));
    await start({ type: 'action', sourceId: id, childId: null, title: clipText(title, 200) });
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.fill}>
        <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
          <SheetHead title="Focus timer" sub="How long, then what to focus on." onClose={() => router.back()} />
          <View style={st.chips} accessibilityRole="radiogroup" accessibilityLabel="How long">
            {FOCUS_TIMER_CHOICES.map((m) => <Chip key={m} title={m + ' min'} on={min === m} onPress={() => setMin(m)} />)}
          </View>

          <Text style={[T.label, { marginTop: S[5] }]}>Something new</Text>
          <View style={st.newRow}>
            <TextInput
              value={text} onChangeText={setText} placeholder="What are you doing?" placeholderTextColor={C.text3} maxLength={300}
              returnKeyType="go" onSubmitEditing={startNew} accessibilityLabel="Something new to focus on" style={st.input}
            />
            <Pressable accessibilityRole="button" disabled={!text.trim() || busy} onPress={startNew} style={[st.go, (!text.trim() || busy) && { opacity: 0.4 }]}>
              <Text style={{ color: C.ink, fontWeight: '700', fontSize: 15 }}>Start</Text>
            </Pressable>
          </View>

          {rows.length ? <Text style={[T.label, { marginTop: S[5], marginBottom: S[2] }]}>Or one of today’s</Text> : null}
          {rows.map((r) => (
            <Pressable key={r.t.type + ':' + r.t.sourceId + ':' + (r.t.childId || '')} accessibilityRole="button" accessibilityLabel={r.t.title + ', ' + fmtDuration(min)}
              onPress={() => start(r.t)} style={({ pressed }) => [st.row, r.on && st.rowOn, pressed && { opacity: 0.7 }]}>
              <View style={{ flex: 1 }}>
                <Text style={T.body}>{r.t.title}</Text>
                {r.sub ? <Text style={T.meta}>{r.sub}</Text> : null}
              </View>
              {r.on ? <Text style={[T.meta, { color: C.gold, fontWeight: '600' }]}>Now</Text> : null}
            </Pressable>
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  // no background here: a formSheet resizes its ScrollView itself (react-native-screens), and only
  // when the ScrollView is the sheet's first native child; a painted wrapper isn't flattened, which
  // sent the ScrollView off the sheet (blank). The sheet's contentStyle already paints it.
  fill: { flex: 1 },
  body: { padding: S[5], paddingBottom: S[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[2] },
  newRow: { flexDirection: 'row', alignItems: 'center', gap: S[2], marginTop: S[2] },
  input: { flex: 1, color: C.text, fontSize: 16, minHeight: 44, paddingHorizontal: S[3], borderRadius: R.md, backgroundColor: C.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  go: { minHeight: 44, paddingHorizontal: S[4], borderRadius: R.md, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 52, paddingVertical: S[2], paddingHorizontal: S[3], borderRadius: R.md, marginTop: S[1], backgroundColor: C.bg },
  rowOn: { borderWidth: StyleSheet.hairlineWidth, borderColor: C.gold2 },
});
