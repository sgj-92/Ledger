// Today's utilities, after the day's work (index.html's Day notes row and Quick log), and its
// last line (the share row): what's shared with Abi, "Share snapshot →" and "Share with Claude".
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { ShareState, watchSharing } from '../data/share';
import { dayNotesOf, dayNotesRow } from '../core/dayNotes';
import { startsOnOf, weekStart } from '../core/me';
import { shareLiveLine, shareMemberOf } from '../core/share';
import { SectionHead } from './parts';
import { C, S, T } from './theme';

export function DayUtils() {
  const { plan, today } = useStore();
  const row = dayNotesRow(dayNotesOf(plan));
  return (
    <View style={{ marginTop: S[6] }}>
      <SectionHead label="Day notes" />
      <Pressable
        accessibilityRole="button" accessibilityLabel={row.empty ? 'Add a day note' : 'Day notes: ' + row.preview}
        onPress={() => router.push({ pathname: '/day-notes', params: { date: today } })}
        style={({ pressed }) => [s.line, pressed && { opacity: 0.6 }]}
      >
        <Text style={[T.body, { flex: 1 }, row.empty && { color: C.text3 }]} numberOfLines={1}>{row.preview}</Text>
        {row.count ? <Text style={T.meta}>{row.count}</Text> : null}
        <Text style={s.chev}>›</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button" accessibilityLabel="Quick log"
        onPress={() => router.push({ pathname: '/quick-log', params: { date: today } })}
        style={({ pressed }) => [s.line, pressed && { opacity: 0.6 }]}
      >
        <Text style={[T.body, { flex: 1, fontWeight: '600' }]}>Quick log</Text>
        <Text style={T.meta}>Weight, steps, training, food…</Text>
        <Text style={s.chev}>›</Text>
      </Pressable>
    </View>
  );
}

export function ShareFoot() {
  const { today, user, gate, presets } = useStore();
  const so = startsOnOf(presets as never);
  const [sharing, setSharing] = useState<ShareState | null>(null);
  const uid = gate === 'ready' && user ? user.uid : null;
  useEffect(() => (uid ? watchSharing(uid, setSharing) : undefined), [uid]);
  const member = sharing ? shareMemberOf(sharing.members) : null;
  const live = sharing ? shareLiveLine(member, sharing.snaps, today, weekStart(today, so), today) : null;
  const open = (params: Record<string, string>) => router.push({ pathname: '/share-day', params: { date: today, ...params } });

  return (
    <View style={{ marginTop: S[6], alignItems: 'center' }}>
      {live ? (
        <Pressable accessibilityRole="button" onPress={() => open({ mode: 'partner', period: live.period })} hitSlop={8} style={({ pressed }) => [s.live, pressed && { opacity: 0.6 }]}>
          <View style={[s.dot, live.paused && { backgroundColor: C.text3 }]} />
          <Text style={T.meta}>{live.text}</Text>
        </Pressable>
      ) : null}
      <View style={s.row}>
        {member ? (
          <Pressable accessibilityRole="button" onPress={() => open({ mode: 'partner' })} hitSlop={8}>
            <Text style={s.link}>Share snapshot →</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => open({ mode: 'claude' })} hitSlop={8}>
          <Text style={s.link}>Share with Claude</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 46, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  chev: { color: C.text3, fontSize: 18 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: S[3] },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.gold },
  row: { flexDirection: 'row', gap: S[6], justifyContent: 'center' },
  link: { color: C.gold, fontSize: 14, fontWeight: '600' },
});
