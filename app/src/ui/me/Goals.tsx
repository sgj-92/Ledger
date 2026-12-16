// Goals (index.html renderFocus): where am I going? This week (the goal line, outcomes and the
// reviews), the goals by area with their 90-day goals, the closed ones, focus areas, the target
// weight, and Settings. The rules are core/goals.ts; the reviews themselves stay Ledger's.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';

import { useStore } from '../../data/store';
import { useMe } from '../../data/meStore';
import { openInLedger } from '../../data/links';
import { SectionHead } from '../parts';
import { C, R, S, T } from '../theme';
import type { MeGo } from './nav';
import { Card, Dot, LinkText, MeHeader, ms } from './parts';
import { EVIDENCE_WITH_DETAIL, TYPE_COLOR, dailyWeights, latestWeight, weekStart, weightGap } from '../../core/me';
import {
  GOAL_AREA_LABEL, GoalRec, REVIEWS, areaRows, closedGoals, goalHorizon, goalKicker, goalLineText, goalSignals, goalStatus,
  personalReviewWeek, quarterDue, reviewsDue, weekReview,
} from '../../core/goals';
import { weekOutcomes } from '../../core/plan';

export const FOCUS_CATEGORIES = [
  { key: 'technique', label: 'Technique', color: TYPE_COLOR.cardio }, { key: 'footwork', label: 'Footwork', color: C.gold },
  { key: 'physical', label: 'Physical', color: TYPE_COLOR.resistance }, { key: 'general', label: 'General', color: TYPE_COLOR.weight },
];
const EMPTY: Record<string, string> = { business: 'Where is the business going this year?', personal: 'Where is life outside work going this year?' };

export function MeGoals({ switcher, onGo }: { switcher: React.ReactNode; jump?: MeGo | null; onGo: (g: MeGo) => void }) {
  const { today } = useStore();
  const me = useMe();
  const { ctx, goals, focus, so } = me;
  const [closedOpen, setClosedOpen] = useState(false);
  const ws = weekStart(today, so);
  const active = goals.filter((g) => goalStatus(g) === 'active');
  const closed = useMemo(() => closedGoals(goals), [goals]);
  const latest = useMemo(() => latestWeight(dailyWeights(me.sessions)), [me.sessions]);

  const newGoal = (params: Record<string, string>) => router.push({ pathname: '/goal-edit', params });

  return (
    <ScrollView contentContainerStyle={ms.scroll}>
      <MeHeader kicker="Goals" title="Direction" switcher={switcher} />

      {active.length ? <WeekCard ws={ws} /> : null}

      {(['business', 'personal'] as const).map((area) => {
        const rows = areaRows(ctx, area);
        return (
          <View key={area}>
            <SectionHead
              label={GOAL_AREA_LABEL[area]}
              right={(
                <Pressable accessibilityRole="button" accessibilityLabel={'Add a ' + area + ' goal'} hitSlop={10} onPress={() => newGoal({ area })} style={s.plus}>
                  <Text style={s.plusText}>+ Goal</Text>
                </Pressable>
              )}
            />
            {rows.length ? (
              <Card style={{ paddingVertical: S[1] }}>
                {rows.map((r, i) => <GoalRow key={r.g.id} g={r.g} child={r.child} first={i === 0} onGo={onGo} />)}
              </Card>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => newGoal({ area })} style={s.emptyCard}>
                <Text style={T.why}>{EMPTY[area]}</Text>
              </Pressable>
            )}
          </View>
        );
      })}

      {closed.length ? (
        <View style={{ marginTop: S[5] }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: closedOpen }} onPress={() => setClosedOpen((v) => !v)} style={s.disclosure}>
            <Text style={T.sub}>{(closedOpen ? '▾ ' : '▸ ') + 'Achieved and dropped · ' + closed.length}</Text>
          </Pressable>
          {closedOpen ? (
            <Card style={{ paddingVertical: S[1] }}>
              {closed.map((g, i) => <GoalRow key={g.id} g={g} child={false} first={i === 0} onGo={onGo} />)}
            </Card>
          ) : null}
        </View>
      ) : null}

      <SectionHead label="Active focus" />
      <Text style={[T.meta, { marginTop: -S[1], marginBottom: S[3] }]}>What you’re practising now. It can support a goal, but doesn’t have to.</Text>
      <Card style={{ paddingVertical: S[1] }}>
        {focus.filter((f) => !f.done).map((f, i) => <FocusRow key={f.id} f={f} goals={goals} first={i === 0} />)}
        {!focus.some((f) => !f.done) ? <Text style={ms.empty}>No active focus areas</Text> : null}
        <LinkText title="+ Add focus area" onPress={() => router.push('/focus-area')} style={{ marginTop: S[1] }} />
      </Card>
      {focus.some((f) => f.done) ? (
        <>
          <SectionHead label="Completed" />
          <Card style={{ paddingVertical: S[1] }}>
            {focus.filter((f) => f.done).map((f, i) => <FocusRow key={f.id} f={f} goals={goals} first={i === 0} />)}
          </Card>
        </>
      ) : null}

      <SectionHead label="Targets" />
      <Card onPress={() => router.push('/target-weight')} label="Target weight">
        <View style={{ flexDirection: 'row', gap: S[4] }}>
          <View style={ms.stat}>
            <Text style={ms.statN}>{me.targetWeightKg != null ? me.targetWeightKg + 'kg' : 'Not set'}</Text>
            <Text style={T.meta}>Target weight</Text>
          </View>
          <View style={ms.stat}>
            <Text style={ms.statN}>{latest != null ? latest + 'kg' : '—'}</Text>
            <Text style={T.meta}>
              {latest == null ? 'No weight logged yet' : 'Current' + (me.targetWeightKg != null ? ' (' + weightGap(latest, me.targetWeightKg).replace(/^at target$/, 'At target') + ')' : '')}
            </Text>
          </View>
        </View>
      </Card>

      <SectionHead label="Settings" />
      <Card style={{ paddingVertical: S[1] }}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} style={s.row}>
          <Text style={[T.body, { flex: 1 }]}>Reminders and updates</Text><Text style={ms.chev}>›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => openInLedger()} style={[s.row, s.divider]}>
          <Text style={[T.body, { flex: 1 }]}>Appearance, routines and wind-down</Text><Text style={T.meta}>In Ledger</Text>
        </Pressable>
      </Card>
      <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} style={s.footer}>
        <Text style={T.meta}>Ledger Native {Constants.expoConfig?.version ?? ''}</Text>
      </Pressable>
    </ScrollView>
  );
}

