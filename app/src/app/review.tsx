// The Friday (business) and Sunday (personal) reviews (index.html openWeekReviewSheet): each of
// the week's outcomes marked done, partly or not, what the week shows in counts, this week's
// value for each measured goal, and the review in his words. "Approve review" saves it (and,
// on Sunday, offers to plan the coming week); "Save and finish later" keeps it as a draft.
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { saveWeek } from '../data/reviews';
import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { useList } from '../data/live';
import { Button, Chip, SectionHead, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { addDays } from '../core/dates';
import type { Plan } from '../core/types';
import { Conv, MatterRec } from '../core/commsCentre';
import { WeekOutcome, outcomesWith } from '../core/plan';
import { personalReviewWeek, reviewWeekFor, weekReview } from '../core/goals';
import {
  OUTCOME_CHOICES, REVIEW_FIELDS, REVIEW_MAX, REVIEW_META, ReviewFields, WeekDoc, approvedText, approvedWeek, draftedWeek, evidenceNotes, evidenceTiles,
  fillFromDraft, measureGoals, measureLabel, measurePlaceholder, measureWrites, openToggleText, outcomeMetaText, reviewClaudeMessage, reviewEnd,
  reviewEvidence, reviewOutcomes, reviewSub, reviewText, seedFields, weekDraft,
} from '../core/reviews';

export default function Review() {
  const p = useLocalSearchParams<{ area?: string; ws?: string }>();
  const area = p.area === 'personal' ? 'personal' : 'business';
  const { today } = useStore();
  const { loaded, weeks, so } = useMe();
  const [next, setNext] = useState<string | null>(null);
  const R0 = REVIEW_META[area];
  if (next) return <NextWeek ws={next} />;
  if (!loaded) {
    return (
      <View style={s.wrap}>
        <SheetHead title={R0.title} onClose={() => router.back()} />
        <Text style={T.sub}>Loading…</Text>
      </View>
    );
  }
  const ws = p.ws ? String(p.ws) : area === 'personal' ? personalReviewWeek(weeks, today, so) : reviewWeekFor('business', today, so);
  return <Form key={area + ws} area={area} ws={ws} onNext={() => setNext(ws)} />;
}

// Sunday plans the coming week
function NextWeek({ ws }: { ws: string }) {
  return (
    <View style={s.wrap}>
      <SheetHead title="Review saved" sub="Now set up the coming week: what will it move on each goal?" onClose={() => router.back()} />
      <Button title="Plan next week" onPress={() => { router.back(); router.navigate({ pathname: '/plan', params: { week: addDays(ws, 7) } }); }} style={{ marginTop: S[4] }} />
      <Button title="Not now" kind="quiet" onPress={() => router.back()} style={{ marginTop: S[2] }} />
    </View>
  );
}

function Form({ area, ws, onNext }: { area: string; ws: string; onNext: () => void }) {
  const { today, say } = useStore();
  const { weeks, goals, ctx } = useMe();
  const R0 = REVIEW_META[area];
  const week = (weeks[ws] || null) as WeekDoc | null;
  const draft = weekDraft(week, area);
  const saved = week && week.reviews && week.reviews[area] && week.reviews[area].at ? week.reviews[area] : null;
  const [fields, setFields] = useState<ReviewFields>(() => seedFields(saved, draft));
  const [measures, setMeasures] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [openList, setOpenList] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const draftSeen = useRef(draft ? draft.draftedAt : null);

  // a draft that arrives while the sheet is open (Claude's) fills the fields still empty
  useEffect(() => {
    if (draft && draft.draftedAt && draft.draftedAt !== draftSeen.current) {
      draftSeen.current = draft.draftedAt;
      setFields((f) => fillFromDraft(f, draft));
    }
  }, [draft]);

  const [plans, setPlans] = useState<Record<string, Plan>>({});
  const end = reviewEnd(ws, area);
  useEffect(() => {
    if (area !== 'personal') return;
    return fb.watchPlans(ws, end, setPlans, () => setPlans({}));
  }, [area, ws, end]);
  const convs = useList<Conv>('ledger_conversations');
  const matters = useList<MatterRec>('ledger_matters');

  const done = weekReview(weeks, ws, area);
  const ev = reviewEvidence(ctx, ws, area, { plans, convs, matters });
  const outs = reviewOutcomes(ctx, week, area);
  const mGoals = measureGoals(ctx, area);
  const tiles = evidenceTiles(ctx, ev, area);
  const notes = evidenceNotes(ctx, ev, ws, area, outs.length);

  // saved as he taps; tapping the chosen one clears it
  const setResult = (o: WeekOutcome, v: string) => {
    fb.saveWeekOutcomes(ws, outcomesWith(week && Array.isArray(week.outcomes) ? week.outcomes : [], { ...o, result: o.result === v ? null : v }), !week);
  };
  const finish = (approve: boolean) => {
    const text = reviewText(fields);
    const now = new Date().toISOString();
    const writes = measureWrites(goals, measures, today);
    writes.forEach((g) => fb.setRecord('ledger_priorities', g.id, g as unknown as Record<string, unknown>));
    saveWeek(ws, approve ? approvedWeek(week, area, text, writes.length, now) : draftedWeek(week, area, text, now));
    if (!approve) { router.back(); say('Saved · finish it later'); return; }
    say(R0.title + ' saved');
    if (area === 'personal') { onNext(); return; }
    router.back();
  };
  const draftWithClaude = () => router.push({ pathname: '/ask', params: { message: reviewClaudeMessage(area, ws), back: 'review', area, ws } });

  const more = REVIEW_FIELDS.filter((f, i) => i > 0 && !shown[f.k] && !String(fields[f.k] || '').trim());
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={R0.title} sub={reviewSub(area, ws)} onClose={() => router.back()} />
        {done && done.at ? <Text style={s.done}>{'✓ ' + approvedText(done.at)}</Text> : null}

        {outs.length ? (
          <View style={s.sec}>
            <SectionHead label="Outcomes" />
            {outs.map((o) => {
              const meta = outcomeMetaText(ctx, o);
              return (
                <View key={o.id} style={s.out}>
                  <Text style={T.body}>{o.text}</Text>
                  {meta ? <Text style={[T.meta, { marginTop: 2 }]}>{meta}</Text> : null}
                  <View style={s.chips}>
                    {OUTCOME_CHOICES.map((r) => <Chip key={r.value} title={r.label} on={o.result === r.value} onPress={() => setResult(o, r.value)} />)}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={s.sec}>
          <SectionHead label="The week" />
          <View style={s.tiles}>
            {tiles.map((t) => (
              <View key={t.l} style={s.tile}>
                <Text style={s.tileN}>{t.n}{t.of != null ? <Text style={s.tileOf}>{' of ' + t.of}</Text> : null}</Text>
                <Text style={s.tileL}>{t.l}</Text>
              </View>
            ))}
          </View>
          {notes.map((n) => <Text key={n} style={s.line}>{n}</Text>)}
          {ev.open.length ? (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: openList }} onPress={() => setOpenList(!openList)} style={s.toggle}>
              <Text style={[T.sub, { flex: 1 }]}>{openToggleText(ev)}</Text>
              <Text style={s.chev}>{openList ? '⌃' : '⌄'}</Text>
            </Pressable>
          ) : null}
          {openList ? ev.open.map((a) => <Text key={a.id} style={s.openItem}>{'• ' + (a.title || '')}</Text>) : null}
        </View>

        {mGoals.length ? (
          <View style={s.sec}>
            <SectionHead label="Measures" />
            {mGoals.map((g) => (
              <View key={g.id} style={{ marginTop: S[3] }}>
                <Text style={s.label}>{measureLabel(g)}</Text>
                <TextInput
                  style={s.input} keyboardType="decimal-pad" placeholder={measurePlaceholder(g)} placeholderTextColor={C.text3}
                  accessibilityLabel={measureLabel(g)} value={measures[g.id] || ''} onChangeText={(v) => setMeasures((m) => ({ ...m, [g.id]: v }))}
                />
              </View>
            ))}
          </View>
        ) : null}

        <View style={s.sec}>
          <SectionHead label="Your review" right={<Pressable accessibilityRole="button" hitSlop={8} onPress={draftWithClaude}><Text style={s.secLink}>✦ Draft with Claude</Text></Pressable>} />
          {REVIEW_FIELDS.map((f, i) => {
            if (more.includes(f)) return null;
            return (
              <View key={f.k} style={{ marginTop: S[3] }}>
                {i > 0 ? <Text style={s.label}>{f.label}</Text> : null}
                <TextInput
                  style={[s.input, s.area, { minHeight: 24 * f.rows + 24 }]} multiline maxLength={REVIEW_MAX} autoFocus={focusKey === f.k}
                  placeholder={i === 0 ? f.label + ': ' + f.ph.toLowerCase() : f.ph} placeholderTextColor={C.text3} accessibilityLabel={f.label}
                  value={fields[f.k] || ''} onChangeText={(v) => setFields((x) => ({ ...x, [f.k]: v }))}
                />
              </View>
            );
          })}
          {more.length ? (
            <View style={[s.chips, { marginTop: S[3] }]}>
              {more.map((f) => <Chip key={f.k} title={'+ ' + f.label} on={false} onPress={() => { setShown((x) => ({ ...x, [f.k]: true })); setFocusKey(f.k); }} />)}
            </View>
          ) : null}
        </View>

        <Button title={done ? 'Save changes' : 'Approve review'} onPress={() => finish(true)} style={{ marginTop: S[6] }} />
        {done ? null : <Button title="Save and finish later" kind="quiet" onPress={() => finish(false)} style={{ marginTop: S[2] }} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  sec: { marginTop: S[5] },
  done: { ...T.sub, color: C.gold, marginTop: S[2] } as object,
  out: { paddingVertical: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[2] },
  tiles: { flexDirection: 'row', gap: S[2], marginTop: S[3] },
  tile: { flex: 1, backgroundColor: C.surface2, borderRadius: R.md, padding: S[3], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  tileN: { fontSize: 22, fontWeight: '600', color: C.text },
  tileOf: { fontSize: 14, fontWeight: '400', color: C.text3 },
  tileL: { ...T.meta, marginTop: 2 } as object,
  line: { ...T.sub, color: C.text3, marginTop: S[2] } as object,
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginTop: S[2] },
  chev: { color: C.text3, fontSize: 16 },
  openItem: { ...T.sub, marginTop: S[1] } as object,
  label: { ...T.meta, color: C.text2, marginBottom: S[2] } as object,
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: S[3], minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  area: { textAlignVertical: 'top' },
  secLink: { color: C.gold, fontSize: 14, fontWeight: '600', marginLeft: S[2] },
});
