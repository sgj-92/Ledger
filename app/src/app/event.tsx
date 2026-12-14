// A calendar event, read only: what, when, which calendar, where, and a way to the event in
// its own calendar. Events are changed in Google or Outlook, never here (docs/CALENDAR.md).
import React from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { calSrcName, calWhen } from '../core/flow';
import { longDayLabel } from '../core/dates';
import { Button, SheetHead } from '../ui/parts';
import { C, S, T } from '../ui/theme';

export default function EventSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { events, today } = useStore();
  const e = events.find((x) => x.id === String(id)) || null;
  if (!e) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Event" onClose={() => router.back()} />
        <Text style={T.sub}>This event isn’t on today’s calendar any more.</Text>
      </View>
    );
  }
  const rows: [string, string][] = [
    ['When', longDayLabel(today) + ' · ' + calWhen(e)],
    ['Calendar', [e.cal, calSrcName(e.src)].filter(Boolean).join(' · ')],
  ];
  if (e.location) rows.push(['Where', e.location]);
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title={e.title} onClose={() => router.back()} />
      {rows.map(([k, v]) => (
        <View key={k} style={s.kv}>
          <Text style={[T.label, { width: 92 }]}>{k}</Text>
          <Text style={[T.body, { flex: 1 }]} selectable>{v}</Text>
        </View>
      ))}
      <Text style={[T.meta, { marginTop: S[5] }]}>{'From your calendar. Change it in ' + calSrcName(e.src) + '.'}</Text>
      {e.link ? (
        <Button title={'Open in ' + calSrcName(e.src)} kind="quiet" onPress={() => { Linking.openURL(e.link as string).catch(() => {}); }} style={{ marginTop: S[5] }} />
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  kv: { flexDirection: 'row', alignItems: 'baseline', paddingVertical: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
