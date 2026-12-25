// The quarter review (index.html openQuarterReviewSheet): the quarter in counts, each 90-day
// goal (and in Q4 each of the year's) achieved, carried over or dropped, next quarter's goals
// under the year goals they serve, and what the quarter taught him. One record per quarter,
// ledger_quarters/<q>; the choices are kept as a draft as he taps.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { saveQuarter } from '../data/reviews';
import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { Button, Chip, SectionHead, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { nextQuarterOf, quarterOf } from '../core/me';
import { GoalRec, QR_RESULT_LABEL, quarterDue } from '../core/goals';
import {
  QR_RESULTS, QuarterDoc, REVIEW_MAX, carryLabel, closeQuarterWrites, closedQuarter, closedText, draftedQuarter, newQuarterGoal, nextQuarterPlan, notedQuarter,
  qName, quarterGoalKicker, quarterGoalMeta, quarterReviewed, quarterSub, quarterSummary, undecidedText, underReview,
} from '../core/reviews';

export default function QuarterReview() {
  const p = useLocalSearchParams<{ q?: string }>();
  const { today } = useStore();
  const { loaded, goals, quarters } = useMe();
  if (!loaded) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Quarter review" onClose={() => router.back()} />
        <Text style={T.sub}>Loading…</Text>
      </View>
    );
  }
  const q = p.q && /^\d{4}-Q[1-4]$/.test(String(p.q)) ? String(p.q) : quarterDue(goals, quarters, today) || quarterOf(today);
  return <Form key={q} q={q} />;
}

