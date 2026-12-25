// A Reset sprint (index.html openSprintStartSheet, openSprintSheet, openSprintWrapUp). With no id:
// start one (or the one already running). With an id: live while it runs, a record once it's over;
// ?wrap=1 wraps it up — each thing left is kept for another sprint, made an Action, or dropped.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { createAction } from '../data/firebase';
import { newSprintId } from '../data/sprint';
import { newAction } from '../core/actions';
import { clipText, fmtDuration } from '../core/dates';
import { focusActive } from '../core/focus';
import {
  endWrite, newSprint, Sprint, sprintCleared, sprintElapsedMin, sprintItems, sprintLines, sprintOpenItems, SPRINT_DURATIONS, startWrite, WrapChoice,
} from '../core/sprint';
import { newItemId, SprintPanel, Sprints, useSprints, useSprintWrites } from '../ui/Sprint';
import { Button, Chip, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';

export default function SprintSheet() {
  const { id, wrap } = useLocalSearchParams<{ id?: string; wrap?: string }>();
  const { today } = useStore();
  const sp = useSprints(today);
  if (!sp.loaded) return <View style={st.pad}><SheetHead title="Reset sprint" sub="Clear your head." onClose={() => router.back()} /></View>;
  const s = id ? sp.list.find((x) => x.id === id) || null : sp.active;
  if (!s) {
    if (id) return <Gone />;
    return <Start sp={sp} />;
  }
  if (wrap === '1' && s.state === 'active') return <WrapUp s={s} sp={sp} />;
  if (s.state === 'active') {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.fill}>
          <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
            <SheetHead title="Reset sprint" sub="Clear your head." onClose={() => router.back()} /><SprintPanel s={s} inSheet /></ScrollView>
        </KeyboardAvoidingView>
    );
  }
  return <Record s={s} />;
}

function Gone() {
  return (
    <View style={st.pad}>
      <SheetHead title="Reset sprint" onClose={() => router.back()} />
      <Text style={T.sub}>This sprint isn’t here any more.</Text>
    </View>
  );
}

// Start: one field, a line per thing, a duration. Nothing else is asked.
function Start({ sp }: { sp: Sprints }) {
  const { focus } = useStore();
  const wr = useSprintWrites();
  const other = focusActive(focus);                 // an unrelated focus is only replaced on purpose
  const [text, setText] = useState(() => sp.kept.map((k) => k.text).join('\n'));
  const [duration, setDuration] = useState<number | null>(20);
  const [focusFirst, setFocusFirst] = useState(!other);
  const n = sprintLines(text).length;

  const start = async () => {
    const lines = sprintLines(text);
    if (!lines.length) return;
    const w = await wr.who();
    const s = newSprint(newSprintId(), lines, duration, w, newItemId);
    await wr.commit(startWrite(s, focusFirst, w));
    if (sp.kept.length) await wr.saveKept([]);       // whatever was kept came back in through the text
    router.back();
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.fill}>
        <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
          <SheetHead title="Reset sprint" sub="Clear your head." onClose={() => router.back()} />
          <Text style={T.label}>One thing per line</Text>
          <TextInput
            value={text} onChangeText={setText} multiline autoFocus placeholder={'Put washing on\nShower\nTidy desk\nEat lunch\nSeason chicken'}
            placeholderTextColor={C.text3} accessibilityLabel="One thing per line" style={st.area}
          />
          {n ? <Text style={[T.meta, { marginTop: S[2] }]}>{n + ' thing' + (n === 1 ? '' : 's') + (sp.kept.length ? ' · including what you kept last time' : '')}</Text> : null}
          <Text style={[T.label, { marginTop: S[5] }]}>Time</Text>
          <View style={st.chips} accessibilityRole="radiogroup">
            {SPRINT_DURATIONS.map((d) => <Chip key={String(d)} title={d ? d + ' min' : 'No timer'} on={duration === d} onPress={() => setDuration(d)} />)}
          </View>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: focusFirst }} onPress={() => setFocusFirst(!focusFirst)} style={st.opt}>
            <View style={[st.box, focusFirst && st.boxOn]}>{focusFirst ? <Text style={{ color: C.ink, fontSize: 12, fontWeight: '700' }}>✓</Text> : null}</View>
            <View style={{ flex: 1 }}>
              <Text style={T.body}>Make the first one my current focus</Text>
              <Text style={T.meta}>{other ? 'Replaces “' + clipText(other.title || '', 50) + '”.' : 'It moves on to the next one as you clear them.'}</Text>
            </View>
          </Pressable>
          <Button title="Start sprint" disabled={!n} onPress={start} style={{ marginTop: S[5] }} />
        </ScrollView>
      </KeyboardAvoidingView>
  );
}

const CHOICES: [WrapChoice, string][] = [['keep', 'Keep'], ['action', 'Make Action'], ['drop', 'Drop']];

