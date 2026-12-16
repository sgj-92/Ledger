// A calendar event, read only: what, when, which calendar, where, and a way to the event in
// its own calendar. Events are changed in Google or Outlook, never here (docs/CALENDAR.md).
// Hide from Flow takes this day's occurrence out of Flow and Plan (core/hiddenEvents.ts);
// a hidden one says so here, with Show in Flow. Mark done ticks this day's occurrence off in
// Ledger only (core/doneEvents.ts); nothing changes in the calendar itself.
import React from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { calSrcName, calWhen } from '../core/flow';
import { calEventHidden, calHiddenNext } from '../core/hiddenEvents';
import { calDoneNext, calEventDone } from '../core/doneEvents';
import { longDayLabel } from '../core/dates';
import { Button, SheetHead } from '../ui/parts';
import { C, S, T } from '../ui/theme';

export default function EventSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { events, today, plan, savePlanField, say } = useStore();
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
  const hidden = calEventHidden(e, plan);
  const ev = e;
  const done = calEventDone(e, plan);
  function setDone(next: boolean) {
    savePlanField('doneEvents', calDoneNext(plan, ev.id, next))
      .then(() => { router.back(); say(next ? 'Marked done' : 'Marked not done'); })
      .catch(() => say('Couldn’t save that. Try again.'));
  }
  function setHidden(hide: boolean) {
    savePlanField('hiddenEvents', calHiddenNext(plan, ev.id, hide))
      .then(() => { router.back(); say(hide ? 'Hidden from Flow' : 'Back in Flow'); })
      .catch(() => say('Couldn’t save that. Try again.'));
  }
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title={e.title} onClose={() => router.back()} />
      {rows.map(([k, v]) => (
        <View key={k} style={s.kv}>
          <Text style={[T.label, { width: 92 }]}>{k}</Text>
          <Text style={[T.body, { flex: 1 }]} selectable>{v}</Text>
        </View>
      ))}
      {hidden ? <Text style={[T.sub, { marginTop: S[5] }]}>Hidden from Flow today. It’s still in your calendar.</Text> : null}
      {done && !hidden ? <Text style={[T.sub, { marginTop: S[5] }]}>Done today, in Ledger. Your calendar isn’t changed.</Text> : null}
      <Text style={[T.meta, { marginTop: S[5] }]}>{'From your calendar. Change it in ' + calSrcName(e.src) + '.'}</Text>
      {e.link ? (
        <Button title={'Open in ' + calSrcName(e.src)} kind="quiet" onPress={() => { Linking.openURL(e.link as string).catch(() => {}); }} style={{ marginTop: S[5] }} />
      ) : null}
      {e.id && !e.allDay && !hidden ? (
        <Button title={done ? 'Mark not done' : 'Mark done'} kind="quiet" onPress={() => setDone(!done)} style={{ marginTop: S[3] }} />
      ) : null}
      {e.id ? (
        <Button title={hidden ? 'Show in Flow' : 'Hide from Flow'} kind="quiet" onPress={() => setHidden(!hidden)} style={{ marginTop: S[3] }} />
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  kv: { flexDirection: 'row', alignItems: 'baseline', paddingVertical: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
