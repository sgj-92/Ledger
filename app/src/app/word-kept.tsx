// Word kept, in full (core/wordKept.ts): the numbers and Claude's take, the things signed for again
// and again and not done, each weekday, and every signed day with what became of each item.
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useWordKept } from '../data/wordKept';
import { SectionHead, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { Card } from '../ui/me/parts';
import { WordKeptNumbers, WordKeptTakeView } from '../ui/me/WordKept';
import { relativeDayLabel } from '../core/dates';
import { WK_OUTCOME_LABEL, WkOutcome, wkSettled } from '../core/wordKept';

const MARK: Record<WkOutcome, string> = { kept: '✓', late: 'late', broken: '✕', moved: 'moved', deleted: 'deleted', pending: 'in grace' };

export default function WordKept() {
  const { summary, take, ask, askAgain } = useWordKept({ ask: false });
  const today = summary ? summary.to : '';
  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <SheetHead title="Word kept" sub="What you signed for, and what you did · 30 days" onClose={() => router.back()} />
      {!summary ? null : !summary.signedDays ? (
        <Text style={T.sub}>Sign Morning Prime and this starts counting.</Text>
      ) : (
        <>
          <Card>
            <WordKeptNumbers s={summary} />
            <WordKeptTakeView take={take} ask={ask} onAsk={askAgain} settled={wkSettled(summary)} />
          </Card>

          {summary.repeat.length ? (
            <>
              <SectionHead label="Repeat offenders" />
              <Card>
                {summary.repeat.map((r, i) => (
                  <View key={r.t + i} style={[st.row, i > 0 && st.rule]}>
                    <Text style={[T.body, { flex: 1 }]} numberOfLines={2}>{r.t}</Text>
                    <Text style={T.meta}>{'signed ' + r.signed + ', broken ' + r.broken}</Text>
                  </View>
                ))}
              </Card>
            </>
          ) : null}

          <SectionHead label="By weekday" value="kept, late included" />
          <Card>
            {summary.byWeekday.map((w) => {
              const p = w.items ? w.kept / w.items : 0;
              return (
                <View key={w.d} style={st.wd} accessibilityLabel={w.items ? w.d + ': ' + w.kept + ' of ' + w.items + ' kept' : w.d + ': nothing signed'}>
                  <Text style={[T.meta, st.wdName]}>{w.d}</Text>
                  <View style={st.track}>
                    {w.items ? <View style={[st.fill, { width: Math.max(4, Math.round(p * 100)) + '%' }, p < 0.5 && { backgroundColor: C.danger }]} /> : null}
                  </View>
                  <Text style={[T.meta, st.wdN]}>{w.items ? w.kept + '/' + w.items : '—'}</Text>
                </View>
              );
            })}
          </Card>

          <SectionHead label="Each signed day" />
          {summary.days.map((d) => {
            const done = d.items.filter((x) => x.outcome === 'kept' || x.outcome === 'late').length;
            return (
              <Card key={d.date} style={{ marginBottom: S[3] }}>
                <View style={st.dayHead}>
                  <Text style={[T.body, { fontWeight: '600', flex: 1 }]}>{relativeDayLabel(d.date, today)}</Text>
                  <Text style={T.meta}>{done + ' of ' + d.items.length}</Text>
                </View>
                {d.items.map((x, i) => {
                  const bad = x.outcome === 'broken' || x.outcome === 'moved' || x.outcome === 'deleted';
                  return (
                    <View key={x.k + i} style={st.item} accessibilityLabel={x.t + ': ' + WK_OUTCOME_LABEL[x.outcome]}>
                      <Text style={[T.sub, { flex: 1 }, bad && { color: C.text }]} numberOfLines={2}>{x.t || 'Untitled'}</Text>
                      <Text style={[st.mark, x.outcome === 'kept' && { color: C.good }, x.outcome === 'late' && { color: C.gold }, bad && { color: C.danger }]}>{MARK[x.outcome]}</Text>
                    </View>
                  );
                })}
              </Card>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: S[4], paddingBottom: S[8] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 44 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  wd: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 30 },
  wdName: { width: 34 },
  wdN: { width: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },
  track: { flex: 1, height: 8, borderRadius: R.sm, backgroundColor: C.surface2, overflow: 'hidden' },
  fill: { height: 8, borderRadius: R.sm, backgroundColor: C.gold },
  dayHead: { flexDirection: 'row', alignItems: 'center', marginBottom: S[1] },
  item: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 32 },
  mark: { fontSize: 13, fontWeight: '600', color: C.text3, minWidth: 56, textAlign: 'right' },
});
