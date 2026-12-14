// The Backlog: unfinished Actions from earlier days, oldest first. Bring one to today (the
// one record moves; nothing is copied), tick it off, or open it. What you tick or move stays
// in its place until the sheet closes, as in Ledger, so the list never jumps under you.
import React, { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { actionAgeLabel, actionOriginalDate, actionStateLabel, categoryOf, completesInLedger } from '../core/actions';
import { Action } from '../core/types';
import { relativeDayLabel } from '../core/dates';
import { openInLedger } from '../data/links';
import { SheetHead, Tick, Toast, ToastMsg } from '../ui/parts';
import { Loading } from '../ui/Gate';
import { C, R, S, T } from '../ui/theme';

export default function BacklogSheet() {
  const { loaded } = useStore();
  return loaded ? <List /> : <Loading />;
}

function List() {
  const { backlog, findAction, toggle, moveTo, today } = useStore();
  // the rows as they were when the sheet opened, plus any that arrive while it's open
  const ids = useRef<string[]>(backlog.map((c) => c.id));
  backlog.forEach((c) => { if (!ids.current.includes(c.id)) ids.current.push(c.id); });
  const snap = useRef<Record<string, Action>>({});
  backlog.forEach((c) => { snap.current[c.id] = c; });
  // what was just done here shows at once, before the record confirms it
  const local = useRef<Record<string, Partial<Action>>>({});
  const [, bump] = useState(0);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const fail = () => setToast({ text: 'Couldn’t save that. Try again.', key: Date.now() });

  const current = useCallback((id: string): Action | null => {
    const c = findAction(id) || snap.current[id] || null;
    return c ? { ...c, ...local.current[id] } : null;
  }, [findAction]);

  function onTick(c: Action) {
    const ledger = completesInLedger(c);
    if (ledger) {
      Alert.alert('Finish in Ledger', ledger, [{ text: 'Not now', style: 'cancel' }, { text: 'Open Ledger', onPress: () => openInLedger({ openAction: c.id }) }]);
      return;
    }
    const wasDone = c.status === 'completed';
    snap.current[c.id] = c;
    local.current[c.id] = { ...local.current[c.id], status: wasDone ? 'planned' : 'completed' };   // stays, done, in its place
    bump((n) => n + 1);
    toggle(c).catch(fail);
    if (!wasDone) {
      setToast({
        text: 'Done · ' + c.title,
        undo: () => { const a = current(c.id); if (a && a.status === 'completed') onTick(a); },
        key: Date.now(),
      });
    }
  }

  function toToday(c: Action) {
    snap.current[c.id] = c;
    local.current[c.id] = { ...local.current[c.id], date: today };
    bump((n) => n + 1);
    moveTo(c, today).catch(fail);
    setToast({ text: 'On today · ' + c.title, key: Date.now() });
  }

  const rows = ids.current.map(current).filter((c): c is Action => !!c);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead
          title="Backlog"
          sub={rows.length ? 'Unfinished from earlier days. Bring one to today, tick it off, or open it.' : undefined}
          onClose={() => router.back()}
        />
        {!rows.length ? (
          <View style={s.empty}><Text style={T.sub}>Nothing waiting from earlier days.</Text></View>
        ) : null}
        {rows.map((c) => <Row key={c.id} c={c} today={today} onTick={onTick} onToday={toToday} />)}
      </ScrollView>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </View>
  );
}

function Row({ c, today, onTick, onToday }: { c: Action; today: string; onTick: (c: Action) => void; onToday: (c: Action) => void }) {
  const done = c.status === 'completed';
  const moved = c.date >= today;
  const cat = categoryOf(c.category);
  const age = actionAgeLabel(c, today);
  const orig = actionOriginalDate(c);
  const meta = [cat ? cat.label : '', moved ? 'On today' : actionStateLabel(c), age || (orig ? 'From ' + relativeDayLabel(orig, today) : '')]
    .filter(Boolean).join(' · ');
  return (
    <View style={[s.row, (done || moved) && { opacity: 0.7 }]}>
      <View style={{ paddingTop: 11 }}>
        <Tick done={done} onPress={() => onTick(c)} label={(done ? 'Reopen ' : 'Complete ') + c.title} />
      </View>
      <Pressable
        accessibilityRole="button" accessibilityHint="Opens the Action"
        onPress={() => router.push({ pathname: '/action/[id]', params: { id: c.id } })}
        style={({ pressed }) => [{ flex: 1, paddingVertical: S[3] }, pressed && { opacity: 0.6 }]}
      >
        <Text style={[T.body, done && s.doneText]} numberOfLines={3}>{c.title}</Text>
        {meta ? <Text style={[T.meta, { marginTop: 4 }]} numberOfLines={2}>{meta}</Text> : null}
      </Pressable>
      {!done && !moved ? (
        <Pressable
          accessibilityRole="button" accessibilityLabel={'Add to today: ' + c.title}
          onPress={() => onToday(c)} hitSlop={6}
          style={({ pressed }) => [s.todayBtn, pressed && { opacity: 0.7 }]}
        >
          <Text style={s.todayText}>Today</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  empty: { backgroundColor: C.surface2, borderRadius: R.md, padding: S[5], alignItems: 'center' },
  row: {
    flexDirection: 'row', alignItems: 'flex-start', gap: S[3], backgroundColor: C.surface2, borderRadius: R.md,
    paddingHorizontal: S[4], marginBottom: S[2], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line,
  },
  doneText: { color: C.text3, textDecorationLine: 'line-through' },
  todayBtn: { alignSelf: 'center', minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.goldSoft, borderWidth: StyleSheet.hairlineWidth, borderColor: C.gold2, alignItems: 'center', justifyContent: 'center' },
  todayText: { color: C.gold, fontWeight: '600', fontSize: 14 },
});
