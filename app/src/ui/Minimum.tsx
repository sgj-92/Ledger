// Minimum day on Today (core/minimum.ts): the run of days showed up, the Minimum day switch (on opens
// "What will you commit to today?"), and
// the fold that keeps the rest of the day out of the way on a minimum day, untouched.
import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useMinimumDay, useShowedUp } from '../data/minimum';
import { useStore } from '../data/store';
import { C, S, T } from './theme';

export function MinimumBar() {
  const { say } = useStore();
  const md = useMinimumDay();
  const su = useShowedUp();
  // on asks for today's minimum first (the step commits); off folds nothing away any more
  const flip = (v: boolean) => {
    if (v) router.push('/minimum?by=today');
    else md.off('today').catch(() => say('Couldn’t save that. Try again.'));
  };
  return (
    <View style={st.wrap}>
      {su.line ? (
        <Text style={[T.meta, st.line, su.r && su.r.metToday && { color: C.gold }]} accessibilityLiveRegion="polite">{su.line}</Text>
      ) : null}
      <View style={st.row}>
        <View style={{ flex: 1 }}>
          <Text style={[T.body, { fontSize: 15 }]}>Minimum day</Text>
          {md.on ? <Text style={T.meta}>Just the minimum. The rest is folded away, untouched.</Text> : null}
        </View>
        <Switch value={md.on} onValueChange={flip} accessibilityLabel="Minimum day" trackColor={{ true: C.gold2, false: C.surface3 }} thumbColor={md.on ? C.gold : undefined} />
      </View>
    </View>
  );
}

const actionsLabel = (n: number) => n + (n === 1 ? ' Action' : ' Actions');

export function EverythingElse({ count, open, onToggle, children }: { count: number; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: S[5] }}>
      <Pressable
        accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={'Everything else' + (count ? ', ' + actionsLabel(count) : '')}
        onPress={onToggle} style={({ pressed }) => [st.fold, pressed && { opacity: 0.7 }]}
      >
        <Text style={[T.label, { flex: 1 }]}>Everything else</Text>
        {count ? <Text style={T.meta}>{actionsLabel(count)}</Text> : null}
        <Text style={[st.chev, { transform: [{ rotate: open ? '90deg' : '0deg' }] }]}>›</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { marginTop: S[3] },
  line: { marginBottom: S[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48 },
  fold: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  chev: { color: C.text3, fontSize: 18, lineHeight: 20, width: 14, textAlign: 'center' },
});
