// Quick log (index.html openQuickLogSheet): Today's tiles in a sheet, for any day. Each opens
// the form that records it; nothing is written here.
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { QUICK_LOG, quickLogRoute } from '../core/quickLog';
import { TYPE_COLOR } from '../core/me';
import { shortDayLabel } from '../core/challenges';
import { SheetHead } from '../ui/parts';
import { C, R, S } from '../ui/theme';

const LIFE_COLOR = '#c3a355';

export default function QuickLog() {
  const p = useLocalSearchParams<{ date?: string }>();
  const { today } = useStore();
  const date = p.date ? String(p.date) : today;
  // the form replaces this sheet, as the web's does
  const open = (type: string) => router.replace(quickLogRoute(type, date, today) as never);

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Quick log" sub={date === today ? 'Today' : shortDayLabel(date)} onClose={() => router.back()} />
      <View style={s.grid}>
        {QUICK_LOG.map((t) => { const col = t.type === 'life' ? LIFE_COLOR : TYPE_COLOR[t.type] || C.gold; return (
          <Pressable
            key={t.type} accessibilityRole="button" accessibilityLabel={'Log ' + t.label}
            onPress={() => open(t.type)}
            style={({ pressed }) => [s.tile, t.wide && s.wide, pressed && { opacity: 0.7 }]}
          >
            <View style={[s.mark, { backgroundColor: col + '33', borderColor: col }]}>
              <View style={[s.dot, { backgroundColor: col }]} />
            </View>
            <Text style={s.label}>{t.label}</Text>
          </Pressable>
        ); })}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S[3], marginTop: S[5] },
  tile: { width: '48%', flexGrow: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: S[3], backgroundColor: C.surface2, borderRadius: R.md, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  wide: { width: '100%' },
  mark: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  label: { color: C.text, fontSize: 16, fontWeight: '600' },
});
