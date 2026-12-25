// A week's outcome (index.html openOutcomeSheet): what it is, the goal it moves (or its area),
// how the week went with it, and the Actions that name it. Saved on the week's record
// (ledger_weeks/<week start>.outcomes), built on what's stored.
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useList } from '../data/live';
import { Button, Chip, SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { useOpenAction } from '../ui/openAction';
import { C, R, S, T } from '../ui/theme';
import { addDays } from '../core/dates';
import { goalLabel, goalPickList } from '../core/sheet';
import { startsOnOf, relativeWeekLabel, weekRangeLabel, AreaGoal, GOAL_AREAS, goalArea, newOutcomeId, OUTCOME_RESULTS, outcomeArea, outcomesWith, outcomesWithout, weekOutcomes, WeekOutcome } from '../core/plan';
import type { Action } from '../core/types';

export default function OutcomeSheet() {
  const p = useLocalSearchParams<{ ws: string; id?: string }>();
  const ws = String(p.ws);
  const { today, presets } = useStore();
  const weeks = useList<{ outcomes?: WeekOutcome[] }>('ledger_weeks');
  const goals = useList<AreaGoal>('ledger_priorities');
  const open = useOpenAction();
  const week = weeks.find((w) => w.id === ws) || null;
  const list = weekOutcomes(week);
  const existing = p.id ? list.find((o) => o.id === p.id) || null : null;
  const editing = !!p.id;

  const [linked, setLinked] = useState<Action[]>([]);
  React.useEffect(() => {
    if (!p.id) return;
    // the Actions naming it, from any week (outcomeActions)
    return fb.watchOutcomeActions(String(p.id), (l) => setLinked(l.filter((c) => c.category !== 'roadblock')), () => {});
  }, [p.id]);

  const [f, setF] = useState<{ text: string; goalId: string; area: string; result: string } | null>(null);
  const seed = useMemo(() => ({
    text: (existing && existing.text) || '', goalId: (existing && existing.goalId) || '',
    area: (existing && outcomeArea(existing, goals)) || 'business', result: (existing && existing.result) || '',
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [!!existing, goals.length]);
  const v = f || seed;
  const set = (patch: Partial<typeof v>) => setF({ ...v, ...patch });
  const goal = goals.find((g) => g.id === v.goalId) || null;
  const goalHasArea = !!goalArea(goal, goals);
  const picks = goalPickList(goals, v.goalId || null);

  async function pickGoal() {
    const i = await choose('Moves goal', ['No goal', ...picks.map(goalLabel)], v.goalId ? picks.findIndex((g) => g.id === v.goalId) + 1 : 0);
    if (i === 0) set({ goalId: '' });
    else if (i > 0) set({ goalId: picks[i - 1].id });
  }
  async function save() {
    const text = v.text.trim().replace(/\s+/g, ' ').slice(0, 200);
    if (!text) return;
    const gid = v.goalId || null;
    const o: WeekOutcome = { id: (existing && existing.id) || newOutcomeId(), text, goalId: gid, area: goalArea(goal, goals) || v.area, ...(editing ? { result: v.result || null } : { result: null }) };
    router.back();
    await fb.saveWeekOutcomes(ws, outcomesWith(list, o), !week);
  }
  function remove() {
    if (!existing) return;
    const go = async () => {
      router.back();
      for (const c of linked) await fb.patchAction(c.id, { outcomeId: null });
      await fb.saveWeekOutcomes(ws, outcomesWithout(list, existing.id), false);
    };
    if (!linked.length) { go(); return; }
    Alert.alert('Remove this outcome?', 'The ' + linked.length + (linked.length === 1 ? ' action' : ' actions') + ' linked to it stay; they just stop naming it.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: go },
    ]);
  }
  function addAction() {
    const end = addDays(ws, 6);
    const date = today >= ws && today <= end ? today : ws;
    router.push({ pathname: '/add', params: { date, outcomeId: String(p.id), category: outcomeArea(existing!, goals) === 'personal' ? 'personal' : 'work' } });
  }

  const startsOn = startsOnOf(presets as never);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={editing ? 'Outcome' : 'New outcome'} sub={relativeWeekLabel(ws, today, startsOn) + ' · ' + weekRangeLabel(ws)} onClose={() => router.back()} />
        {editing && !existing && weeks.length ? <Text style={[T.meta, { marginTop: S[3] }]}>This outcome isn’t here any more.</Text> : null}
        <Text style={s.label}>Outcome</Text>
        <TextInput style={s.input} value={v.text} onChangeText={(t) => set({ text: t })} placeholder="e.g. Send 5 proposals" placeholderTextColor={C.text3}
          maxLength={200} autoFocus={!editing} accessibilityLabel="Outcome" returnKeyType="done" />
        <Text style={s.label}>Moves goal</Text>
        <Pressable onPress={pickGoal} style={({ pressed }) => [s.select, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={'Moves goal: ' + (goal ? goalLabel(goal) : 'No goal')}>
          <Text style={[T.body, { flex: 1 }, !goal && { color: C.text2 }]} numberOfLines={2}>{goal ? goalLabel(goal) : 'No goal'}</Text>
          <Text style={{ color: C.text3, fontSize: 16 }}>⌄</Text>
        </Pressable>
        {!goalHasArea ? (
          <>
            <Text style={s.label}>Area</Text>
            <View style={s.chips}>{GOAL_AREAS.map((a) => <Chip key={a.key} title={a.label} on={v.area === a.key} onPress={() => set({ area: a.key })} />)}</View>
          </>
        ) : null}
        {editing ? (
          <>
            <Text style={s.label}>This week</Text>
            <View style={s.chips}>{OUTCOME_RESULTS.map((r) => <Chip key={r.value || 'open'} title={r.label} on={v.result === r.value} onPress={() => set({ result: r.value })} />)}</View>
            <View style={s.secHead}>
              <Text style={T.label}>Actions</Text>
              <Pressable onPress={addAction} hitSlop={8} accessibilityRole="button"><Text style={s.link}>+ Add action</Text></Pressable>
            </View>
            {!linked.length ? <Text style={T.meta}>No actions linked yet. Link one here, or choose this outcome under Moves on any action.</Text> : null}
            {linked.sort((a, b) => a.date.localeCompare(b.date)).map((c) => (
              <Pressable key={c.id} onPress={() => open(c)} style={s.actRow} accessibilityRole="button">
                <Text style={[T.body, { flex: 1 }, c.status === 'completed' && { color: C.text3, textDecorationLine: 'line-through' }]} numberOfLines={2}>{c.title}</Text>
                <Text style={T.meta}>{c.date.slice(8) + '/' + c.date.slice(5, 7)}</Text>
                <Text style={{ color: C.text3, fontSize: 18 }}>›</Text>
              </Pressable>
            ))}
          </>
        ) : null}
        <Button title={editing ? 'Save' : 'Add outcome'} onPress={save} disabled={!v.text.trim()} style={{ marginTop: S[7] }} />
        {editing && existing ? <Button title="Remove outcome" kind="danger" onPress={remove} style={{ marginTop: S[3] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  select: { flexDirection: 'row', alignItems: 'center', gap: S[3], backgroundColor: C.surface2, borderRadius: R.md, paddingHorizontal: S[4], minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S[6], marginBottom: S[2] },
  link: { color: C.gold, fontSize: 14, fontWeight: '600' },
  actRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
