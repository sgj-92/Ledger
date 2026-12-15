// Me's charts, plain SVG as on the web (lineChartSvg, barChartSvg, goalChartSvg, goalEffortSvg,
// goalMiniSvg): a line with an optional dashed target and a second (average) line; stacked bars
// with an optional selected column; and the 76×30 mini chart on a goal row.
import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { C, S, T } from '../theme';

export interface Pt { date: string; value: number }
const t0 = (ds: string) => new Date(ds + 'T00:00:00').getTime();

// a round step for the y axis (niceStep)
export function niceStep(range: number, ticks = 4): number {
  if (!(range > 0)) return 1;
  const raw = range / ticks, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

function useWidth(initial = 320): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(initial);
  return [w, (e) => { const n = Math.round(e.nativeEvent.layout.width); if (n > 0 && n !== w) setW(n); }];
}

export function LineChart({ points, avg, target, targetLabel, height = 170, fmt, xFrom, xTo, dots, labelLast, color = C.gold, avgColor, a11y }: {
  points: Pt[]; avg?: Pt[]; target?: number | null; targetLabel?: string; height?: number; fmt: (v: number) => string;
  xFrom?: string; xTo?: string; dots?: boolean; labelLast?: boolean; color?: string; avgColor?: string; a11y: string;
}) {
  const [w, onLayout] = useWidth();
  const all = [...points, ...(avg || [])];
  const padL = 40, padR = labelLast ? 44 : 12, padT = 14, padB = 22;
  if (!all.length) return <View onLayout={onLayout} style={{ height }} />;
  const vals = all.map((p) => p.value).concat(target != null ? [target] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const step = niceStep(hi - lo);
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const dates = all.map((p) => p.date).sort();
  const a = t0(xFrom || dates[0]), b = Math.max(t0(xTo || dates[dates.length - 1]), a + 86400000);
  const X = (ds: string) => padL + ((t0(ds) - a) / (b - a)) * (w - padL - padR);
  const Y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (height - padT - padB);
  const path = (ps: Pt[]) => ps.map((p, i) => (i ? 'L' : 'M') + X(p.date).toFixed(1) + ' ' + Y(p.value).toFixed(1)).join(' ');
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(v);
  const last = points[points.length - 1];
  const showDots = dots != null ? dots : points.length <= 12;
  const label = (ds: string) => { const d = new Date(ds + 'T00:00:00'); return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]; };
  return (
    <View onLayout={onLayout} accessible accessibilityLabel={a11y}>
      <Svg width={w} height={height}>
        {ticks.map((v) => (
          <React.Fragment key={v}>
            <Line x1={padL} x2={w - padR} y1={Y(v)} y2={Y(v)} stroke={C.line} strokeWidth={1} />
            <SvgText x={padL - 6} y={Y(v) + 4} fontSize={10} fill={C.text3} textAnchor="end">{fmt(v)}</SvgText>
          </React.Fragment>
        ))}
        {target != null ? (
          <>
            <Line x1={padL} x2={w - padR} y1={Y(target)} y2={Y(target)} stroke={C.text2} strokeWidth={1} strokeDasharray="4 4" />
            {targetLabel ? <SvgText x={w - padR} y={Y(target) - 5} fontSize={10} fill={C.text2} textAnchor="end">{targetLabel}</SvgText> : null}
          </>
        ) : null}
        {avg && avg.length > 1 ? <Path d={path(avg)} stroke={avgColor || C.gold} strokeWidth={2} fill="none" /> : null}
        {points.length > 1 && !avg ? <Path d={path(points)} stroke={color} strokeWidth={2} fill="none" /> : null}
        {(showDots || avg) ? points.map((p) => <Circle key={p.date} cx={X(p.date)} cy={Y(p.value)} r={avg ? 2.5 : 3} fill={avg ? C.text2 : color} />) : null}
        {last && labelLast ? <SvgText x={X(last.date) + 6} y={Y(last.value) + 4} fontSize={11} fill={C.text} fontWeight="600">{fmt(last.value)}</SvgText> : null}
        <SvgText x={padL} y={height - 6} fontSize={10} fill={C.text3}>{label(xFrom || dates[0])}</SvgText>
        <SvgText x={w - padR} y={height - 6} fontSize={10} fill={C.text3} textAnchor="end">{label(xTo || dates[dates.length - 1])}</SvgText>
      </Svg>
    </View>
  );
}