// This week: does the work move a goal, the week's outcomes, and the reviews done or due
function WeekCard({ ws }: { ws: string }) {
  const { today } = useStore();
  const me = useMe();
  const { ctx, weeks, so, goals, quarters } = me;
  const line = goalLineText(ctx, ws, null);
  const outs = weekOutcomes(weeks[ws]);
  const done = outs.filter((o) => o.result === 'done').length;
  const due = reviewsDue(weeks, today, new Date().getHours(), so);
  const pws = personalReviewWeek(weeks, today, so);
  const q = quarterDue(goals, quarters, today);
  const chips = [
    { area: 'business', ws },
    { area: 'personal', ws: pws },
  ].map((x) => ({ ...x, done: !!weekReview(weeks, x.ws, x.area), due: due.some((d) => d.area === x.area && d.ws === x.ws) }));
  return (
    <Card style={{ marginTop: S[4] }}>
      <Text style={T.label}>This week</Text>
      {line ? (
        <View style={{ flexDirection: 'row', gap: S[3], marginTop: S[3] }}>
          <Target />
          <View style={{ flex: 1 }}>
            <Text style={T.body}>{line.main}</Text>
            {line.idle ? <Text style={[T.meta, { marginTop: 2 }]}>{line.idle}</Text> : null}
          </View>
        </View>
      ) : null}
      <Pressable accessibilityRole="button" onPress={() => router.navigate('/plan')} style={[s.row, { marginTop: S[2] }]}>
        <Text style={[T.body, { flex: 1 }]}>Outcomes</Text>
        <Text style={T.sub}>{outs.length ? done + ' of ' + outs.length + ' done' : 'None set yet'}</Text>
        <Text style={ms.chev}>›</Text>
      </Pressable>
      <View style={s.chips}>
        {chips.map((c) => (
          <ReviewChip key={c.area} title={REVIEWS[c.area].title} done={c.done} due={c.due} onPress={() => router.push({ pathname: '/review', params: { area: c.area, ws: c.ws } })} />
        ))}
        {q ? <ReviewChip title="Quarter review" done={false} due onPress={() => router.push({ pathname: '/quarter-review', params: { q } })} /> : null}
      </View>
    </Card>
  );
}

