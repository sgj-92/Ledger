// Minimum day on Today (core/minimum.ts): the run of days showed up, the Minimum day switch (on opens
// "What will you commit to today?"), and
// the fold that keeps the rest of the day out of the way on a minimum day, untouched.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useMinimumDay, useShowedUp } from '../data/minimum';
import { useStore } from '../data/store';
import { C, S, T } from './theme';

// Today's Minimum day line: the Showed up line, and when it's on, that it is. The switch itself is
// in Today's ⋯ menu (Shaun, 2026-12-21: the top of Today took too much room), through
// useMinimumToggle.
export function MinimumBar() {
  const md = useMinimumDay();
  const su = useShowedUp();
  if (!su.line && !md.on) return null;
  return (
    <View style={st.wrap}>
      {su.line ? (
        <Text style={[T.meta, st.line, su.r && su.r.metToday && { color: C.gold }]} accessibilityLiveRegion="polite">{su.line}</Text>
      ) : null}
      {md.on ? <Text style={T.meta}>Minimum day · just the minimum. The rest is folded away, untouched.</Text> : null}
    </View>
  );
}

// the switch, as the menu item works it: on asks for today's minimum first (the step commits);
// off folds nothing away any more
export function useMinimumToggle(): { on: boolean; flip: () => void } {
  const { say } = useStore();
  const md = useMinimumDay();
  return {
    on: md.on,
    flip: () => {
      if (!md.on) router.push('/minimum?by=today');
      else md.off('today').catch(() => say('Couldn’t save that. Try again.'));
    },
  };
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
  fold: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  chev: { color: C.text3, fontSize: 18, lineHeight: 20, width: 14, textAlign: 'center' },
});