export interface Seg { v: number; color: string; outline?: boolean }
export interface Col { key: string; label: string; segs: Seg[]; top?: string; a11y?: string }
// stacked bars from the bottom; a stub for an empty column; tap selects when onSelect is given
export function Bars({ cols, height = 140, selected, onSelect, stub = true, max: maxIn }: {
  cols: Col[]; height?: number; selected?: string | null; onSelect?: (key: string) => void; stub?: boolean; max?: number;
}) {
  const [w, onLayout] = useWidth();
  const max = maxIn || Math.max(1, ...cols.map((c) => c.segs.reduce((a, s) => a + s.v, 0)));
  const labelH = 18, topH = 14, barH = height - labelH - topH;
  const slot = w / Math.max(1, cols.length), bw = Math.min(28, slot * 0.62);
  return (
    <View onLayout={onLayout}>
      <Svg width={w} height={height}>
        {cols.map((c, i) => {
          const x = i * slot + (slot - bw) / 2;
          let y = topH + barH;
          const total = c.segs.reduce((a, s) => a + s.v, 0);
          const sel = selected === c.key;
          return (
            <React.Fragment key={c.key}>
              {sel ? <Rect x={i * slot + 2} y={0} width={slot - 4} height={height} rx={8} fill={C.goldSoft} /> : null}
              {c.top ? <SvgText x={x + bw / 2} y={topH - 3 + (barH - (total / max) * barH)} fontSize={10} fill={C.text2} textAnchor="middle">{c.top}</SvgText> : null}
              {total === 0 && stub ? <Rect x={x} y={topH + barH - 2} width={bw} height={2} fill={C.line2} /> : null}
              {c.segs.map((sg, j) => {
                if (!(sg.v > 0)) return null;
                const h = (sg.v / max) * barH; y -= h;
                return sg.outline
                  ? <Rect key={j} x={x + 0.75} y={y + 0.75} width={bw - 1.5} height={Math.max(0, h - 1.5)} rx={3} fill="none" stroke={sg.color} strokeWidth={1.5} />
                  : <Rect key={j} x={x} y={y} width={bw} height={h} rx={3} fill={sg.color} />;
              })}
              <SvgText x={x + bw / 2} y={height - 4} fontSize={10} fill={sel ? C.text : C.text3} textAnchor="middle">{c.label}</SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
      {onSelect ? (
        <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, flexDirection: 'row' }}>
          {cols.map((c) => (
            <Pressable key={c.key} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={c.a11y || c.label}
              accessibilityState={{ selected: selected === c.key }} onPress={() => onSelect(c.key)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// the goal row's 76×30: a line (last 30 points, dashed target) or 8 weekly bars
export function Mini({ points, target, bars }: { points?: Pt[]; target?: number | null; bars?: number[] }) {
  const W = 76, H = 30;
  if (points && points.length) {
    const ps = points.slice(-30);
    const vals = ps.map((p) => p.value).concat(target != null ? [target] : []);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const X = (i: number) => (ps.length === 1 ? W / 2 : 2 + (i / (ps.length - 1)) * (W - 4));
    const Y = (v: number) => 3 + (1 - (v - lo) / (hi - lo)) * (H - 6);
    return (
      <Svg width={W} height={H}>
        {target != null ? <Line x1={0} x2={W} y1={Y(target)} y2={Y(target)} stroke={C.text3} strokeWidth={1} strokeDasharray="3 3" /> : null}
        {ps.length > 1 ? <Path d={ps.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.value).toFixed(1)).join(' ')} stroke={C.gold} strokeWidth={1.6} fill="none" /> : null}
        <Circle cx={X(ps.length - 1)} cy={Y(ps[ps.length - 1].value)} r={2.2} fill={C.gold} />
      </Svg>
    );
  }
  const b = bars || [];
  const max = Math.max(1, ...b), slot = W / Math.max(1, b.length);
  return (
    <Svg width={W} height={H}>
      {b.map((v, i) => {
        const h = v ? Math.max(2, (v / max) * (H - 2)) : 1.5;
        return <Rect key={i} x={i * slot + 1.5} y={H - h} width={slot - 3} height={h} rx={1.5} fill={v ? C.gold2 : C.line2} />;
      })}
    </Svg>
  );
}

export function Legend({ items }: { items: { color: string; label: string; outline?: boolean; dashed?: boolean }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S[3], marginTop: S[2] }}>
      {items.map((x) => (
        <View key={x.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: x.outline ? 'transparent' : x.color, borderWidth: x.outline ? 1.5 : 0, borderColor: x.color }} />
          <Text style={T.meta}>{x.label}</Text>
        </View>
      ))}
    </View>
  );
}