function WrapUp({ s, sp }: { s: Sprint; sp: Sprints }) {
  const { focus, today, say } = useStore();
  const wr = useSprintWrites();
  const open = useMemo(() => sprintOpenItems(s), [s]);
  const [choice, setChoice] = useState<Record<string, WrapChoice>>(() => Object.fromEntries(open.map((it) => [it.id, 'keep' as WrapChoice])));
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    setBusy(true);
    const w = await wr.who();
    // the Actions first, so each thing can carry its Action's id
    const ids: Record<string, string> = {};
    for (const it of open) {
      if (choice[it.id] !== 'action') continue;
      ids[it.id] = await createAction(newAction(today, it.text, w.nowIso, { sourceType: 'reset_sprint', sourceSprintId: s.id }));
    }
    const r = endWrite(s, choice, sp.kept, focusActive(focus), w, (it) => ids[it.id]);
    await wr.commit(r.write);
    if (r.kept) await wr.saveKept(r.kept);
    say(r.message);
    router.back();
  };
  // all clear: nothing to decide, it just finishes
  const once = useRef(false);
  useEffect(() => {
    if (open.length || once.current) return;
    once.current = true;
    finish();
  });

  return (
    <ScrollView style={st.fill} contentContainerStyle={st.body}>
        <SheetHead title={open.length ? 'Wrap up' : 'Finish sprint'} sub={sprintCleared(s) + ' cleared · ' + open.length + ' left'} onClose={() => router.back()} />
        {open.map((it) => (
          <View key={it.id} style={st.wuRow}>
            <Text style={T.body}>{it.text}</Text>
            <View style={st.seg} accessibilityRole="radiogroup">
              {CHOICES.map(([k, label]) => (
                <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: choice[it.id] === k }} onPress={() => setChoice({ ...choice, [it.id]: k })}
                  style={[st.segBtn, choice[it.id] === k && st.segOn]}>
                  <Text style={[st.segT, choice[it.id] === k && { color: C.text }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        {open.length ? <Text style={[T.meta, { marginTop: S[3] }]}>Keep holds it for another sprint — it comes back the next time you start one. Nothing goes to the Backlog.</Text> : null}
        <Button title="Finish sprint" disabled={busy} onPress={finish} style={{ marginTop: S[5] }} />
      </ScrollView>
  );
}

// over: what was cleared, and what was kept or made an Action
function Record({ s }: { s: Sprint }) {
  const cleared = sprintItems(s).filter((it) => it.completed);
  const kept = sprintItems(s).filter((it) => it.outcome === 'kept').length;
  const made = sprintItems(s).filter((it) => it.outcome === 'action').length;
  return (
    <ScrollView style={st.fill} contentContainerStyle={st.body}>
        <SheetHead title="Reset sprint" sub={cleared.length + ' cleared · ' + fmtDuration(Math.max(1, sprintElapsedMin(s)))} onClose={() => router.back()} />
        {cleared.map((it) => (
          <View key={it.id} style={st.roRow}>
            <View style={[st.box, st.boxOn, { borderRadius: 11 }]}><Text style={{ color: C.ink, fontSize: 12, fontWeight: '700' }}>✓</Text></View>
            <Text style={[T.body, { flex: 1, color: C.text2 }]}>{it.text}</Text>
          </View>
        ))}
        {kept || made ? <Text style={[T.meta, { marginTop: S[3] }]}>{[kept ? kept + ' kept for another sprint' : '', made ? made + ' made an Action' : ''].filter(Boolean).join(' · ')}</Text> : null}
      </ScrollView>
  );
}

const st = StyleSheet.create({
  // no background here: a formSheet resizes its ScrollView itself (react-native-screens), and only
  // when the ScrollView is the sheet's first native child; a painted wrapper isn't flattened, which
  // sent the ScrollView off the sheet (blank). The sheet's contentStyle already paints it.
  fill: { flex: 1 },
  body: { padding: S[5], paddingBottom: S[8] },
  pad: { flex: 1, padding: S[5], backgroundColor: C.surface },
  area: { color: C.text, fontSize: 16, minHeight: 150, textAlignVertical: 'top', marginTop: S[2], padding: S[3], borderRadius: R.md, backgroundColor: C.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[2] },
  opt: { flexDirection: 'row', alignItems: 'flex-start', gap: S[3], marginTop: S[5], minHeight: 44 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.4, borderColor: C.text3, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  boxOn: { backgroundColor: C.gold, borderColor: C.gold },
  wuRow: { paddingVertical: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  seg: { flexDirection: 'row', backgroundColor: C.bg, borderRadius: 10, padding: 3, marginTop: S[2] },
  segBtn: { flex: 1, minHeight: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.surface3 },
  segT: { fontSize: 14, fontWeight: '600', color: C.text3 },
  roRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 40 },
});
