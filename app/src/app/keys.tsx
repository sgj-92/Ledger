// Choose key tasks: up to three of today's Actions. Done records the decision whatever the
// count (morningPrime.keysReviewedAt) — none is a valid answer.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useStore } from '../data/store';
import { Button, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { KEY_TASK_MAX, todayActions } from '../core/actions';
import { Loading } from '../ui/Gate';

export default function Keys() {
  const { loaded } = useStore();
  return loaded ? <Picker /> : <Loading />;
}

function Picker() {
  const { actions, plan, today, editAction, patchPrime } = useStore();
  const open = useMemo(() => todayActions(actions, today, plan).open.filter((c) => c.sourceType !== 'prime'), [actions, today, plan]);
  const [pick, setPick] = useState<string[]>(() => open.filter((c) => c.isKeyTask).map((c) => c.id));
  const [busy, setBusy] = useState(false);

  function flip(id: string) {
    setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= KEY_TASK_MAX ? p : [...p, id]));
  }

  async function done() {
    setBusy(true);
    try {
      for (const c of open) {
        const on = pick.includes(c.id);
        if (on !== !!c.isKeyTask) await editAction(c, { isKeyTask: on });
      }
      await patchPrime({ keysReviewedAt: new Date().toISOString() });
      router.back();
    } finally { setBusy(false); }
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Key tasks" sub={'Up to three that make today count. ' + pick.length + ' of ' + KEY_TASK_MAX + ' chosen.'} onClose={() => router.back()} />
      {!open.length ? <Text style={T.sub}>No open Actions today. Done records that there are none.</Text> : null}
      {open.map((c) => {
        const on = pick.includes(c.id);
        const full = !on && pick.length >= KEY_TASK_MAX;
        return (
          <Pressable
            key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: full }} disabled={full}
            onPress={() => flip(c.id)} style={({ pressed }) => [s.row, on && s.rowOn, full && { opacity: 0.45 }, pressed && { opacity: 0.7 }]}
          >
            <Text style={{ color: on ? C.gold : C.text3, fontSize: 18 }}>{on ? '★' : '☆'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={T.body}>{c.title}</Text>
              {c.why ? <Text style={T.why} numberOfLines={1}>{c.why}</Text> : null}
            </View>
          </Pressable>
        );
      })}
      <Button title="Done" onPress={done} disabled={busy} style={{ marginTop: S[6] }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, padding: S[3], borderRadius: R.md, backgroundColor: C.surface2, marginBottom: S[2], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  rowOn: { borderColor: C.gold2, backgroundColor: C.goldSoft },
});