function Form({ q }: { q: string }) {
  const { today, say } = useStore();
  const { quarters, ctx } = useMe();
  const rec = (quarters.find((x) => x.id === q) || null) as QuarterDoc | null;
  const d0 = (rec && rec.draft) || {};
  const [results, setResults] = useState<Record<string, string>>(() => ({ ...(d0.results || {}) }));
  const [notes, setNotes] = useState(() => String((rec && rec.notes) || d0.notes || ''));
  const [adds, setAdds] = useState<Record<string, string>>({});
  const done = quarterReviewed(rec);
  const goals = underReview(ctx, q);
  const nq = nextQuarterOf(q), nLabel = qName(nq);
  const now = () => new Date().toISOString();

  const tap = (id: string, v: string) => {
    const next = { ...results };
    if (next[id] === v) delete next[id]; else next[id] = v;
    setResults(next);
    saveQuarter(q, draftedQuarter(rec, next, notes, now()));
  };
  const add = (areaKey: string, label: string, parent: GoalRec | null) => {
    const key = areaKey + ':' + (parent ? parent.id : '');
    const title = String(adds[key] || '').trim();
    if (!title) return;
    setAdds((x) => ({ ...x, [key]: '' }));
    fb.setRecord('ledger_priorities', fb.newRecordId('ledger_priorities'), newQuarterGoal(title, areaKey, nq, parent ? parent.id : null, now()) as Record<string, unknown>);
    say(nLabel + ' goal added');
  };
  const close = () => {
    const t = now();
    const w = closeQuarterWrites(ctx, q, results, t);
    w.goals.forEach((g) => fb.setRecord('ledger_priorities', g.id, g));
    saveQuarter(q, closedQuarter(rec, w.list, notes, t));
    router.back();
    say(qName(q) + ' closed');
  };
  const saveNotes = () => { saveQuarter(q, notedQuarter(rec, notes, now())); router.back(); say('Saved'); };
  const later = () => { saveQuarter(q, draftedQuarter(rec, results, notes, now())); router.back(); say('Saved · finish it later'); };

  const undecided = done ? 0 : goals.filter((g) => !results[g.id]).length;
  const plan = nextQuarterPlan(ctx, q, results, !!done);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Quarter review" sub={quarterSub(q, today)} onClose={() => router.back()} />
        {done && done.at ? <Text style={s.done}>{'✓ ' + closedText(done.at)}</Text> : null}

        <View style={s.sec}>
          <SectionHead label="The quarter" />
          {quarterSummary(ctx, q).map((l) => <Text key={l.text} style={[s.line, l.quiet && { color: C.text3 }]}>{l.text}</Text>)}
        </View>

        <View style={s.sec}>
          <SectionHead label={done ? 'Decided' : 'Each goal'} />
          {done ? (
            (rec && rec.goals && rec.goals.length) ? rec.goals.map((x) => (
              <View key={x.id} style={s.row}>
                <Text style={[T.body, { flex: 1 }]}>{x.title || ''}</Text>
                <Text style={T.meta}>{QR_RESULT_LABEL[String(x.result)] || String(x.result || '')}</Text>
              </View>
            )) : <Text style={s.empty}>No goals were decided.</Text>
          ) : (
            <>
              {!goals.length ? <Text style={s.empty}>{'No 90-day goals for ' + qName(q) + '. Set the next quarter’s below.'}</Text> : null}
              {goals.map((g) => {
                const kicker = quarterGoalKicker(ctx, g);
                return (
                  <View key={g.id} style={s.goal}>
                    {kicker ? <Text style={s.kicker}>{kicker}</Text> : null}
                    <Text style={T.body}>{g.title || ''}</Text>
                    <Text style={[T.meta, { marginTop: 2 }]}>{quarterGoalMeta(ctx, g, q)}</Text>
                    <View style={s.chips}>
                      {QR_RESULTS.map((r) => <Chip key={r.v} title={r.v === 'carried' ? carryLabel(g, q) : r.l} on={results[g.id] === r.v} onPress={() => tap(g.id, r.v)} />)}
                    </View>
                  </View>
                );
              })}
            </>
          )}
        </View>

        <View style={s.sec}>
          <SectionHead label={'Next quarter · ' + nLabel} />
          {plan.map((a) => (
            <View key={a.key}>
              <Text style={s.areaHead}>{a.label}</Text>
              {a.groups.map((gr) => {
                const key = a.key + ':' + (gr.year ? gr.year.id : '');
                return (
                  <View key={key}>
                    {gr.year ? <Text style={s.yearGoal}>{gr.year.title || ''}</Text> : null}
                    {gr.rows.map((r, i) => (
                      <View key={i + r.title} style={[s.nextRow, gr.year && s.under]}>
                        <Text style={[T.sub, { flex: 1, color: C.text }]}>{r.title}</Text>
                        {r.tag ? <Text style={s.tag}>{r.tag}</Text> : null}
                      </View>
                    ))}
                    {gr.add ? (
                      <View style={[s.addRow, gr.year && s.under]}>
                        <TextInput
                          style={[s.input, { flex: 1 }]} maxLength={200} returnKeyType="done"
                          placeholder={'A ' + nLabel + ' goal' + (gr.year ? '' : ' for ' + a.label.toLowerCase())} placeholderTextColor={C.text3}
                          accessibilityLabel={'New ' + nLabel + ' goal' + (gr.year ? ' under ' + (gr.year.title || '') : '')}
                          value={adds[key] || ''} onChangeText={(v) => setAdds((x) => ({ ...x, [key]: v }))}
                          onSubmitEditing={() => add(a.key, a.label, gr.year)}
                        />
                        <Pressable accessibilityRole="button" accessibilityLabel={'Add ' + nLabel + ' goal'} onPress={() => add(a.key, a.label, gr.year)} style={({ pressed }) => [s.addBtn, pressed && { opacity: 0.7 }]}>
                          <Text style={s.addText}>+ Add</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>

        <View style={s.sec}>
          <SectionHead label="What the quarter taught you" />
          <TextInput
            style={[s.input, { minHeight: 96, marginTop: S[3], textAlignVertical: 'top' }]} multiline maxLength={REVIEW_MAX}
            placeholder="Optional: what worked, what to change" placeholderTextColor={C.text3} accessibilityLabel="What the quarter taught you"
            value={notes} onChangeText={setNotes}
          />
        </View>
        {undecided ? <Text style={s.hint}>{undecidedText(undecided)}</Text> : null}

        <Button title={done ? 'Save notes' : 'Close the quarter'} onPress={done ? saveNotes : close} style={{ marginTop: S[6] }} />
        {done ? null : <Button title="Finish later" kind="quiet" onPress={later} style={{ marginTop: S[2] }} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  sec: { marginTop: S[5] },
  done: { ...T.sub, color: C.gold, marginTop: S[2] } as object,
  line: { ...T.sub, color: C.text2, marginTop: S[2] } as object,
  empty: { ...T.sub, color: C.text3, marginTop: S[3] } as object,
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  goal: { paddingVertical: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  kicker: { ...T.label, fontSize: 11, marginBottom: 2 } as object,
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[2] },
  areaHead: { ...T.meta, color: C.text2, fontWeight: '600', marginTop: S[4] } as object,
  yearGoal: { ...T.body, marginTop: S[3] } as object,
  under: { marginLeft: S[4] },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 36 },
  tag: { ...T.meta, color: C.gold, fontSize: 12 } as object,
  addRow: { flexDirection: 'row', alignItems: 'center', gap: S[2], marginTop: S[2] },
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: S[3], minHeight: 44, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  addBtn: { minHeight: 44, paddingHorizontal: S[4], borderRadius: R.md, justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, backgroundColor: C.surface3 },
  addText: { color: C.text, fontSize: 15, fontWeight: '600' },
  hint: { ...T.meta, marginTop: S[4] } as object,
});
