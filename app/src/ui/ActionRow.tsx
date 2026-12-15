// An Action's row, as on Today (and the S&J tab): the tick, the title, the why, a meta line, the
// category dot. `sj` is the row's "Acme Ltd · with Kaz" (core/sj.ts sjBits). With `full`, the
// meta line also leads with the state ("Waiting on Tom") and ends with the age, and a day label
// sits on the right when it isn't today's, as on the web's S&J rows.
import React, { useCallback, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useOpenAction } from './openAction';
import { Tick } from './parts';
import { C, R, S, T } from './theme';
import { actionAgeLabel, actionStateLabel, categoryOf } from '../core/actions';
import { fmtDuration, relativeDayLabel, timeRangeLabel } from '../core/dates';
import type { Action } from '../core/types';
import { useStore } from '../data/store';

export function ActionRow({ c, seq, onTick, focused, sj, full, today }: {
  c: Action; seq?: number; onTick: (c: Action) => void; focused?: boolean; sj?: string; full?: boolean; today?: string;
}) {
  const openAction = useOpenAction();
  const done = c.status === 'completed';
  const cat = categoryOf(c.category);
  const time = c.time ? (full && c.durationMin ? timeRangeLabel(String(c.time), Number(c.durationMin)) : String(c.time) + (c.durationMin ? ' · ' + fmtDuration(Number(c.durationMin)) : '')) : '';
  const meta = full
    ? [!done ? actionStateLabel(c) : '', time, sj || '', today ? actionAgeLabel(c, today) : ''].filter(Boolean).join(' · ')
    : [c.isKeyTask ? '★ Key task' : '', time, cat ? cat.label : '', sj || ''].filter(Boolean).join(' · ');
  const day = full && today && c.date && c.date !== today ? relativeDayLabel(c.date, today) : '';
  return (
    <View style={[s.row, focused && { borderColor: C.gold2 }]}>
      <View style={{ paddingTop: 11 }}>
        <Tick done={done} onPress={() => onTick(c)} label={(done ? 'Reopen ' : 'Complete ') + c.title} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens the Action"
        onPress={() => openAction(c)}
        style={({ pressed }) => [{ flex: 1, paddingVertical: S[3] }, pressed && { opacity: 0.6 }]}
      >
        <Text style={[T.body, done && s.doneText]} numberOfLines={3}>{(seq ? seq + '. ' : '') + (full && c.isKeyTask ? '★ ' : '') + c.title}</Text>
        {c.why && !done ? <Text style={[T.why, { marginTop: 3 }]} numberOfLines={2}>{c.why}</Text> : null}
        {meta ? <Text style={[T.meta, { marginTop: 4 }]} numberOfLines={2}>{meta}</Text> : null}
      </Pressable>
      {day ? <Text style={[T.meta, s.day]}>{day}</Text> : null}
      {cat ? <View style={[s.dot, { backgroundColor: cat.color }]} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'flex-start', gap: S[3], backgroundColor: C.surface, borderRadius: R.md,
    paddingLeft: S[4], paddingRight: S[4], marginBottom: S[2], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line,
  },
  doneText: { color: C.text3, textDecorationLine: 'line-through' },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 20 },
  day: { marginTop: 15, maxWidth: 90, textAlign: 'right' },
});

// a tick that says so, with Undo (the store's Toast), toggling the Action as it then stands
export function useTick(): (c: Action) => void {
  const { toggle, say, findAction } = useStore();
  // Undo runs later, so it looks the Action up as it is then, not as it was at the tick
  const find = useRef(findAction);
  find.current = findAction;
  return useCallback((c: Action) => {
    const wasDone = c.status === 'completed';
    toggle(c).catch(() => say('Couldn’t save that. Try again.'));
    say((wasDone ? 'Reopened · ' : 'Done · ') + c.title, () => {
      const a = find.current(c.id);
      if (a && (a.status === 'completed') !== wasDone) toggle(a);
    });
  }, [toggle, say]);
}
