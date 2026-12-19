// Me → Progress (index.html renderStats): "am I moving there?". Your goals, Following through
// (eight weeks of what was planned and what became of it), the Last 7 days grid, Training
// frequency, the Challenge zone and Steps tiles, and the Health & training cards. Read-only:
// every write is in a sheet it opens. The rules are core/progress.ts; counts and gaps only.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Line, Path } from 'react-native-svg';

import * as fb from '../../data/firebase';
import { useStore } from '../../data/store';
import { useMe } from '../../data/meStore';
import { getPref, setPref } from '../../data/prefs';
import { useCzData } from '../../data/challengeData';
import { CzChallenge, challengeTodayLine } from '../../core/challenges';
import { useOpenAction } from '../openAction';
import { SectionHead } from '../parts';
import { useShowedUp } from '../../data/minimum';
import { SHOWED_UP_LOOKBACK, SHOWED_UP_NOTE } from '../../core/minimum';
import { C, S, T } from '../theme';
import type { MeGo } from './nav';
import { Card, Dot, MeHeader, Segments, ms } from './parts';
import { WordKeptCard } from './WordKept';
import { Bars, Legend, Mini, Pt } from './charts';
import { relativeDayLabel } from '../../core/dates';
import type { Action } from '../../core/types';
import { Period, TYPE_COLOR, TYPE_LABEL, dateRangeLabel, monthStart, rollingDays, trainingTarget } from '../../core/me';
import {
  GOAL_AREA_LABEL, GoalCtx, GoalRec, Line as SigLine, activeGoals, byGoalOrder, goalArea, goalBounds, goalChildren, goalEffortWeeks, goalHorizon,
  goalPeriod, goalSeries, goalSignals,
} from '../../core/goals';
import {
  FtWeek, L7Day, activeChallenge, challengeState, followThrough, freqRows, ftStuck, ftStuckLine, ftWeekTitle, last7, statCards, stepsTile,
} from '../../core/progress';

export const PERIODS: { key: Period; label: string }[] = [{ key: 'week', label: 'Week' }, { key: 'month', label: 'Month' }, { key: 'quarter', label: 'Quarter' }, { key: 'year', label: 'Year' }];
const isPeriod = (v: unknown): v is Period => v === 'week' || v === 'month' || v === 'quarter' || v === 'year';

