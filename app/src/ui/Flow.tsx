// Today's Flow: the day on a line. Actions and training in the day's order, the calendar's
// events in their places (read only), the focus block's band, free time and where now is.
// The rules are in core/flow.ts (a port of index.html's renderFlow); this only draws them.
import { useOpenAction } from './openAction';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Action } from '../core/types';
import { categoryOf } from '../core/actions';
import { calWhen, Flow, FlowRow } from '../core/flow';
import { fmtDuration, timeRangeLabel } from '../core/dates';
import { openInLedger } from '../data/links';
import { SectionHead, Tick } from './parts';
import { C, R, S, T } from './theme';

const TRAINING_COLOR = '#7aa561';

export function FlowView({ flow, intention, actions, focusId, onTick }: {
  flow: Flow; intention: string; actions: Action[]; focusId: string | null; onTick: (c: Action) => void;
}) {
  const timedEvents = flow.rows.some((r) => r.kind === 'event');
  return (
    <View>
      <SectionHead label="Today’s flow" value={flow.total ? flow.done + ' of ' + flow.total + ' done' : ''} />
      {intention ? <Text style={[T.why, { fontSize: 16, marginBottom: S[3] }]}>{'“' + intention + '”'}</Text> : null}
      {flow.allDay.length ? (
        <View style={s.allDay} accessibilityLabel="All day">
          {flow.allDay.map((e) => (
            <Pressable
              key={e.id + e.title} accessibilityRole="button" accessibilityLabel={'All day: ' + e.title}
              onPress={() => router.push({ pathname: '/event', params: { id: e.id } })}
              style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}
            >
              <View style={[s.chipDot, { backgroundColor: e.color || C.text3 }]} />
              <Text style={s.chipText} numberOfLines={1}>{e.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {flow.total || timedEvents ? (
        <View>{flow.rows.map((r) => <Row key={r.key} r={r} actions={actions} focusId={focusId} onTick={onTick} />)}</View>
      ) : (
        <View style={s.empty}>
          <Text style={T.sub}>Nothing in the day yet.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/add')} hitSlop={8}>
            <Text style={{ color: C.gold, fontWeight: '600', marginTop: S[2] }}>Add an Action</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Row({ r, actions, focusId, onTick }: { r: FlowRow; actions: Action[]; focusId: string | null; onTick: (c: Action) => void }) {
  const openAction = useOpenAction();
  if (r.kind === 'now') {
    return (
      <View style={s.line} accessibilityLabel={'Now, ' + r.time}>
        <Text style={[s.time, { color: C.gold }]}>{r.time}</Text>
        <View style={s.rail}><View style={s.nowDot} /></View>
        <View style={s.nowLine} />
      </View>
    );
  }
  if (r.kind === 'gap') {
    return (
      <View style={s.line}>
        <Text style={s.time} />
        <View style={s.rail}><View style={s.railLine} /></View>
        <Text style={[T.meta, { fontStyle: 'italic', paddingVertical: S[2] }]}>{fmtDuration(r.minutes) + ' free'}</Text>
      </View>
    );
  }
  if (r.kind === 'block') {
    const a = r.actionId ? actions.find((c) => c.id === r.actionId) : null;
    return (
      <View style={s.line}>
        <Text style={s.time}>{r.time}</Text>
        <View style={s.rail}><View style={[s.railLine, { backgroundColor: C.gold2 }]} /></View>
        <Pressable
          accessibilityRole="button" accessibilityLabel={'Focus block, ' + timeRangeLabel(r.time, r.dur)}
          onPress={() => router.push('/focus-block')}
          style={({ pressed }) => [s.band, pressed && { opacity: 0.8 }]}
        >
          <Text style={[T.label, { color: C.gold }]}>{'Focus block · ' + fmtDuration(r.dur)}</Text>
          <Text style={[T.body, { marginTop: 4 }]} numberOfLines={2}>{a ? a.title : 'Deep work, nothing else'}</Text>
        </Pressable>
      </View>
    );
  }
  if (r.kind === 'event') {
    const e = r.e;
    return (
      <View style={s.line}>
        <Text style={s.time}>{e.cont ? '' : e.start}</Text>
        <View style={s.rail}><View style={[s.evMark, { backgroundColor: e.color || C.text3 }]} /></View>
        <Pressable
          accessibilityRole="button" accessibilityLabel={e.title + ', ' + calWhen(e) + ', from your calendar'}
          onPress={() => router.push({ pathname: '/event', params: { id: e.id } })}
          style={({ pressed }) => [s.evBody, pressed && { opacity: 0.6 }]}
        >
          <Text style={[T.body, { color: C.text2 }]} numberOfLines={2}>{e.title}</Text>
          <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>{[calWhen(e), e.location].filter(Boolean).join(' · ')}</Text>
        </Pressable>
      </View>
    );
  }
  // an Action or training
  const isAction = r.kind === 'action';
  const color = isAction ? (categoryOf(r.c.category)?.color || C.gold) : TRAINING_COLOR;
  const title = isAction ? r.c.title : r.title;
  const meta = [r.time && r.dur ? timeRangeLabel(r.time, r.dur) : r.dur ? fmtDuration(r.dur) : '',
    isAction ? (categoryOf(r.c.category)?.label || '') : 'Training'].filter(Boolean).join(' · ');
  const isFocus = isAction && focusId === r.c.id;
  const open = () => (isAction ? openAction(r.c) : openInLedger({ mode: 'flow' }));
  return (
    <View style={s.line}>
      <Text style={s.time}>{r.time || ''}</Text>
      <View style={s.rail}>
        <View style={[s.capsule, { borderColor: color }, r.done && { backgroundColor: color }, r.time && r.dur ? { height: Math.round(Math.min(72, Math.max(26, 26 + (r.dur - 15) * 0.5))) } : null]} />
      </View>
      <Pressable
        accessibilityRole="button" accessibilityHint={isAction ? 'Opens the Action' : 'Opens Ledger to log it'}
        onPress={open} style={({ pressed }) => [s.body, isFocus && s.focusBody, pressed && { opacity: 0.6 }]}
      >
        {isFocus ? <Text style={[T.label, { color: C.gold, marginBottom: 2 }]}>Now</Text> : null}
        <Text style={[T.body, r.done && s.doneText]} numberOfLines={3}>{(isAction && r.c.isKeyTask ? '★ ' : '') + title}</Text>
        {meta ? <Text style={[T.meta, { marginTop: 3 }]} numberOfLines={1}>{meta}</Text> : null}
      </Pressable>
      <View style={{ paddingTop: 10 }}>
        {isAction
          ? <Tick done={r.done} onPress={() => onTick(r.c)} label={(r.done ? 'Reopen ' : 'Complete ') + title} />
          : <Tick done={r.done} onPress={() => openInLedger({ mode: 'flow' })} label={(r.done ? 'Logged: ' : 'Log ') + title + ' in Ledger'} />}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'stretch', minHeight: 30 },
  time: { width: 46, fontSize: 13, color: C.text3, paddingTop: 13, fontVariant: ['tabular-nums'] },
  rail: { width: 22, alignItems: 'center', paddingTop: 10 },
  railLine: { width: StyleSheet.hairlineWidth * 2, flex: 1, backgroundColor: C.line2, marginTop: -10 },
  capsule: { width: 12, height: 26, borderRadius: 6, borderWidth: 1.6 },
  evMark: { width: 4, height: 26, borderRadius: 2, opacity: 0.85 },
  nowDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.gold, marginTop: 4 },
  nowLine: { flex: 1, height: 1.5, backgroundColor: C.gold, marginTop: 18, opacity: 0.8 },
  body: { flex: 1, paddingVertical: S[3], paddingHorizontal: S[2], borderRadius: R.sm },
  focusBody: { backgroundColor: C.surface3 },
  evBody: { flex: 1, paddingVertical: S[3], paddingHorizontal: S[2] },
  band: { flex: 1, backgroundColor: C.goldSoft, borderRadius: R.md, padding: S[3], marginVertical: S[1], borderWidth: StyleSheet.hairlineWidth, borderColor: C.gold2 },
  doneText: { color: C.text3, textDecorationLine: 'line-through' },
  allDay: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginBottom: S[3] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: C.surface2, maxWidth: '100%' },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { color: C.text2, fontSize: 14, flexShrink: 1 },
  empty: { backgroundColor: C.surface, borderRadius: R.md, padding: S[5], alignItems: 'center' },
});
