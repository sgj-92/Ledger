// Dragging on a standing list (2026-12-28, Shaun; index.html hlShopDrag): hold a row's grip and
// move it, within its shop or under another one. Pure JS (PanResponder and Animated), so it ships
// over the air. The list says where it's going with a line, and lights the shop it's moving to;
// with VoiceOver the grip offers "Move up" and "Move down" instead.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';

import type { HomeItem } from '../core/home';
import type { DropSpot } from '../core/homeShops';
import { dropSpot } from '../core/homeShops';
import { C } from './theme';

export interface DragGroup { key: string; shop: string | null; items: HomeItem[] }
// a drop: the item, the shop it lands under, and its new neighbours there
export type OnDrop = (it: HomeItem, g: DragGroup, prev: HomeItem | null, next: HomeItem | null) => void;
type Box = { y: number; h: number };
type Host = React.ComponentRef<typeof View>;

export function DragList({ groups, heads, row, onDrop, onDragging, enabled }: {
  groups: DragGroup[];
  heads: ((g: DragGroup, hot: boolean) => React.ReactNode) | null;
  row: (it: HomeItem, grip: React.ReactNode) => React.ReactNode;
  onDrop: OnDrop;
  onDragging?: (on: boolean) => void;
  enabled: boolean;
}) {
  const lay = useRef<Record<string, Box>>({});
  // rows and headings, measured afresh when a drag starts (a row that only moved may not have
  // said so)
  const box = useRef<Host>(null);
  const refs = useRef<Record<string, Host | null>>({});
  const measure = () => {
    const root = box.current;
    if (!root) return;
    Object.keys(refs.current).forEach((k) => {
      const v = refs.current[k];
      if (v) v.measureLayout(root, (_x: number, y: number, _w: number, h: number) => { lay.current[k] = { y, h }; }, () => {});
    });
  };
  const dy = useRef(new Animated.Value(0)).current;
  const [drag, setDrag] = useState<{ id: string; g: number; spot: DropSpot | null } | null>(null);
  const live = useRef(drag);
  useEffect(() => { live.current = drag; }, [drag]);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const can = enabled && total > 1;

  const layout = () => groups.map((g) => ({
    top: heads ? (lay.current['h:' + g.key] ? lay.current['h:' + g.key].y : null) : null,
    rows: g.items.map((it) => ({ id: it.id, y: lay.current[it.id] ? lay.current[it.id].y : 0, h: lay.current[it.id] ? lay.current[it.id].h : 0 })),
  }));
  const others = (gi: number, id: string) => (groups[gi] ? groups[gi].items.filter((x) => x.id !== id) : []);
  const unmoved = (gi: number, id: string, spot: DropSpot) => spot.g === gi && groups[gi].items.findIndex((x) => x.id === id) === spot.i;

  function start(it: HomeItem, gi: number) {
    measure();
    dy.setValue(0);
    setDrag({ id: it.id, g: gi, spot: null });
    onDragging?.(true);
    Haptics.selectionAsync().catch(() => {});
  }
  function move(it: HomeItem, d: number) {
    dy.setValue(d);
    const b = lay.current[it.id], cur = live.current;
    if (!b || !cur) return;
    const spot = dropSpot(layout(), it.id, b.y + b.h / 2 + d);
    if (!cur.spot || cur.spot.g !== spot.g || cur.spot.i !== spot.i) {
      if (cur.spot && cur.spot.g !== spot.g) Haptics.selectionAsync().catch(() => {});
      setDrag({ ...cur, spot });
    }
  }
  function end(it: HomeItem, d: number, done: boolean) {
    const cur = live.current, b = lay.current[it.id];
    dy.setValue(0);
    setDrag(null);
    onDragging?.(false);
    if (!done || !cur || !b) return;
    const spot = dropSpot(layout(), it.id, b.y + b.h / 2 + d);
    if (unmoved(cur.g, it.id, spot)) return;
    const rest = others(spot.g, it.id);
    onDrop(it, groups[spot.g], rest[spot.i - 1] || null, rest[spot.i] || null);
  }
  // VoiceOver: one place up or down, within its shop
  function step(it: HomeItem, gi: number, by: -1 | 1) {
    const list = groups[gi].items, i = list.findIndex((x) => x.id === it.id), j = i + by;
    if (i < 0 || j < 0 || j >= list.length) return;
    const rest = others(gi, it.id);
    onDrop(it, groups[gi], rest[j - 1] || null, rest[j] || null);
  }

  // the line where it would go
  let line: number | null = null;
  if (drag && drag.spot && !unmoved(drag.g, drag.id, drag.spot)) {
    const rest = others(drag.spot.g, drag.id), at = rest[drag.spot.i], before = rest[drag.spot.i - 1];
    const hb = lay.current['h:' + groups[drag.spot.g].key];
    if (at && lay.current[at.id]) line = lay.current[at.id].y - 1;
    else if (before && lay.current[before.id]) line = lay.current[before.id].y + lay.current[before.id].h - 1;
    else if (hb) line = hb.y + hb.h;
  }
  return (
    <View ref={box}>
      {groups.map((g, gi) => (
        <React.Fragment key={g.key}>
          {heads ? (
            <View
              ref={(v) => { refs.current['h:' + g.key] = v; }}
              onLayout={(e) => { lay.current['h:' + g.key] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; }}
            >
              {heads(g, !!drag && !!drag.spot && drag.spot.g === gi && drag.g !== gi)}
            </View>
          ) : null}
          {g.items.map((it) => {
            const on = !!drag && drag.id === it.id;
            return (
              <Animated.View
                key={it.id}
                ref={(v: Host | null) => { refs.current[it.id] = v; }}
                onLayout={(e) => { lay.current[it.id] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; }}
                style={on ? [s.lifted, { transform: [{ translateY: dy }] }] : null}
              >
                {row(it, can ? <Grip label={it.text} onStart={() => start(it, gi)} onMove={(d) => move(it, d)} onEnd={(d, ok) => end(it, d, ok)} onStep={(by) => step(it, gi, by)} /> : null)}
              </Animated.View>
            );
          })}
        </React.Fragment>
      ))}
      {line != null ? <View pointerEvents="none" style={[s.line, { top: line }]} /> : null}
    </View>
  );
}