function ReviewChip({ title, done, due, onPress }: { title: string; done: boolean; due: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={title + (done ? ', done' : due ? ', due now' : '')} onPress={onPress}
      style={({ pressed }) => [s.chip, done && s.chipDone, due && !done && s.chipDue, pressed && { opacity: 0.7 }]}
    >
      <Text style={[s.chipText, done && { color: C.ink }, due && !done && { color: C.gold }]}>{(done ? '✓ ' : '') + title + (due && !done ? ' →' : '')}</Text>
    </Pressable>
  );
}

export function Target({ size = 18 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: C.gold, alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
      <View style={{ width: size / 3, height: size / 3, borderRadius: size / 6, backgroundColor: C.gold }} />
    </View>
  );
}

export function GoalRow({ g, child, first, onGo, lean }: { g: GoalRec; child: boolean; first: boolean; onGo?: (go: MeGo) => void; lean?: boolean }) {
  const { ctx } = useMe();
  const st = goalStatus(g);
  const kicker = goalKicker(ctx, g);
  const signals = st === 'active' && !lean ? goalSignals(ctx, g) : [];
  const why = !child && !lean ? String(g.why || g.note || '').trim() : '';
  const hasDetail = !!g.evidenceType && EVIDENCE_WITH_DETAIL.includes(String(g.evidenceType));
  return (
    <Pressable
      accessibilityRole="button" onPress={() => router.push({ pathname: '/goal', params: { id: g.id } })}
      style={({ pressed }) => [s.goal, !first && s.divider, child && s.child, pressed && { opacity: 0.75 }]}
    >
      {kicker ? <Text style={s.kicker}>{kicker}</Text> : null}
      <Text style={[T.body, { fontWeight: '600' }, st !== 'active' && { color: C.text2 }]}>{g.title || 'Untitled goal'}</Text>
      {why ? <Text style={[T.why, { marginTop: 2 }]} numberOfLines={2}>{why}</Text> : null}
      {signals.map((l, i) => (
        <View key={i} style={s.signal}>
          <View style={{ marginTop: 6 }}><Dot color={l.quiet ? C.text3 : C.gold2} size={5} /></View>
          <Text style={[T.meta, { flex: 1, color: l.quiet ? C.text3 : C.text2 }]}>{l.text}</Text>
        </View>
      ))}
      {st === 'active' && !lean && (hasDetail || (goalHorizon(g) === 'year' && g.area)) ? (
        <View style={{ flexDirection: 'row', gap: S[4] }}>
          {hasDetail && onGo ? <LinkText title="View progress →" onPress={() => onGo({ sub: 'stats', detail: String(g.evidenceType) })} /> : null}
          {goalHorizon(g) === 'year' && g.area ? (
            <LinkText title="+ 90-day goal" onPress={() => router.push({ pathname: '/goal-edit', params: { area: String(g.area), horizon: 'quarter', parentId: g.id } })} />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

function FocusRow({ f, goals, first }: { f: { id: string; category?: string; text?: string; done?: boolean; priorityId?: string | null }; goals: GoalRec[]; first: boolean }) {
  const cat = FOCUS_CATEGORIES.find((c) => c.key === f.category) || FOCUS_CATEGORIES[3];
  const sup = f.priorityId ? goals.find((g) => g.id === f.priorityId) : null;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/focus-area', params: { id: f.id } })} style={[s.goal, !first && s.divider, f.done && { opacity: 0.6 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Dot color={cat.color} size={5} /><Text style={s.kicker}>{cat.label}</Text></View>
      <Text style={[T.body, f.done && { textDecorationLine: 'line-through', color: C.text2 }]}>{f.text}</Text>
      {sup ? <Text style={[T.meta, { marginTop: 2 }]}>Supports: {sup.title}</Text> : null}
    </Pressable>
  );
}

export const s = StyleSheet.create({
  plus: { minHeight: 32, justifyContent: 'center' },
  plusText: { color: C.gold, fontSize: 14, fontWeight: '600' },
  emptyCard: { borderRadius: R.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line2, padding: S[4] },
  disclosure: { minHeight: 44, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 48 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  goal: { paddingVertical: S[3] },
  child: { marginLeft: S[4], paddingLeft: S[3], borderLeftWidth: 2, borderLeftColor: C.line2 },
  kicker: { ...T.label, fontSize: 11, marginBottom: 3 } as object,
  signal: { flexDirection: 'row', gap: S[2], marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[3] },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: C.line2, justifyContent: 'center' },
  chipDone: { backgroundColor: C.gold, borderColor: C.gold },
  chipDue: { borderColor: C.gold },
  chipText: { color: C.text2, fontSize: 14, fontWeight: '500' },
  footer: { alignItems: 'center', paddingVertical: S[6] },
});
