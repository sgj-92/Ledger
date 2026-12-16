// Evening Wind-down on Today (index.html renderWindDown and Flow's "Evening Wind-down ready"):
// in Overview, the day's last ritual closes the page, quiet until the hour it is set for, then
// leaning forward; in Flow, one line once it is ready. Each opens the Wind-down sheet.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { useWindDown } from '../data/windDown';
import { C, R, S, T } from './theme';
import { windDownDue, windDownReady, windDownValue } from '../core/windDown';

export function WindDownCard({ flow, now }: { flow?: boolean; now: number }) {
  const { presets } = useStore();
  const { st, ready } = useWindDown();
  if (!ready || !st.total) return null;
  const at = new Date(now);
  if (flow) {
    if (!windDownReady(st, presets, at)) return null;
    return (
      <Pressable accessibilityRole="button" onPress={() => router.push('/wind-down')} style={({ pressed }) => [s.flowBtn, pressed && { opacity: 0.7 }]}>
        <Text style={s.flowT}>Evening Wind-down ready →</Text>
      </Pressable>
    );
  }
  const done = !!st.completedAt;
  const due = !done && windDownDue(presets, at);
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={'Evening Wind-down, ' + windDownValue(st)}
      onPress={() => router.push('/wind-down')}
      style={({ pressed }) => [s.card, due && s.due, pressed && { opacity: 0.8 }]}
    >
      <View style={[s.mark, done && { backgroundColor: C.gold, borderColor: C.gold }]}>
        <Text style={{ color: done ? C.ink : C.text2, fontSize: 14 }}>{done ? '✓' : '☾'}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[T.body, { fontWeight: '600' }, !due && !done && { color: C.text2 }]}>Evening Wind-down</Text>
        <Text style={T.meta}>{windDownValue(st)}</Text>
      </View>
      <Text style={{ color: C.text3, fontSize: 20 }}>›</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: S[3], marginTop: S[5], padding: S[4], borderRadius: R.lg,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, backgroundColor: 'transparent',
  },
  due: { backgroundColor: C.surface, borderColor: C.gold2 },
  mark: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.4, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  flowBtn: { marginTop: S[4], minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  flowT: { color: C.gold, fontSize: 15, fontWeight: '600' },
});
