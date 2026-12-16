// Today's Flow: the day on a line. Actions and training in the day's order, the calendar's
// events in their places (read only, but each can be ticked off in Ledger: core/doneEvents.ts),
// the focus block's band, free time and where now is.
// The rules are in core/flow.ts (a port of index.html's renderFlow) and core/flowMove.ts (its
// moving); this draws them. Moving, as on the web: hold one by its capsule and drag it; ⋯ moves
// it a step, or sends what's left after a timed one; Select chooses several untimed ones and
// moves them as one. A timed thing keeps its time and moves only among the untimed things
// between the timed things either side of it (flowMoveRange).
import { useOpenAction } from './openAction';
import React, { useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { Action } from '../core/types';
import { categoryOf } from '../core/actions';
import { calWhen, dayFlowItems, DoneRow, Flow, FlowRow, TYPE_LABEL } from '../core/flow';
import { flowStepKeys } from '../core/flowDone';
import { calDoneNext } from '../core/doneEvents';
import {
  dayFlowPatch, dropOrder, flowCanStep, flowDraggable, flowItemDone, flowItemTime, flowKey, flowLeftAbove, flowMoveRange, flowSelNextActs,
  flowSelectable, mergeSubsetOrder, moveFlowGroupAfter, moveFlowItem, moveRestAfter,
} from '../core/flowMove';
import { addDays, fmtDuration, timeRangeLabel } from '../core/dates';
import { choose } from './choose';
import { SectionHead, Tick } from './parts';
import { C, R, S, T } from './theme';

const TRAINING_COLOR = '#7aa561';
const HOLD_MS = 300;   // the web holds a capsule 320ms on touch

type Layout = { y: number; h: number };

export function FlowView({ flow, intention, actions, focusId, onTick, onDragChange }: {
  flow: Flow; intention: string; actions: Action[]; focusId: string | null; onTick: (c: Action) => void;
  onDragChange?: (dragging: boolean) => void;   // Today stops its scrolling while a row is held
}) {
  const { plan, today, say, moveTo } = useStore();
  const openAction = useOpenAction();
  const timedEvents = flow.rows.some((r) => r.kind === 'event');
  const items = useMemo(() => dayFlowItems(actions, plan, today), [actions, plan, today]);
  const allKeys = useMemo(() => items.map(flowKey), [items]);
  const byKey = useMemo(() => {
    const m: Record<string, (typeof items)[number]> = {};
    items.forEach((it) => { m[flowKey(it)] = it; });
    return m;
  }, [items]);
  const rowKeys = flow.rows.filter((r) => r.kind === 'action' || r.kind === 'training').map((r) => r.key);
  const isTimed = (key: string) => { const it = byKey[key]; return !!it && !!flowItemTime(it, plan); };
  const canStep = (key: string, dir: -1 | 1) => flowCanStep(allKeys, flowStepKeys(allKeys, rowKeys, key), key, dir, isTimed);

  // Select: the choice belongs to this screen only and is never saved
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const selKeys = selecting ? items.filter((it) => chosen.includes(flowKey(it)) && flowSelectable(it, plan)).map(flowKey) : [];
  const pickableN = items.filter((it) => flowSelectable(it, plan)).length;
  const nextActs = flowSelNextActs(actions, selKeys);
  const endSelect = () => { setSelecting(false); setChosen([]); };
  const pick = (key: string) => setChosen((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : cur.concat(key)));

  const save = (keys: string[]) => fb.setPlanFields(today, plan, dayFlowPatch(actions, plan, today, keys));
  const titleOf = (key: string) => {
    if (key.charAt(0) === 'a') { const c = actions.find((x) => x.id === key.slice(2)); return c ? c.title : ''; }
    return TYPE_LABEL[key.slice(2)] || '';
  };
  const openKey = (key: string) => {
    const it = byKey[key];
    if (!it) return;
    if (it.kind === 'action') openAction(it.c);
    else router.push({ pathname: '/training', params: { type: it.type } });
  };
  const plural = (n: number, one: string) => (n === 1 ? '1 ' + one : n + ' ' + one + 's');

  async function moveAfter(afterKey: string | null) {
    const keys = moveFlowGroupAfter(allKeys, selKeys, afterKey);
    const n = selKeys.length;
    endSelect();
    if (!keys) return;
    await save(keys);
    say(plural(n, 'item') + ' moved ' + (afterKey ? 'after ' + titleOf(afterKey) : 'to the start'));
  }
  // every other place in the day, timed ones first, then the rest in order
  async function afterPicker() {
    const others = items.filter((it) => !selKeys.includes(flowKey(it)));
    const timed = others.filter((it) => flowItemTime(it, plan)), untimed = others.filter((it) => !flowItemTime(it, plan));
    const places = timed.concat(untimed);
    const label = (it: (typeof items)[number]) => {
      const hint = [flowItemTime(it, plan), flowItemDone(it, plan) ? 'Done' : ''].filter(Boolean).join(' · ');
      return titleOf(flowKey(it)) + (hint ? '  ·  ' + hint : '');
    };
    const i = await choose('Move after', ['The start of the day'].concat(places.map(label)));
    if (i < 0) return;
    await moveAfter(i === 0 ? null : flowKey(places[i - 1]));
  }
  async function toNextDay() {
    const acts = nextActs;
    endSelect();
    if (!acts.length) return;
    await Promise.all(acts.map((c) => moveTo(c, addDays(today, 1))));
    say(plural(acts.length, 'Action') + ' moved to tomorrow');
  }

  // the non-drag way to move one, and a way in to it (the web's ⋯ sheet)
  // with Hide done and past on, a step is among what's on the timeline, never into the fold
  async function step(key: string, dir: -1 | 1) {
    if (!canStep(key, dir)) return;
    const moved = moveFlowItem(flowStepKeys(allKeys, rowKeys, key), key, dir);
    if (!moved) return;
    await save(mergeSubsetOrder(allKeys, moved));
    AccessibilityInfo.announceForAccessibility(dir < 0 ? 'Moved up' : 'Moved down');
  }
  async function more(key: string) {
    const it = byKey[key];
    if (!it) return;
    const title = titleOf(key);
    const openLabel = it.kind === 'action' ? 'Open action' : 'Log ' + title;
    const at = flowItemTime(it, plan);
    const done = flowItemDone(it, plan);
    const opts: { label: string; run: () => void }[] = [];
    // a timed one steps only past an untimed neighbour; a done timed one stays put
    if (!(at && done) && canStep(key, -1)) opts.push({ label: 'Move up', run: () => { step(key, -1); } });
    if (!(at && done) && canStep(key, 1)) opts.push({ label: 'Move down', run: () => { step(key, 1); } });
    if (at) {
      const left = flowLeftAbove(items, key).length;
      if (left) {
        opts.push({ label: 'Move what’s left after this (' + plural(left, 'Action') + ')', run: () => {
          const keys = moveRestAfter(items, key);
          if (keys) save(keys).then(() => say(plural(left, 'Action') + ' moved after ' + title));
        } });
      }
    }
    opts.push({ label: openLabel, run: () => openKey(key) });
    const p = await choose(at ? title + ' — at ' + at + '. It keeps its time.' : title, opts.map((o) => o.label));
    if (p >= 0) opts[p].run();
  }

  // dragging: where each row sits, the held one follows the finger, and a line marks where it lands
  const layouts = useRef<Record<string, Layout>>({});
  const dragY = useRef(new Animated.Value(0)).current;
  const [drag, setDrag] = useState<{ key: string; at: number } | null>(null);
  const dragRef = useRef<{ key: string; at: number } | null>(null);
  const others = (key: string) => rowKeys.filter((k) => k !== key);
  const lift = (key: string) => {
    const at = rowKeys.indexOf(key);
    dragRef.current = { key, at };
    dragY.setValue(0);
    setDrag({ key, at });
    onDragChange?.(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
  const follow = (dy: number) => {
    const d = dragRef.current, me = d && layouts.current[d.key];
    if (!d || !me) return;
    dragY.setValue(dy);
    const mid = me.y + me.h / 2 + dy;
    const free = others(d.key).filter((k) => { const l = layouts.current[k]; return l && l.y + l.h / 2 < mid; }).length;
    // a timed one stops at the timed things either side (the line shows where it will land)
    const range = flowMoveRange(allKeys, rowKeys, d.key, isTimed);
    const at = Math.max(range.min, Math.min(range.max, free));
    if (at !== d.at) { dragRef.current = { key: d.key, at }; setDrag({ key: d.key, at }); }
  };
  const drop = (commit: boolean) => {
    const d = dragRef.current;
    dragRef.current = null;
    dragY.setValue(0);
    setDrag(null);
    onDragChange?.(false);
    if (!commit || !d) return;
    const range = flowMoveRange(allKeys, rowKeys, d.key, isTimed);
    d.at = Math.max(range.min, Math.min(range.max, d.at));
    const rest = others(d.key);
    const shown = rest.slice(0, d.at).concat(d.key, rest.slice(d.at));
    const keys = dropOrder(allKeys, shown, d.key, selKeys);
    if (keys.join('|') !== allKeys.join('|')) save(keys);
  };
  let dropLineY: number | null = null;
  if (drag) {
    const rest = others(drag.key);
    const before = drag.at > 0 ? layouts.current[rest[drag.at - 1]] : null;
    const after = rest[drag.at] ? layouts.current[rest[drag.at]] : null;
    dropLineY = before ? before.y + before.h : after ? after.y : null;
  }

  return (
    <View>
      <SectionHead label="Today’s flow" value={flow.total ? flow.done + ' of ' + flow.total + ' done' : ''} />
      {pickableN > 1 || selecting ? (
        <View style={s.tools}>
          <Pressable
            accessibilityRole="button" accessibilityState={{ selected: selecting }}
            accessibilityLabel={selecting ? 'Stop choosing' : 'Select several to move together'}
            onPress={() => (selecting ? endSelect() : setSelecting(true))} hitSlop={6}
            style={({ pressed }) => [s.toggle, selecting && s.toggleOn, pressed && { opacity: 0.7 }]}
          >
            <Text style={[s.toggleText, selecting && { color: C.gold }]}>{selecting ? 'Done' : 'Select'}</Text>
          </Pressable>
        </View>
      ) : null}
      {selecting ? (
        <>
          <Text style={s.hint}>Tap to choose. Hold one to drag them together, or tap After this on an event.</Text>
          <View style={s.selBar} accessibilityRole="toolbar" accessibilityLabel="Move the chosen items">
            <Text style={s.selCount} accessibilityLiveRegion="polite">{selKeys.length ? selKeys.length + ' chosen' : 'Choose items'}</Text>
            <SelBtn label="Move after…" disabled={!selKeys.length} onPress={afterPicker} />
            <SelBtn label="Tomorrow" disabled={!nextActs.length} onPress={toNextDay} />
            <Pressable accessibilityRole="button" accessibilityLabel="Stop choosing" onPress={endSelect} hitSlop={8} style={s.selX}>
              <Text style={{ color: C.text2, fontSize: 18 }}>✕</Text>
            </Pressable>
          </View>
        </>
      ) : null}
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
      {rowKeys.length || timedEvents ? (
        <View>
          {flow.rows.map((r) => {
            const it = r.kind === 'action' || r.kind === 'training' ? byKey[r.key] : null;
            const draggable = !!it && flowDraggable(it, plan);
            const pickable = selecting && !!it && flowSelectable(it, plan);
            const lifted = !!drag && drag.key === r.key;
            return (
              <Animated.View
                key={r.key}
                onLayout={it ? (e) => { const l = e.nativeEvent.layout; layouts.current[r.key] = { y: l.y, h: l.height }; } : undefined}
                style={lifted ? [s.lifted, { transform: [{ translateY: dragY }] }] : null}
              >
                <Row
                  r={r} actions={actions} focusId={focusId} onTick={onTick}
                  selecting={selecting} pickable={pickable} picked={selKeys.includes(r.key)}
                  canAfter={selecting && !!selKeys.length && !!it && !!flowItemTime(it, plan)}
                  onPick={() => pick(r.key)} onAfter={() => moveAfter(r.key)} onMore={() => more(r.key)}
                  onStep={draggable ? (dir) => step(r.key, dir) : undefined}
                  steps={draggable ? { up: canStep(r.key, -1), down: canStep(r.key, 1) } : undefined}
                  hold={draggable ? { onLift: () => lift(r.key), onMove: follow, onDrop: drop } : undefined}
                />
              </Animated.View>
            );
          })}
          {dropLineY != null ? <View pointerEvents="none" style={[s.dropLine, { top: dropLineY - 1 }]} /> : null}
        </View>
      ) : flow.total || flow.gone.length ? (
        <View style={s.empty}>
          <Text style={T.sub}>{flow.total ? 'Everything here is done.' : 'Nothing left on the timeline.'}</Text>
        </View>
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

// The foot of Flow with Hide done and past on (core/flowDone.ts): what left the timeline, folded
// until opened, each row as it was on the line: done ones still reopen, events open their sheet
// and a ticked one can be unticked here. A row here isn't moved, so it has no ⋯.
export function DonePastFold({ rows, actions, focusId, onTick }: {
  rows: DoneRow[]; actions: Action[]; focusId: string | null; onTick: (c: Action) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!rows.length) return null;
  const none = () => {};
  return (
    <View style={{ marginTop: S[6] }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={s.foldHead} hitSlop={6}>
        <Text style={T.label}>{'Done and past · ' + rows.length}</Text>
        <View style={s.foldRule} />
        <Text style={{ color: C.text3, fontSize: 16 }}>{open ? '⌃' : '›'}</Text>
      </Pressable>
      {open ? (
        <View style={{ marginTop: S[2] }}>
          {rows.map((r) => (
            <Row key={r.key} r={r} actions={actions} focusId={focusId} onTick={onTick}
              selecting={false} pickable={false} picked={false} canAfter={false} onPick={none} onAfter={none} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// The switch, a quiet word at the very foot of Flow; this phone remembers it
export function HideDoneToggle({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="Hide done and past"
      onPress={onPress} style={({ pressed }) => [s.footToggle, pressed && { opacity: 0.6 }]}>
      <Text style={s.footToggleText}>{on ? 'Show done and past in the timeline' : 'Hide done and past'}</Text>
    </Pressable>
  );
}

function SelBtn({ label, disabled, onPress }: { label: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.selBtn, disabled && { opacity: 0.4 }, pressed && { opacity: 0.7 }]}
    >
      <Text style={s.selBtnText}>{label}</Text>
    </Pressable>
  );
}

type Hold = { onLift: () => void; onMove: (dy: number) => void; onDrop: (commit: boolean) => void };

// Ticking a calendar event off, in Ledger only: the day's plan keeps it (doneEvents), built on
// the record; nothing goes to Google or Outlook
export function useTickEvent() {
  const { plan, today, say } = useStore();
  return (id: string, done: boolean) => {
    if (!id) return;
    fb.setPlanFields(today, plan, { doneEvents: calDoneNext(plan, id, done) }).catch(() => say('Couldn’t save that. Try again.'));
    AccessibilityInfo.announceForAccessibility(done ? 'Marked done' : 'Marked not done');
  };
}

// The time and the capsule of a movable row: a tap does what tapping the row does; held still
// for a moment, it lifts, and the row follows the finger until it's let go. Moving first is a
// scroll, so the list keeps it.
function Handle({ hold, onTap, children }: { hold: Hold; onTap: () => void; children: React.ReactNode }) {
  const cb = useRef({ hold, onTap });
  cb.current = { hold, onTap };
  const pr = useMemo(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let armed = false, moved = false;
    const clear = () => { if (timer) clearTimeout(timer); timer = null; };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => armed,
      onPanResponderGrant: () => {
        armed = false; moved = false;
        timer = setTimeout(() => { timer = null; if (!moved) { armed = true; cb.current.hold.onLift(); } }, HOLD_MS);
      },
      onPanResponderMove: (_e, g) => {
        if (armed) cb.current.hold.onMove(g.dy);
        else if (Math.abs(g.dy) > 8 || Math.abs(g.dx) > 8) { moved = true; clear(); }
      },
      onPanResponderTerminationRequest: () => !armed,
      onPanResponderRelease: () => {
        const tap = !!timer && !moved;
        clear();
        if (armed) { armed = false; cb.current.hold.onDrop(true); } else if (tap) cb.current.onTap();
      },
      onPanResponderTerminate: () => { clear(); if (armed) { armed = false; cb.current.hold.onDrop(false); } },
    });
  }, []);
  return (
    <View {...pr.panHandlers} style={s.handle} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="flow-hold">
      {children}
    </View>
  );
}

function Row({ r, actions, focusId, onTick, selecting, pickable, picked, canAfter, onPick, onAfter, onMore, onStep, steps, hold }: {
  r: FlowRow; actions: Action[]; focusId: string | null; onTick: (c: Action) => void;
  selecting: boolean; pickable: boolean; picked: boolean; canAfter: boolean;
  onPick: () => void; onAfter: () => void; onMore?: () => void; onStep?: (dir: -1 | 1) => void;
  steps?: { up: boolean; down: boolean }; hold?: Hold;
}) {
  const openAction = useOpenAction();
  const tickEvent = useTickEvent();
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
          accessibilityRole="button" accessibilityLabel={e.title + ', ' + calWhen(e) + ', from your calendar' + (r.done ? ', done' : '')}
          onPress={() => router.push({ pathname: '/event', params: { id: e.id } })}
          style={({ pressed }) => [s.evBody, pressed && { opacity: 0.6 }]}
        >
          <Text style={[T.body, { color: C.text2 }, r.done && s.doneText]} numberOfLines={2}>{e.title}</Text>
          <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={1}>{[calWhen(e), e.location].filter(Boolean).join(' · ')}</Text>
        </Pressable>
        {e.id ? (
          <>
            <View style={s.more} />
            <View style={{ paddingTop: 10 }}>
              <Tick done={r.done} onPress={() => tickEvent(e.id, !r.done)} label={(r.done ? 'Mark ' + e.title + ' not done' : 'Mark ' + e.title + ' done')} />
            </View>
          </>
        ) : null}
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
  const open = () => (isAction ? openAction(r.c) : router.push({ pathname: '/training', params: { type: r.type } }));
  // in Select mode a row is chosen, or is somewhere the chosen ones can go
  const press = !selecting ? open : pickable ? onPick : undefined;
  const timeAndRail = (
    <>
      <Text style={s.time}>{r.time || ''}</Text>
      <View style={s.rail}>
        <View style={[s.capsule, { borderColor: color }, r.done && { backgroundColor: color }, r.time && r.dur ? { height: Math.round(Math.min(72, Math.max(26, 26 + (r.dur - 15) * 0.5))) } : null]} />
      </View>
    </>
  );
  return (
    <View style={[s.line, picked && s.pickedLine]}>
      {hold ? <Handle hold={hold} onTap={() => press && press()}>{timeAndRail}</Handle> : timeAndRail}
      <Pressable
        accessibilityRole="button"
        accessibilityState={selecting && pickable ? { selected: picked } : selecting ? { disabled: true } : undefined}
        accessibilityHint={selecting ? (pickable ? (picked ? 'Chosen. Tap to leave it out' : 'Tap to choose') : undefined)
          : isAction ? 'Opens the Action' : r.done ? 'Opens what was recorded' : 'Log it'}
        accessibilityActions={onStep && !selecting && steps && (steps.up || steps.down)
          ? [...(steps.up ? [{ name: 'moveUp', label: 'Move up' }] : []), ...(steps.down ? [{ name: 'moveDown', label: 'Move down' }] : [])] : undefined}
        onAccessibilityAction={onStep ? (e) => onStep(e.nativeEvent.actionName === 'moveUp' ? -1 : 1) : undefined}
        onPress={press} disabled={!press}
        style={({ pressed }) => [s.body, isFocus && s.focusBody, selecting && !pickable && { opacity: 0.55 }, pressed && { opacity: 0.6 }]}
      >
        {isFocus ? <Text style={[T.label, { color: C.gold, marginBottom: 2 }]}>Now</Text> : null}
        <Text style={[T.body, r.done && s.doneText]} numberOfLines={3}>{(isAction && r.c.isKeyTask ? '★ ' : '') + title}</Text>
        {meta ? <Text style={[T.meta, { marginTop: 3 }]} numberOfLines={1}>{meta}</Text> : null}
      </Pressable>
      {selecting ? (
        <View style={{ paddingTop: 10 }}>
          {pickable ? (
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: picked }} accessibilityLabel={'Choose ' + title}
              onPress={onPick} hitSlop={8} style={[s.pick, picked && s.pickOn]}
            >
              {picked ? <Text style={s.pickMark}>✓</Text> : null}
            </Pressable>
          ) : canAfter ? (
            <Pressable accessibilityRole="button" accessibilityLabel={'Move the chosen ones after ' + title} onPress={onAfter} hitSlop={6}
              style={({ pressed }) => [s.after, pressed && { opacity: 0.7 }]}>
              <Text style={s.afterText}>After this</Text>
            </Pressable>
          ) : <View style={{ width: 28 }} />}
        </View>
      ) : (
        <>
          {onMore ? (
            <Pressable accessibilityRole="button" accessibilityLabel={'Move or open ' + title} onPress={onMore} hitSlop={6} style={s.more}>
              <Text style={s.moreText}>⋯</Text>
            </Pressable>
          ) : <View style={s.more} />}
          <View style={{ paddingTop: 10 }}>
            {isAction
              ? <Tick done={r.done} onPress={() => onTick(r.c)} label={(r.done ? 'Reopen ' : 'Complete ') + title} />
              : <Tick done={r.done} onPress={open} label={(r.done ? 'Logged: ' : 'Log ') + title} />}
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'stretch', minHeight: 30 },
  time: { width: 46, fontSize: 13, color: C.text3, paddingTop: 13, fontVariant: ['tabular-nums'] },
  rail: { width: 22, alignItems: 'center', paddingTop: 10 },
  handle: { flexDirection: 'row', alignSelf: 'stretch' },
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
  // moving
  lifted: { zIndex: 10, elevation: 8, backgroundColor: C.surface2, borderRadius: R.md, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  dropLine: { position: 'absolute', left: 46, right: 0, height: 2, borderRadius: 1, backgroundColor: C.gold },
  more: { width: 28, alignItems: 'center', paddingTop: 10 },
  moreText: { color: C.text3, fontSize: 18, lineHeight: 22 },
  tools: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: -S[1], marginBottom: S[2] },
  toggle: { minHeight: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center', backgroundColor: C.surface2 },
  toggleOn: { backgroundColor: C.goldSoft },
  toggleText: { color: C.text2, fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 12, color: C.text3, lineHeight: 17, marginBottom: S[2] },
  selBar: { flexDirection: 'row', alignItems: 'center', gap: S[2], backgroundColor: C.surface, borderRadius: R.md, paddingVertical: S[2], paddingLeft: S[3], paddingRight: S[2], marginBottom: S[3] },
  selCount: { flex: 1, color: C.text2, fontSize: 14 },
  selBtn: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, justifyContent: 'center', backgroundColor: C.surface2 },
  selBtnText: { color: C.text, fontSize: 14, fontWeight: '600' },
  selX: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  pickedLine: { backgroundColor: C.goldSoft, borderRadius: R.sm },
  pick: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.6, borderColor: C.text3, alignItems: 'center', justifyContent: 'center', margin: 1 },
  pickOn: { backgroundColor: C.gold, borderColor: C.gold },
  pickMark: { color: '#fff', fontSize: 15, fontWeight: '700' },
  after: { minHeight: 30, paddingHorizontal: 10, borderRadius: 15, justifyContent: 'center', backgroundColor: C.goldSoft },
  afterText: { color: C.gold, fontSize: 13, fontWeight: '600' },
  foldHead: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 44 },
  foldRule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: C.line },
  footToggle: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: S[3], marginTop: S[5] },
  footToggleText: { fontSize: 12, fontWeight: '500', color: C.text3, letterSpacing: 0.1 },
});