function Grip({ label, onStart, onMove, onEnd, onStep }: {
  label: string; onStart: () => void; onMove: (d: number) => void; onEnd: (d: number, ok: boolean) => void; onStep: (by: -1 | 1) => void;
}) {
  const fns = useRef({ onStart, onMove, onEnd });
  useEffect(() => { fns.current = { onStart, onMove, onEnd }; });
  const [pr] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => fns.current.onStart(),
    onPanResponderMove: (_e, g) => fns.current.onMove(g.dy),
    onPanResponderRelease: (_e, g) => fns.current.onEnd(g.dy, true),
    onPanResponderTerminate: (_e, g) => fns.current.onEnd(g.dy, false),
  }));
  return (
    <View
      {...pr.panHandlers}
      accessible accessibilityRole="adjustable" accessibilityLabel={'Move “' + label + '”'}
      accessibilityHint="Drag to move it, or swipe up or down"
      accessibilityActions={[{ name: 'increment', label: 'Move up' }, { name: 'decrement', label: 'Move down' }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? -1 : 1)}
      style={s.grip}
    >
      <Svg width={12} height={18} viewBox="0 0 12 18">
        {[3, 9].map((x) => [3, 9, 15].map((y) => <Circle key={x + ':' + y} cx={x} cy={y} r={1.6} fill={C.text3} />))}
      </Svg>
    </View>
  );
}

const s = StyleSheet.create({
  grip: { width: 28, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -6 },
  lifted: { zIndex: 10, backgroundColor: C.surface2, borderRadius: 12, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  line: { position: 'absolute', left: 0, right: 0, height: 2, borderRadius: 1, backgroundColor: C.gold },
});
