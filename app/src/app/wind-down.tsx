// Evening Wind-down (index.html renderWindDown): Morning Prime's evening sibling, a step quieter.
// Review today (the one review screen, Catch-up for today) and Plan tomorrow (the Day Plan for
// tomorrow) come first and are done by their records; then the routine's own items, ticked here
// and kept on today's day record. Whatever isn't finished tonight, Catch-up picks up tomorrow.
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { useWindDown } from '../data/windDown';
import { SheetHead, Tick } from '../ui/parts';
import { C, S, T } from '../ui/theme';
import { addDays } from '../core/dates';
import { hourLabel, windDownHour, windDownNote, windDownValue, WdCheck } from '../core/windDown';

export default function WindDown() {
  const { today, presets, say } = useStore();
  const { st, ready, tick } = useWindDown();

  function openCheck(c: WdCheck) {
    if (c.id === 'wd-check-review') router.push({ pathname: '/catch-up', params: { date: today } });
    else router.push({ pathname: '/plan-day', params: { date: addDays(today, 1) } });
  }
  const onTick = (id: string, label: string, on: boolean) => {
    tick(id, on).catch(() => say('Couldn’t save that. Try again.'));
    if (on) say('Done · ' + label);
  };

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Evening Wind-down" sub={ready ? windDownValue(st) : ' '} onClose={() => router.back()} />

      {st.checks.map((c) => (
        <View key={c.id} style={s.row}>
          <View style={[s.mark, c.done && s.markOn]}>
            <Text style={{ color: c.done ? C.ink : C.text3, fontSize: 12 }}>{c.done ? '✓' : '•'}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={c.label + ', ' + c.value} onPress={() => openCheck(c)} style={({ pressed }) => [s.rowMain, pressed && { opacity: 0.6 }]}>
            <Text style={[T.body, c.done && { color: C.text2 }]}>{c.label}</Text>
            <Text style={T.meta}>{c.value}</Text>
          </Pressable>
          <Text style={s.chev}>›</Text>
        </View>
      ))}

      {st.items.map((x) => (
        <View key={x.item.id} style={s.row}>
          <Tick done={x.done} onPress={() => onTick(x.item.id, x.item.label, !x.done)} label={(x.done ? 'Undo ' : 'Complete ') + x.item.label} />
          <View style={s.rowMain}>
            <Text style={[T.body, x.done && { color: C.text2 }]}>{x.item.label}</Text>
          </View>
        </View>
      ))}

      {ready ? <Text style={[T.sub, { marginTop: S[5] }]}>{windDownNote(st)}</Text> : null}
      <Text style={[T.meta, { marginTop: S[4] }]}>
        {'Leans forward on Today from ' + hourLabel(windDownHour(presets)) + '. Change it, and the routine, in Settings.'}
      </Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowMain: { flex: 1, paddingVertical: S[3] },
  mark: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.4, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  markOn: { backgroundColor: C.gold, borderColor: C.gold },
  chev: { color: C.text3, fontSize: 20 },
});
