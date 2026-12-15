// A goal's page (index.html openGoalPage): why it matters, its 90-day goals or the year goal
// it's part of, the measure (a number he adds to, his weight, or the records it counts), effort
// by week, and its history in the weeks' outcomes and reviews. Live while open.
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { openInLedger } from '../data/links';
import { Button, SectionHead, SheetHead } from '../ui/parts';
import { Bars, Legend, LineChart } from '../ui/me/charts';
import { Dot, LinkText, ms } from '../ui/me/parts';
import { meGo } from '../ui/me/nav';
import { C, R, S, T } from '../ui/theme';
import { addDays, relativeDayLabel } from '../core/dates';
import { EVIDENCE_WITH_DETAIL, longDate, quarterLabel, shortDate, weekStart } from '../core/me';
import {
  GoalRec, QR_RESULT_LABEL, REVIEWS, effortCaption, fmtMeasure, fmtSeries, goalArea, goalById, goalChartPoints, goalEffortWeeks, goalHistory,
  goalHorizon, goalMeasure, goalMovementText, goalPageKicker, goalPeriod, goalQuarterResults, goalRecordKeys, goalSeries, goalStatus,
  goalTimeText, goalValues, measureLine, prioritySignals, resultLabel, reviewExcerpt, valuesWith, byGoalOrder,
} from '../core/goals';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function GoalPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { today, say } = useStore();
  const me = useMe();
  const { ctx, goals, quarters, so } = me;
  const p = goalById(ctx, String(id));
  const [val, setVal] = useState('');
  const [showAll, setShowAll] = useState(false);

  const effort = useMemo(() => (p ? goalEffortWeeks(ctx, p, 8) : []), [ctx, p]);
  const hist = useMemo(() => (p ? goalHistory(ctx, p) : []), [ctx, p]);
  const qres = useMemo(() => (p ? goalQuarterResults(quarters, p) : []), [quarters, p]);

  if (!p) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Goal" onClose={() => router.back()} />
        <Text style={T.sub}>{goals.length ? 'This goal has been deleted.' : 'Loading…'}</Text>
      </View>
    );
  }
  const g: GoalRec = p;
  const st = goalStatus(g), hz = goalHorizon(g), area = goalArea(ctx, g), m = goalMeasure(g);
  const why = String(g.why || g.note || '').trim();
  const edit = () => router.push({ pathname: '/goal-edit', params: { id: g.id } });
  const progress = (key: string) => { router.back(); meGo({ sub: 'stats', detail: key }); };
  const periodLine = [goalMovementText(ctx, g), goalTimeText(g, today, false)].filter(Boolean).join(' · ');
  const sig = prioritySignals(ctx, g).filter((l) => !/linked action/.test(l.text) || g.evidenceType === 'actions');
  const series = goalSeries(ctx, g);
  const pts = series ? goalChartPoints(ctx, g, series).map((x) => ({ date: x.date, value: x.value })) : [];
  const kids = hz === 'year' ? goals.filter((q) => goalHorizon(q) === 'quarter' && q.parentId === g.id && goalStatus(q) === 'active').sort(byGoalOrder(today)) : [];
  const parent = hz === 'quarter' ? goalById(ctx, g.parentId) : null;
  const thisWs = weekStart(today, so);

  function addValue() {
    const n = Number(val.replace(/,/g, '').trim());
    if (val.trim() === '' || !isFinite(n)) return;
    fb.patchRecord('ledger_priorities', g.id, { values: valuesWith(g, n, today) });
    setVal('');
    say('Value saved');
  }

  const kid = (q: GoalRec, kicker: string) => {
    const ml = measureLine(q);
    return (
      <Pressable key={q.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/goal', params: { id: q.id } })} style={({ pressed }) => [s.kid, pressed && { opacity: 0.7 }]}>
        <View style={{ flex: 1 }}>
          <Text style={s.kicker}>{kicker}</Text>
          <Text style={T.body}>{q.title}</Text>
          {ml ? <Text style={T.meta}>{ml.text}</Text> : null}
        </View>
        <Text style={ms.chev}>›</Text>
      </Pressable>
    );
  };

  const totR = effort.reduce((a, w) => a + w.recs, 0), totA = effort.reduce((a, w) => a + w.done, 0), open = effort.length ? effort[effort.length - 1].open : 0;
  const keys = goalRecordKeys(ctx, g);
  const recLabel = keys.length === 1 && keys[0] === 'nutrition' ? 'On-track days' : 'Sessions';
  const legend: { color: string; label: string; outline?: boolean }[] = [];
  if (totR) legend.push({ color: C.text2, label: recLabel });
  if (totR && totA) legend.push({ color: C.gold, label: 'Actions' });
  if (open) legend.push({ color: C.gold, label: 'Still planned this week', outline: true });
  if (legend.length && !totR) legend.unshift({ color: C.gold, label: 'Done' });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={g.title || 'Untitled goal'} sub={goalPageKicker(ctx, g)} onClose={() => router.back()} />
        {st !== 'active' ? (
          <Text style={[T.sub, { color: st === 'achieved' ? C.good : C.text2 }]}>
            {(st === 'achieved' ? '✓ Achieved' : '× Dropped') + (g.closedAt ? ' ' + longDate(String(g.closedAt).slice(0, 10)) : '')}
          </Text>
        ) : null}

        {why ? <Text style={[T.why, { fontSize: 16, lineHeight: 22 }]}>{why}</Text> : <LinkText title="+ Why it matters" onPress={edit} />}

        {hz === 'year' ? (
          <>
            <SectionHead
              label="90-day goals"
              right={st === 'active' && area ? (
                <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push({ pathname: '/goal-edit', params: { area, horizon: 'quarter', parentId: g.id } })}>
                  <Text style={s.link}>+ 90-day goal</Text>
                </Pressable>
              ) : undefined}
            />
            {kids.map((q) => kid(q, quarterLabel(goalPeriod(q, today), today)))}
            {!kids.length ? <Text style={ms.empty}>What does this quarter deliver towards it? A 90-day goal or two makes the year concrete.</Text> : null}
          </>
        ) : parent ? (
          <>
            <SectionHead label="Part of" />
            {kid(parent, 'This year' + (goalPeriod(parent, today) !== today.slice(0, 4) ? ' · ' + goalPeriod(parent, today) : ''))}
          </>
        ) : null}

        {m ? (
          <>
            <SectionHead label="Measure" />
            <Text style={T.body}>{(measureLine(g) || { text: '' }).text}</Text>
            {periodLine ? <Text style={[T.meta, { marginTop: 2 }]}>{periodLine}</Text> : null}
            {pts.length && series ? (
              <View style={{ marginTop: S[3] }}>
                <LineChart
                  points={pts} target={series.target} targetLabel={series.target != null ? 'Target ' + fmtSeries(series.target, series) : undefined}
                  fmt={(v) => fmtSeries(v, series)} labelLast height={150} a11y={'Chart of ' + (g.title || 'the goal')}
                />
              </View>
            ) : <Text style={ms.empty}>No values yet. Add today’s and the chart starts.</Text>}
            {st === 'active' ? (
              <View style={s.addRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>{'Value today' + (m.unit ? ' (' + m.unit + ')' : '')}</Text>
                  <TextInput
                    style={s.input} value={val} onChangeText={setVal} keyboardType="decimal-pad" returnKeyType="done" onSubmitEditing={addValue}
                    accessibilityLabel={'Value today' + (m.unit ? ' in ' + m.unit : '')} placeholderTextColor={C.text3}
                  />
                </View>
                <Button title="Add" kind="quiet" onPress={addValue} disabled={!val.trim()} style={{ alignSelf: 'flex-end' }} />
              </View>
            ) : null}
            {goalValues(g).slice(-5).reverse().map((v) => (
              <View key={v.date} style={s.valueRow}>
                <Text style={[T.body, { fontVariant: ['tabular-nums'] }]}>{fmtMeasure(Number(v.value), m.unit)}</Text>
                <Text style={T.meta}>{(v.date >= addDays(today, -6) ? relativeDayLabel(v.date, today) : shortDate(v.date)) + (v.note ? ' · ' + v.note : '')}</Text>
              </View>
            ))}
          </>
        ) : g.evidenceType === 'weight' && st === 'active' ? (
          <>
            <SectionHead label="Weight" />
            {sig[0] ? <Text style={T.body}>{sig[0].text}</Text> : null}
            {periodLine ? <Text style={[T.meta, { marginTop: 2 }]}>{periodLine}</Text> : null}
            {pts.length && series ? (
              <View style={{ marginTop: S[3] }}>
                <LineChart
                  points={pts} target={series.target} targetLabel={series.target != null ? 'Target ' + fmtSeries(series.target, series) : undefined}
                  fmt={(v) => fmtSeries(v, series)} labelLast height={150} a11y="Weight over the goal's period"
                />
              </View>
            ) : <Text style={ms.empty}>No weigh-ins yet. Log one and the line starts.</Text>}
            <LinkText title="View progress →" onPress={() => progress('weight')} />
          </>
        ) : g.evidenceType && st === 'active' ? (
          <>
            <SectionHead label="Evidence" />
            {sig.map((l, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: S[2], marginTop: 4 }}>
                <View style={{ marginTop: 7 }}><Dot color={l.quiet ? C.text3 : C.gold2} size={5} /></View>
                <Text style={[T.sub, { flex: 1 }, l.quiet && { color: C.text3 }]}>{l.text}</Text>
              </View>
            ))}
            {periodLine ? <Text style={[T.meta, { marginTop: S[2] }]}>{periodLine}</Text> : null}
            {EVIDENCE_WITH_DETAIL.includes(String(g.evidenceType)) ? <LinkText title="View progress →" onPress={() => progress(String(g.evidenceType))} /> : null}
          </>
        ) : st === 'active' ? (
          <>
            <SectionHead label="Measure" />
            <Text style={T.meta}>{goalTimeText(g, today, false)}</Text>
            <Text style={ms.empty}>Not measured. That’s fine; the effort below still shows.</Text>
            <LinkText title="+ Add a number to track" onPress={edit} />
          </>
        ) : null}

        <SectionHead label="Effort by week" />
        <Text style={T.sub}>{effortCaption(ctx, g, effort)}</Text>
        <View style={{ marginTop: S[3] }}>
          <Bars
            height={130}
            cols={effort.map((w, i) => ({
              key: w.ws,
              label: i === effort.length - 1 ? 'This wk' : (effort.length - 1 - i) % 2 === 0 ? shortDate(w.ws) : '',
              top: w.recs + w.done ? String(w.recs + w.done) + (w.open ? '+' + w.open : '') : w.open ? '+' + w.open : '',
              segs: [{ v: w.recs, color: C.text2 }, { v: w.done, color: C.gold }, { v: w.open, color: C.gold, outline: true }],
            }))}
          />
        </View>
        {legend.length ? <Legend items={legend} /> : null}

        <SectionHead label="History" />
        {qres.map((x) => (
          <View key={x.q} style={s.valueRow}>
            <Text style={[T.body, { flex: 1 }]}>{'Quarter review · ' + quarterLabel(x.q, today)}</Text>
            <Text style={T.meta}>{QR_RESULT_LABEL[x.result] || x.result}</Text>
          </View>
        ))}
        {!hist.length && !qres.length ? <Text style={ms.empty}>Nothing yet. The weeks’ outcomes for it and what the reviews say will build up here.</Text> : null}
        {(showAll ? hist : hist.slice(0, 6)).map((h) => (
          <View key={h.ws} style={{ marginTop: S[3] }}>
            <Text style={s.kicker}>{h.ws === thisWs ? 'This week' : 'Week of ' + Number(h.ws.slice(8)) + ' ' + MONTHS[Number(h.ws.slice(5, 7)) - 1]}</Text>
            {h.outs.map((o) => (
              <View key={o.id} style={s.valueRow}>
                <Text style={[T.body, { flex: 1 }]}>{o.text}</Text>
                <Text style={[T.meta, o.result ? { color: C.text2 } : null]}>{o.result ? resultLabel(o.result) : h.ws === thisWs ? 'Open' : 'No result'}</Text>
              </View>
            ))}
            {h.revs.map((x) => (
              <Pressable key={x.area} accessibilityRole="button" onPress={() => openInLedger({ open: x.area === 'business' ? 'review-business' : 'review-personal' })} style={s.review}>
                <Text style={[T.meta, { color: C.text2, fontWeight: '600' }]}>{REVIEWS[x.area].title}</Text>
                <Text style={T.sub}>{reviewExcerpt(x.r) || 'Approved, no notes'}</Text>
              </Pressable>
            ))}
          </View>
        ))}
        {!showAll && hist.length > 6 ? <LinkText title={'Show all ' + hist.length + ' weeks'} onPress={() => setShowAll(true)} /> : null}

        <Button title="Edit goal" kind="quiet" onPress={edit} style={{ marginTop: S[7] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  kicker: { ...T.label, fontSize: 11, marginBottom: 3 } as object,
  link: { color: C.gold, fontSize: 14, fontWeight: '600' },
  kid: { flexDirection: 'row', alignItems: 'center', paddingVertical: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line2 },
  label: { ...T.label, marginBottom: S[2] } as object,
  addRow: { flexDirection: 'row', gap: S[3], marginTop: S[4] },
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 17, paddingHorizontal: S[4], minHeight: 50, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  valueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S[3], minHeight: 40, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  review: { paddingVertical: S[2], gap: 2 },
});
