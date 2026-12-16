// The bottom of Flow: the day's calendar events hidden from it (core/hiddenEvents.ts), folded
// until opened; each opens its sheet, which can put it back.
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { CalEvent, calWhen } from '../core/flow';
import { C, S, T } from './theme';

export function HiddenEvents({ events }: { events: CalEvent[] }) {
  const [open, setOpen] = useState(false);
  if (!events.length) return null;
  return (
    <View style={{ marginTop: S[6] }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={s.head} hitSlop={6}>
        <Text style={T.label}>{'Hidden events · ' + events.length}</Text>
        <View style={s.rule} />
        <Text style={{ color: C.text3, fontSize: 16 }}>{open ? '⌃' : '›'}</Text>
      </Pressable>
      {open ? events.map((e) => (
        <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={e.title + ', ' + calWhen(e) + ', hidden'}
          onPress={() => router.push({ pathname: '/event', params: { id: e.id } })} style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
          <Text style={[T.meta, s.when]}>{e.allDay ? 'All day' : e.start}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[T.body, { color: C.text2 }]} numberOfLines={2}>{e.title}</Text>
            {e.cal ? <Text style={T.meta}>{e.cal}</Text> : null}
          </View>
        </Pressable>
      )) : null}
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 44 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: C.line },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: S[3], minHeight: 48, paddingVertical: S[2], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  when: { width: 56, paddingTop: 2 },
});