export function MeProgress({ switcher, jump, onGo }: { switcher: React.ReactNode; jump?: MeGo | null; onGo: (g: MeGo) => void }) {
  const { today, user, plans, plan, presets } = useStore();
  const me = useMe();
  const openAction = useOpenAction();
  const [moves, setMoves] = useState<Record<string, number>>({});
  const [photosMonth, setPhotosMonth] = useState(0);
  const [photosAll, setPhotosAll] = useState<number | null>(null);
  const [ftSel, setFtSel] = useState<string | null>(null);
  const [period, setPeriodS] = useState<Period>(() => { const v = getPref<string>('freqPeriod'); return isPeriod(v) ? v : 'week'; });
  const setPeriod = (p: Period) => { setPeriodS(p); setPref('freqPeriod', p); };

  // Goals' "View progress →" opens a detail here
  useEffect(() => {
    if (jump && jump.detail) router.push({ pathname: '/stat-detail', params: { type: jump.detail } });
  }, [jump]);

  const uid = user ? user.uid : '';
  useEffect(() => {
    if (!uid) return;
    let on = true;
    fb.moveCounts(uid).then((m) => { if (on) setMoves(m); }, () => {});
    fb.countSessions('photo').then((n) => { if (on) setPhotosAll(n); }, () => {});
    return () => { on = false; };
  }, [uid]);
  const mStart = monthStart(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1);
  useEffect(() => fb.watchRangeSessions(mStart, today, (l) => setPhotosMonth(l.filter((x) => x.type === 'photo').length), () => setPhotosMonth(0)), [mStart, today]);

  const weeks = useMemo(() => followThrough(me.actions, moves, today, me.so), [me.actions, moves, today, me.so]);
  const stuck = useMemo(() => ftStuck(me.actions, moves), [me.actions, moves]);
  const allPlans = useMemo(() => ({ ...plans, ...(plan ? { [today]: plan } : {}) }), [plans, plan, today]);
  const l7 = useMemo(() => last7(me.sessions, allPlans as never, me.lifeContext, today), [me.sessions, allPlans, me.lifeContext, today]);
  const tgt = useMemo(() => trainingTarget(presets as never), [presets]);
  const freq = useMemo(() => freqRows(me.sessions, period, today, me.so, tgt), [me.sessions, period, today, me.so, tgt]);
  const cards = useMemo(() => statCards(me.sessions, today, { month: photosMonth, all: photosAll }), [me.sessions, today, photosMonth, photosAll]);
  const challenge = useMemo(() => activeChallenge(me.challenges, today), [me.challenges, today]);
  const steps = useMemo(() => stepsTile(me.sessions, today), [me.sessions, today]);
  const days7 = rollingDays(7, today);

  return (
    <ScrollView contentContainerStyle={ms.scroll}>
      <MeHeader kicker="Progress" title="Over time" switcher={switcher} />

      {/* the honest one first: what was signed for at Morning Prime, and what happened */}
      <WordKeptCard />

      <SectionHead label="Your goals" />
      <YourGoals ctx={me.ctx} />

      <SectionHead label="Following through" value={'last ' + weeks.length + ' weeks'} />
      <FollowThrough weeks={weeks} sel={ftSel && weeks.some((w) => w.ws === ftSel) ? ftSel : weeks[weeks.length - 1].ws} onSel={setFtSel}
        stuck={stuck} moves={moves} today={today} onOpen={openAction} />

      <SectionHead label="Last 7 days" value={dateRangeLabel(days7[0], days7[6])} />
      <Last7 days={l7} today={today} onGo={onGo} />

      <ShowedUpCard />

      <SectionHead label="Training frequency" value={freq.label} />
      <Card>
        <Segments items={PERIODS} value={period} onChange={setPeriod} />
        <View style={{ marginTop: S[3] }}>
          {freq.rows.map((r) => (
            <View key={r.key} style={s.freqRow}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S[2] }}>
                {r.key !== 'training' ? <Dot color={TYPE_COLOR[r.key]} /> : null}
                <Text style={T.body}>{r.label}</Text>
              </View>
              <Text style={[s.freqN, r.met && { color: C.gold }]}>{r.count}</Text>
              <Text style={[T.meta, s.freqT, r.met && { color: C.gold }]}>{r.target != null ? '/ ' + r.target + ' · ' + r.status : r.count === 1 ? r.unit[0] : r.unit[1]}</Text>
            </View>
          ))}
        </View>
      </Card>

      <View style={s.pair}>
        <Card style={s.tile} onPress={() => (challenge ? router.push({ pathname: '/challenge', params: { id: challenge.id } }) : router.push('/challenge-form'))} label={challenge ? 'Challenge zone: ' + String(challenge.title || '') : 'Start a challenge'}>
          <Text style={s.tileK}>Challenge zone</Text>
          {challenge ? <ChallengeTile c={challenge} today={today} /> : <Text style={s.tileEmpty}>Start a challenge ›</Text>}
        </Card>
        <Card style={s.tile} onPress={() => router.push({ pathname: '/stat-detail', params: { type: 'steps' } })} label={'Steps: today ' + steps.today + ', 7-day average ' + steps.avg}>
          <Text style={s.tileK}>Steps</Text>
          <View style={s.stepLine}><Text style={T.meta}>Today</Text><Text style={s.stepN}>{steps.today}</Text></View>
          <View style={s.tileRule} />
          <View style={s.stepLine}><Text style={T.meta}>7-day average</Text><Text style={s.stepN}>{steps.avg}</Text></View>
        </Card>
      </View>

      <SectionHead label="Health & training" />
      <View style={{ gap: S[3] }}>
        {cards.map((c) => (
          <Card key={c.type} style={c.empty ? { paddingVertical: S[3] } : undefined} onPress={() => router.push({ pathname: '/stat-detail', params: { type: c.type } })}
            label={TYPE_LABEL[c.type] + (c.empty ? ', nothing yet' : '')}>
            <View style={s.cardHead}>
              <Dot color={TYPE_COLOR[c.type] || C.text3} />
              <Text style={[T.body, { flex: 1, fontWeight: '600' }, c.empty && { color: C.text2 }]}>{TYPE_LABEL[c.type]}</Text>
              {c.empty ? <Text style={T.meta}>Nothing yet</Text> : null}
              <Text style={ms.chev}>›</Text>
            </View>
            {c.empty ? null : (
              <View style={s.nums}>
                {c.nums.map((n) => (
                  <View key={n.lbl} style={s.num}>
                    <Text style={s.numV} numberOfLines={1} adjustsFontSizeToFit>{String(n.val)}</Text>
                    <Text style={T.meta}>{n.lbl}</Text>
                  </View>
                ))}
              </View>
            )}
            {!c.empty && c.spark ? <Spark values={c.spark} color={TYPE_COLOR.weight} /> : null}
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}

// ---- Your goals: every active goal, year goals with their 90-day goals under them ----
// Minimum day's evidence-only count (core/minimum.ts); shown once a minimum is set
function ShowedUpCard() {
  const su = useShowedUp();
  if (!su.r) return null;
  const r = su.r;
  const stat = (label: string, v: string) => (
    <View style={{ flex: 1 }} accessible accessibilityLabel={label + ': ' + v}>
      <Text style={[T.h2, { color: C.text }]}>{v}</Text>
      <Text style={T.meta}>{label}</Text>
    </View>
  );
  return (
    <>
      <SectionHead label="Showed up" />
      <Card>
        <View style={{ flexDirection: 'row', gap: S[3] }}>
          {stat('Days running', r.capped ? SHOWED_UP_LOOKBACK + '+' : String(r.run))}
          {stat('Longest run', String(r.longest))}
          {stat('Minimum days · 30 days', String(r.minimumDays30))}
        </View>
        <Text style={[T.meta, { marginTop: S[3] }]}>{SHOWED_UP_NOTE}</Text>
      </Card>
    </>
  );
}

function goalList(ctx: GoalCtx): { g: GoalRec; child: boolean }[] {
  const act = activeGoals(ctx.goals), ord = byGoalOrder(ctx.today), list: { g: GoalRec; child: boolean }[] = [];
  ['business', 'personal', null].forEach((area) => {
    const inArea = act.filter((p) => (goalArea(ctx, p) || null) === area);
    inArea.filter((p) => goalHorizon(p) === 'year').sort(ord).forEach((p) => {
      list.push({ g: p, child: false });
      goalChildren(ctx, p).forEach((q) => list.push({ g: q, child: true }));
    });
    inArea.filter((p) => goalHorizon(p) === 'quarter' && !list.some((x) => x.g.id === p.id)).sort(ord).forEach((p) => list.push({ g: p, child: false }));
  });
  return list;
}
function miniOf(ctx: GoalCtx, p: GoalRec): { points?: Pt[]; target?: number | null; bars?: number[] } {
  const sr = goalSeries(ctx, p);
  if (sr) {
    const b = goalBounds(p, ctx.today);
    let before: Pt | null = null;
    const inP: Pt[] = [];
    sr.points.forEach((x) => { if (x.date < b.start) before = { date: x.date, value: x.value }; else if (x.date <= b.end) inP.push({ date: x.date, value: x.value }); });
    const pts = before ? [before as Pt, ...inP] : inP;
    if (pts.length > 1) return { points: pts, target: sr.target };
  }
  return { bars: goalEffortWeeks(ctx, p, 8).map((w) => w.recs + w.done) };
}
export function Signals({ lines }: { lines: SigLine[] }) {
  return (
    <>
      {lines.map((l, i) => (
        <View key={i} style={s.sig}>
          <View style={[s.sigDot, l.quiet && { backgroundColor: C.text3 }]} />
          <Text style={[T.meta, { flex: 1, color: l.quiet ? C.text3 : C.text2 }]}>{l.text}</Text>
        </View>
      ))}
    </>
  );
}
function YourGoals({ ctx }: { ctx: GoalCtx }) {
  const list = useMemo(() => goalList(ctx), [ctx]);
  if (!list.length) return <Card><Text style={T.sub}>Set a goal in Me → Goals to follow it here.</Text></Card>;
  return (
    <Card style={{ paddingVertical: S[1] }}>
      {list.map((x, i) => {
        const p = x.g, a = goalArea(ctx, p);
        const kicker = [a ? GOAL_AREA_LABEL[a] : null, goalHorizon(p) === 'quarter' ? 'Q' + goalPeriod(p, ctx.today).slice(6) : 'This year'].filter(Boolean).join(' · ');
        const mini = miniOf(ctx, p);
        return (
          <Pressable key={p.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/goal', params: { id: p.id } })}
            style={({ pressed }) => [s.goalRow, x.child && { paddingLeft: S[4] }, i > 0 && s.rowRule, pressed && { opacity: 0.65 }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.kicker}>{kicker}</Text>
              <Text style={[T.body, { fontWeight: '600' }]}>{String(p.title || '')}</Text>
              <Signals lines={goalSignals(ctx, p)} />
            </View>
            <Mini points={mini.points} target={mini.target} bars={mini.bars} />
          </Pressable>
        );
      })}
    </Card>
  );
}

// ---- Following through ----
const FT_STATS: [keyof FtWeek['counts'], string][] = [['planned', 'Planned'], ['onDay', 'Done on the day'], ['later', 'Done later'], ['moved', 'Moved'], ['open', 'Still open']];
function FollowThrough({ weeks, sel, onSel, stuck, moves, today, onOpen }: {
  weeks: FtWeek[]; sel: string; onSel: (ws: string) => void; stuck: Action[]; moves: Record<string, number>; today: string; onOpen: (c: Action) => void;
}) {
  const cur = (weeks.find((w) => w.ws === sel) || weeks[weeks.length - 1]).counts;
  return (
    <Card>
      <Text style={[T.body, { fontWeight: '600' }]}>{ftWeekTitle(sel, weeks)}</Text>
      <View style={s.ftStats}>
        {FT_STATS.map(([k, label]) => (
          <View key={k} style={s.ftStat}><Text style={s.ftN}>{cur[k]}</Text><Text style={T.meta}>{label}</Text></View>
        ))}
      </View>
      {cur.letGo ? <Text style={[T.meta, { marginTop: S[2] }]}>{cur.letGo + ' let go on purpose.'}</Text> : null}
      <View style={{ marginTop: S[3] }}>
        <Bars
          height={120} selected={sel} onSelect={onSel}
          cols={weeks.map((w) => ({
            key: w.ws, label: w.label,
            a11y: w.ws + ': ' + w.counts.planned + ' planned, ' + w.counts.onDay + ' done on the day, ' + w.counts.later + ' done later, ' + w.counts.open + ' still open',
            segs: [{ v: w.counts.onDay, color: C.gold }, { v: w.counts.later, color: 'rgba(220,184,120,0.45)' }, { v: w.counts.open + w.counts.letGo, color: C.line2 }],
          }))}
        />
        <Legend items={[{ color: C.gold, label: 'On the day' }, { color: 'rgba(220,184,120,0.45)', label: 'Later' }, { color: C.line2, label: 'Not done' }]} />
      </View>
      {stuck.length ? (
        <View style={{ marginTop: S[4] }}>
          <Text style={T.label}>Moved 3 times or more</Text>
          {stuck.map((c) => (
            <Pressable key={c.id} accessibilityRole="button" onPress={() => onOpen(c)} style={({ pressed }) => [s.stuckRow, pressed && { opacity: 0.65 }]}>
              <View style={{ flex: 1 }}>
                <Text style={T.body} numberOfLines={2}>{c.title}</Text>
                <Text style={T.meta}>{ftStuckLine(c, moves, today, relativeDayLabel)}</Text>
              </View>
              <Text style={ms.chev}>›</Text>
            </Pressable>
          ))}
          <Text style={[T.meta, { marginTop: S[2] }]}>Do the smallest first step, give it a time, or let it go.</Text>
        </View>
      ) : null}
    </Card>
  );
}

// ---- Last 7 days ----
const L7_ROWS: { key: 'training' | 'weight' | 'nutrition' | 'context'; letter: string; label: string }[] = [
  { key: 'training', letter: 'T', label: 'Training' }, { key: 'weight', letter: 'W', label: 'Weight' }, { key: 'nutrition', letter: 'N', label: 'Nutrition' },
];
const NUT_WORDS: Record<string, string> = { on: 'nutrition on track', off: 'nutrition off track', neutral: 'nutrition neutral', partial: 'nutrition logged, not rated' };
const NARROW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const LONG_DAY = (ds: string) => { const d = new Date(ds + 'T00:00:00'); return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()] + ' ' + d.getDate(); };

function Hatch({ color, size = 34 }: { color: string; size?: number }) {
  const lines = [];
  for (let i = -size; i < size * 2; i += 6) lines.push(<Line key={i} x1={i} y1={size} x2={i + size} y2={0} stroke={color} strokeWidth={2} />);
  return <Svg width={size} height={size} style={StyleSheet.absoluteFill}>{lines}</Svg>;
}
function Last7({ days, today, onGo }: { days: L7Day[]; today: string; onGo: (g: MeGo) => void }) {
  const rows = days.some((d) => d.context.length) ? [...L7_ROWS, { key: 'context' as const, letter: 'C', label: 'Context' }] : L7_ROWS;
  const explained = days.some((d) => d.training === 'explained');
  const tap = (key: string, ds: string) => {
    if (key === 'training') onGo({ sub: 'calendar', date: ds });
    else if (key === 'weight') router.push({ pathname: '/weigh-in', params: { date: ds } });
    else if (key === 'context') router.push({ pathname: '/life-context', params: { date: ds, list: '1' } });
    else router.push({ pathname: '/nutrition', params: { date: ds } });
  };
  const cell = (key: string, d: L7Day) => {
    let words = '', style: object | null = null, inner: React.ReactNode = null;
    if (key === 'training') {
      if (d.types.length) {
        words = 'training: ' + d.types.map((t) => TYPE_LABEL[t]).join(' and ');
        style = { borderColor: 'transparent' };
        inner = <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>{d.types.map((t) => <View key={t} style={{ flex: 1, backgroundColor: TYPE_COLOR[t] }} />)}</View>;
      } else if (d.training === 'explained') { words = 'planned training not recorded, with life context recorded'; style = { borderStyle: 'dashed', borderColor: C.text3 }; }
      else words = d.training === 'missed' ? 'planned training not recorded' : 'no training recorded';
    } else if (key === 'weight') {
      words = d.weight ? 'weight logged, ' + d.weight.kg + ' kg' : 'no weight logged';
      if (d.weight) style = { backgroundColor: TYPE_COLOR.weight, borderColor: 'transparent' };
    } else if (key === 'context') {
      words = d.context.length ? 'life context recorded' : 'no life context';
      if (d.context.length) style = { borderStyle: 'dotted', borderWidth: 1.5, borderColor: C.text3, backgroundColor: 'transparent' };
    } else {
      words = d.nutrition ? NUT_WORDS[d.nutrition] : 'no nutrition logged';
      if (d.nutrition === 'on') style = { backgroundColor: TYPE_COLOR.nutrition, borderColor: 'transparent' };
      else if (d.nutrition === 'neutral') style = { backgroundColor: 'rgba(195,163,85,0.55)', borderColor: 'transparent' };
      else if (d.nutrition === 'off') { style = { backgroundColor: 'rgba(140,129,113,0.18)', borderColor: 'rgba(140,129,113,0.55)' }; inner = <Hatch color="rgba(140,129,113,0.6)" />; }
      else if (d.nutrition === 'partial') { style = { borderStyle: 'dashed', borderColor: TYPE_COLOR.nutrition }; inner = <View style={s.partialDot} />; }
    }
    return (
      <Pressable key={key + d.ds} accessibilityRole="button" accessibilityLabel={LONG_DAY(d.ds) + ': ' + words} onPress={() => tap(key, d.ds)}
        style={({ pressed }) => [s.l7Cell, style, pressed && { transform: [{ scale: 0.94 }] }]}>
        {inner}
      </Pressable>
    );
  };
  return (
    <Card>
      <View style={s.l7Row}>
        <View style={s.l7Label} />
        {days.map((d) => <Text key={d.ds} style={[s.l7Dow, d.ds === today && { color: C.gold, fontWeight: '700' }]}>{NARROW[new Date(d.ds + 'T00:00:00').getDay()]}</Text>)}
      </View>
      {rows.map((r) => (
        <View key={r.key} style={s.l7Row}>
          <View style={s.l7Label}><Text style={s.l7Letter}>{r.letter}</Text><Text style={s.l7Name}>{r.label}</Text></View>
          {days.map((d) => <View key={d.ds} style={s.l7Slot}>{cell(r.key, d)}</View>)}
        </View>
      ))}
      <View style={s.keyRow}>
        <Text style={[T.meta, { fontWeight: '600' }]}>Nutrition</Text>
        <Key style={{ backgroundColor: TYPE_COLOR.nutrition }} label="On track" />
        <Key style={{ backgroundColor: 'rgba(195,163,85,0.55)' }} label="Neutral" />
        <Key style={{ backgroundColor: 'rgba(140,129,113,0.45)', borderColor: 'rgba(140,129,113,0.55)' }} label="Off track" />
        <Key style={{ borderStyle: 'dashed', borderColor: TYPE_COLOR.nutrition }} label="Not rated" />
      </View>
      {explained ? <View style={s.keyRow}><Key style={{ borderStyle: 'dashed', borderColor: C.text3 }} label="Planned training missed, life context recorded" /></View> : null}
    </Card>
  );
}
function Key({ style, label }: { style: object; label: string }) {
  return <View style={s.keyItem}><View style={[s.keySw, style]} /><Text style={T.meta}>{label}</Text></View>;
}

// ---- tiles and the sparkline ----
function ChallengeTile({ c, today }: { c: CzChallenge; today: string }) {
  const st = challengeState(c, today);
  const line = challengeTodayLine(useCzData(c).d, c);
  return (
    <>
      <Text style={s.czTitle} numberOfLines={1}>{String(c.title || 'Challenge')}</Text>
      <Text style={[T.meta, { fontSize: 11 }]}>{st.range}</Text>
      {st.phase === 'during'
        ? <Text style={[T.sub, { marginTop: S[2] }]}>Day <Text style={{ color: C.text, fontWeight: '700' }}>{st.day}</Text> of {st.total}</Text>
        : <Text style={[T.sub, { marginTop: S[2] }]}>{st.label}</Text>}
      <View style={s.czBarRow}>
        <View style={s.czBar}><View style={[s.czFill, { width: st.pct + '%' }]} /></View>
        <Text style={T.meta}>{st.pct + '%'}</Text>
      </View>
      {line ? <Text style={[T.meta, { marginTop: S[1] }, line.all && { color: C.gold }]}>{line.text}</Text> : null}
    </>
  );
}
function Spark({ values, color }: { values: number[]; color: string }) {
  const [w, setW] = useState(300);
  const h = 36, pad = 3, lo = Math.min(...values), hi = Math.max(...values), range = hi - lo || 1;
  const step = values.length > 1 ? (w - pad * 2) / (values.length - 1) : 0;
  const d = values.map((v, i) => (i ? 'L' : 'M') + (pad + i * step).toFixed(1) + ' ' + (h - pad - ((v - lo) / range) * (h - pad * 2)).toFixed(1)).join(' ');
  return (
    <View style={{ marginTop: S[3] }} onLayout={(e) => { const n = Math.round(e.nativeEvent.layout.width); if (n > 0 && n !== w) setW(n); }}>
      <Svg width={w} height={h}><Path d={d} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
    </View>
  );
}

const s = StyleSheet.create({
  kicker: { fontSize: 11, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase', color: C.text3, marginBottom: 3 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], paddingVertical: S[3] + 2 },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  sig: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 3 },
  sigDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.gold2, marginTop: 6 },
  ftStats: { flexDirection: 'row', flexWrap: 'wrap', marginTop: S[3], rowGap: S[3] },
  ftStat: { width: '33.3%', paddingRight: S[2] },
  ftN: { fontSize: 24, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] },
  stuckRow: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 52, paddingVertical: S[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  l7Row: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  l7Label: { width: 92, flexDirection: 'row', alignItems: 'center', gap: 8 },
  l7Letter: { width: 10, fontSize: 10.5, fontWeight: '600', color: C.text3 },
  l7Name: { fontSize: 12.5, color: C.text2 },
  l7Dow: { flex: 1, textAlign: 'center', fontSize: 11, color: C.text3 },
  l7Slot: { flex: 1, alignItems: 'center' },
  l7Cell: { width: 34, height: 34, maxWidth: '92%', borderRadius: 8, borderWidth: 1, borderColor: C.line2, backgroundColor: C.surface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  partialDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: TYPE_COLOR.nutrition },
  keyRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 4, marginTop: S[3] },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keySw: { width: 10, height: 10, borderRadius: 3, borderWidth: 1, borderColor: 'transparent' },
  freqRow: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: S[3] },
  freqN: { fontSize: 18, fontWeight: '600', color: C.text, minWidth: 24, textAlign: 'right', fontVariant: ['tabular-nums'] },
  freqT: { minWidth: 120 },
  pair: { flexDirection: 'row', gap: S[3], marginTop: S[6] },
  tile: { flex: 1, minHeight: 150, gap: 4 },
  tileK: { fontSize: 10, fontWeight: '600', letterSpacing: 2, textTransform: 'uppercase', color: C.text3, marginBottom: S[2] },
  tileEmpty: { color: C.gold, fontSize: 14, fontWeight: '600', marginTop: 'auto' },
  tileRule: { height: StyleSheet.hairlineWidth, backgroundColor: C.line2, marginVertical: S[2] },
  stepLine: { gap: 2 },
  stepN: { fontSize: 22, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'] },
  czTitle: { fontFamily: T.h2.fontFamily, fontSize: 17, color: C.text },
  czBarRow: { flexDirection: 'row', alignItems: 'center', gap: S[2], marginTop: S[2] },
  czBar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.surface3, overflow: 'hidden' },
  czFill: { height: 6, borderRadius: 3, backgroundColor: C.gold },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: S[2] },
  nums: { flexDirection: 'row', flexWrap: 'wrap', marginTop: S[3], rowGap: S[3] },
  num: { width: '50%', paddingRight: S[2] },
  numV: { fontSize: 24, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'], fontFamily: T.h2.fontFamily },
});
