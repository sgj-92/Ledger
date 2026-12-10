// Your focus block: one protected block for the work that matters most — when, how long, on
// what. It sits on the day's plan record (focusBlock), as in Ledger; the push at its start
// comes from Ledger's server as before.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { currentDeviceId, useStore } from '../data/store';
import { Button, Check, Chip, SectionHead, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { todayActions } from '../core/actions';
import { defaultBlockTime, FOCUS_BLOCK_LENGTHS, focusBlockChoices, focusBlockOf, focusBlockPhase, focusBlockStartDoc } from '../core/focus';
import { fmtDuration, minToTime, timeRangeLabel, timeToMin } from '../core/dates';
import { askNotifyPermission } from '../data/notify';
import { Loading } from '../ui/Gate';

export default function FocusBlockSheet() {
  const { loaded } = useStore();
  return loaded ? <Editor /> : <Loading />;
}

function Editor() {
  const { plan, actions, today, saveFocusBlock, writeFocusDoc, user } = useStore();
  const cur = focusBlockOf(plan);
  const choices = useMemo(() => focusBlockChoices(todayActions(actions, today, plan).open), [actions, today, plan]);
  const [time, setTime] = useState(cur ? cur.time : defaultBlockTime(today, today));
  const [len, setLen] = useState(cur ? cur.durationMin : 90);
  const [pick, setPick] = useState<string | null>(cur ? cur.actionId : choices[0] && choices[0].isKeyTask ? choices[0].id : null);
  const [busy, setBusy] = useState(false);
  const phase = cur ? focusBlockPhase(cur, today, today) : null;

  const step = (d: number) => setTime((t) => minToTime(Math.round((timeToMin(t) + d) / 5) * 5));

  async function lock() {
    setBusy(true);
    try {
      await saveFocusBlock({ time, durationMin: len, actionId: pick, lockedAt: (cur && cur.lockedAt) || new Date().toISOString() });
      router.back();
    } finally { setBusy(false); }
  }

  async function start() {
    if (!cur || !user) return;
    const a = cur.actionId ? actions.find((c) => c.id === cur.actionId) || null : null;
    const d = focusBlockStartDoc(cur, a, user.uid, await currentDeviceId(), today);
    if (!d) return;
    askNotifyPermission();
    await writeFocusDoc(d);
    router.back();
    router.push('/focus');
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Your focus block" sub="One protected block for the work that matters most. Nothing else goes in it." onClose={() => router.back()} />

      <Text style={[T.label, { marginBottom: S[2] }]}>Starts at</Text>
      <View style={s.stepper}>
        <Pressable accessibilityRole="button" accessibilityLabel="15 minutes earlier" onPress={() => step(-15)} style={s.stepBtn}><Text style={s.stepText}>−</Text></Pressable>
        <Text style={s.time} accessibilityLabel={'Starts at ' + time}>{time}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="15 minutes later" onPress={() => step(15)} style={s.stepBtn}><Text style={s.stepText}>+</Text></Pressable>
      </View>
      <Text style={[T.meta, { textAlign: 'center', marginTop: S[2] }]}>{timeRangeLabel(time, len)}</Text>

      <Text style={[T.label, { marginTop: S[5], marginBottom: S[2] }]}>How long</Text>
      <View style={s.chips}>
        {FOCUS_BLOCK_LENGTHS.map((m) => <Chip key={m} title={fmtDuration(m)} on={len === m} onPress={() => setLen(m)} />)}
      </View>

      <SectionHead label="On what" />
      {choices.map((c) => (
        <Choice key={c.id} title={c.title} sub={c.isKeyTask ? 'Key task' : ''} on={pick === c.id} onPress={() => setPick(c.id)} />
      ))}
      <Choice title="Just protect the time" sub="Decide when it starts" on={pick === null} onPress={() => setPick(null)} />

      <Text style={[T.meta, { marginTop: S[4] }]}>A notification comes when it starts.</Text>
      <Button title={cur ? 'Save' : 'Lock it in'} onPress={lock} disabled={busy} style={{ marginTop: S[5] }} />
      {cur && phase === 'now' && cur.actionId ? <Button title="Start now" kind="quiet" onPress={start} style={{ marginTop: S[3] }} /> : null}
      {cur ? <Button title="Clear the block" kind="danger" onPress={async () => { await saveFocusBlock(null); router.back(); }} style={{ marginTop: S[2] }} /> : null}
    </ScrollView>
  );
}

function Choice({ title, sub, on, onPress }: { title: string; sub: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress} style={({ pressed }) => [s.choice, on && s.choiceOn, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1 }}>
        <Text style={T.body}>{title}</Text>
        {sub ? <Text style={T.meta}>{sub}</Text> : null}
      </View>
      {on ? <Check color={C.gold} size={18} /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S[5] },
  stepBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  stepText: { color: C.gold, fontSize: 26, lineHeight: 28 },
  time: { color: C.text, fontSize: 40, fontVariant: ['tabular-nums'], minWidth: 120, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  choice: { flexDirection: 'row', alignItems: 'center', minHeight: 56, padding: S[3], borderRadius: R.md, backgroundColor: C.surface2, marginBottom: S[2], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  choiceOn: { borderColor: C.gold2, backgroundColor: C.goldSoft },
});
