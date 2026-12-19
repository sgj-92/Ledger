// Morning Prime's signature (core/signature.ts): the pad to sign on, and the small signature Today
// shows. Drawn with react-native-svg and a PanResponder, so nothing native is added.
import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { C, R, S, T } from './theme';
import { PrimeSignature, sigAddPoint, sigPath, SIG_H, SIG_W } from '../core/signature';

function Ink({ strokes, width }: { strokes: number[][]; width: number }) {
  return (
    <>
      {strokes.map((st, i) => (
        <Path key={i} d={sigPath(st)} stroke={C.text} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </>
  );
}

// the pad: strokes are held by the screen (Save needs them); onDrawing says when a finger is down,
// so the sheet neither scrolls nor dismisses under it
export function SignaturePad({ strokes, onChange, onDrawing, onTapSign }: {
  strokes: number[][]; onChange: (s: number[][]) => void; onDrawing: (on: boolean) => void; onTapSign: () => void;
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const live = useRef({ strokes, size, onChange, onDrawing });
  live.current = { strokes, size, onChange, onDrawing };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (e) => {
      const L = live.current;
      L.onDrawing(true);
      L.onChange(sigAddPoint(L.strokes, e.nativeEvent.locationX, e.nativeEvent.locationY, L.size.w, L.size.h, true));
    },
    onPanResponderMove: (e) => {
      const L = live.current;
      const next = sigAddPoint(L.strokes, e.nativeEvent.locationX, e.nativeEvent.locationY, L.size.w, L.size.h, false);
      if (next !== L.strokes) L.onChange(next);
    },
    onPanResponderRelease: () => { live.current.onDrawing(false); },
    onPanResponderTerminate: () => { live.current.onDrawing(false); },
  }), []);
  const empty = !strokes.length;
  return (
    <View>
      <View
        style={s.pad}
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        accessible accessibilityLabel="Signature pad. Draw your signature."
        accessibilityActions={[{ name: 'activate', label: 'Sign with a tap' }]}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') onTapSign(); }}
        {...pan.panHandlers}
      >
        <Svg width="100%" height="100%" viewBox={'0 0 ' + SIG_W + ' ' + SIG_H} preserveAspectRatio="xMidYMid meet" pointerEvents="none">
          <Line x1={16} y1={SIG_H - 26} x2={SIG_W - 16} y2={SIG_H - 26} stroke={C.line2} strokeWidth={1} />
          <Ink strokes={strokes} width={2.4} />
        </Svg>
        {empty ? <View style={s.placeholder} pointerEvents="none"><Text style={T.meta}>Sign here</Text></View> : null}
      </View>
      <View style={s.under}>
        <Pressable accessibilityRole="button" accessibilityLabel="Sign with a tap" onPress={onTapSign} hitSlop={8}>
          <Text style={s.tiny}>Sign with a tap</Text>
        </Pressable>
        {!empty ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear the signature" onPress={() => onChange([])} hitSlop={10}>
            <Text style={s.clear}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

// a saved signature, drawn at height h (Today shows it small)
export function SignatureMark({ sig, height }: { sig: PrimeSignature; height: number }) {
  if (sig.typed || !sig.strokes.length) return null;
  const w = Math.round(height * SIG_W / SIG_H);
  return (
    <Svg width={w} height={height} viewBox={'0 0 ' + SIG_W + ' ' + SIG_H} preserveAspectRatio="xMidYMid meet" pointerEvents="none" accessibilityLabel="Your signature">
      <Ink strokes={sig.strokes} width={height < 60 ? 4 : 2.4} />
    </Svg>
  );
}

const s = StyleSheet.create({
  pad: {
    height: 120, borderRadius: R.md, backgroundColor: C.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
    overflow: 'hidden', justifyContent: 'center',
  },
  placeholder: { position: 'absolute', left: S[4], top: S[3] },
  under: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: S[2] },
  tiny: { color: C.text3, fontSize: 12 },
  clear: { color: C.gold, fontWeight: '600', fontSize: 14 },
});
