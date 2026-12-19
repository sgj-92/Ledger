// Me → Progress: Word kept (core/wordKept.ts) — what was signed for at Morning Prime against what
// happened, over 30 days, with Claude's blunt take. Tapping it opens the full history (/word-kept).
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useWordKept, WkAsk, WordKeptTake } from '../../data/wordKept';
import { WordKeptSummary, wkLines, wkSettled } from '../../core/wordKept';
import { SectionHead } from '../parts';
import { C, S, T } from '../theme';
import { Card } from './parts';

const hm = (iso: string) => {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '';
  const pad = (n: number) => (n < 10 ? '0' : '') + n;
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
};

export function WordKeptCard() {
  const { summary, take, ask, askAgain } = useWordKept({ ask: true });
  if (!summary) return null;
  return (
    <>
      <SectionHead label="Word kept" value="last 30 days" />
      {summary.signedDays ? (
        <Card onPress={() => router.push('/word-kept')} label="Word kept: open the history">
          <WordKeptNumbers s={summary} />
          <WordKeptTakeView take={take} ask={ask} onAsk={askAgain} settled={wkSettled(summary)} />
        </Card>
      ) : (
        <Card>
          <Text style={T.sub}>Sign Morning Prime and this starts counting.</Text>
        </Card>
      )}
    </>
  );
}

export function WordKeptNumbers({ s }: { s: WordKeptSummary }) {
  const l = wkLines(s);
  return (
    <View>
      <View style={st.top}>
        <Text style={[st.big, s.rate != null && s.rate < 50 && { color: C.danger }]} accessibilityLabel={s.rate != null ? s.rate + ' percent kept' : 'Nothing settled yet'}>
          {s.rate != null ? s.rate + '%' : '—'}
        </Text>
        <View style={{ flex: 1 }}>
          <Text style={T.body}>{l.headline}</Text>
          <Text style={[T.meta, { marginTop: 2 }]}>{l.split}</Text>
        </View>
      </View>
      <Text style={[T.sub, { marginTop: S[2] }]}>{l.streak}</Text>
      {s.pending ? <Text style={[T.meta, { marginTop: 2 }]}>{s.pending + ' still in grace'}</Text> : null}
      {s.noList ? <Text style={[T.meta, { marginTop: 2 }]}>{s.noList + (s.noList === 1 ? ' signed day' : ' signed days') + ' from before the list was kept, not counted'}</Text> : null}
    </View>
  );
}

export function WordKeptTakeView({ take, ask, onAsk, settled }: { take: WordKeptTake | null; ask: WkAsk; onAsk: () => void; settled: number }) {
  return (
    <View style={st.take}>
      {take ? <Text style={T.body}>{take.text}</Text> : null}
      {!take && ask === 'busy' ? <Text style={T.meta}>Claude is reading it…</Text> : null}
      {!take && ask === 'unavailable' ? <Text style={T.meta}>Claude’s take isn’t available yet.</Text> : null}
      {!take && ask === 'idle' && settled < 3 ? <Text style={T.meta}>Claude has its say once a few days are settled.</Text> : null}
      <View style={st.takeFoot}>
        {take ? <Text style={[T.meta, { flex: 1 }]}>{'Claude' + (hm(take.at) ? ' · ' + hm(take.at) : '')}</Text> : <View style={{ flex: 1 }} />}
        {take && ask === 'unavailable' ? <Text style={[T.meta, { marginRight: S[3] }]}>Couldn’t ask again</Text> : null}
        <Pressable accessibilityRole="button" onPress={onAsk} disabled={ask === 'busy'} hitSlop={10} style={st.again}>
          <Text style={{ color: ask === 'busy' ? C.text3 : C.gold, fontWeight: '600', fontSize: 14 }}>{ask === 'busy' ? 'Asking…' : 'Ask again'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: S[3] },
  big: { fontSize: 40, fontWeight: '600', color: C.text, fontVariant: ['tabular-nums'], minWidth: 84 },
  take: { marginTop: S[3], paddingTop: S[3], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  takeFoot: { flexDirection: 'row', alignItems: 'center', marginTop: S[2], minHeight: 32 },
  again: { minHeight: 32, justifyContent: 'center' },
});
