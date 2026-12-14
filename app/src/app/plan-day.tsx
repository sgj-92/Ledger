// The Day Plan (index.html openPlanSheet): Direction, Actions, Health & fitness, Constraints and
// Day notes, each a section that folds, with what it holds in its header. Finish planning
// declares the day planned (planReviewedAt, which Morning Prime's "Review today's plan" reads);
// Save draft keeps the changes without declaring it. The intention is Morning Prime's own field.
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useDayActions, useDayPlan } from '../data/day';
import { Button, Chip, SheetHead } from '../ui/parts';
import { useOpenAction } from '../ui/openAction';
import { C, R, S, T } from '../ui/theme';
import { longDayLabel } from '../core/dates';
import { categoryOf, todayActions } from '../core/actions';
import { mergedPrime } from '../core/prime';
import { TRAINING_TYPES, TYPE_LABEL } from '../core/flow';
import { planMeals } from '../core/meals';
import {
  accOptionLabel, carbsByAcc, healthSummary, NUTRITION_PLAN_OPTIONS, nutritionChoice, nutritionPlanValue, plannedSub, planReadiness,
} from '../core/training';

type Sec = 'direction' | 'actions' | 'health' | 'constraints' | 'notes';
const LABEL: Record<Sec, string> = { direction: 'Direction', actions: 'Actions', health: 'Health & fitness', constraints: 'Constraints', notes: 'Day notes' };
const firstLine = (t: string) => t.split('\n').map((l) => l.trim()).filter(Boolean);

export default function PlanDay() {
  const p = useLocalSearchParams<{ date?: string; open?: string }>();
  const { today, say } = useStore();
  const date = String(p.date || today);
  const { plan, have } = useDayPlan(date);
  const acts = useDayActions(date);
  const open = useOpenAction();
  const inset = useSafeAreaInsets();

  // the form's state, from the stored plan when the sheet opens
  const stored = useMemo(() => {
    const pl = plan || null;
    const mp = (pl && pl.morningPrime) || {};
    return {
      intention: String((mp as { intention?: string }).intention || ''),
      restDay: !!(pl && pl.restDay),
      types: ((pl && pl.trainingTypes) || []).filter((t) => TRAINING_TYPES.includes(t)),
      nutrition: carbsByAcc(pl as never) ? 'acc' : nutritionPlanValue(pl as never),
      roadblocks: String((pl && pl.roadblocks) || ''),
      notes: String((pl && pl.dayNotes) || ''),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [have]);
  const [edits, setEdits] = useState<Partial<typeof stored>>({});
  const v = { ...stored, ...edits };
  const set = (patch: Partial<typeof stored>) => setEdits({ ...edits, ...patch });
  const dirty = Object.keys(edits).some((k) => (edits as Record<string, unknown>)[k] !== (stored as Record<string, unknown>)[k]);
  const [openSecs, setOpen] = useState<Record<string, boolean>>(() => {
    const o: Record<string, boolean> = {};
    String(p.open || 'actions,health').split(',').forEach((k) => { o[k] = true; });
    return o;
  });

  const details = ((plan && plan.trainingDetails) || {}) as Record<string, Record<string, unknown>>;
  const meals = planMeals(plan, date);
  const nut = nutritionChoice(plan as never, v.nutrition);
  const health = healthSummary({ restDay: v.restDay, trainingTypes: v.restDay ? [] : v.types, trainingDetails: details, meals, ...nut });
  const ta = todayActions(acts, date, plan);
  const dayActs = [...ta.roadblocks, ...ta.open, ...ta.done];
  const keyN = dayActs.filter((c) => c.isKeyTask).length;
  const readiness = planReadiness(plan, acts.length > 0);
  const reviewedAt = plan && plan.planReviewedAt ? new Date(String(plan.planReviewedAt)) : null;
  const readyLine = readiness === 'planned'
    ? 'Planned · reviewed ' + (reviewedAt ? ('0' + reviewedAt.getHours()).slice(-2) + ':' + ('0' + reviewedAt.getMinutes()).slice(-2) : '')
    : readiness === 'draft' ? 'Draft · some planning added' : 'Unplanned · start shaping the day';

  const sums: Record<Sec, string> = {
    direction: v.intention.trim() ? 'Intention set' : 'No intention yet',
    actions: dayActs.length ? dayActs.length + (dayActs.length === 1 ? ' action' : ' actions') + (keyN ? ' · ' + keyN + ' key' : '') : 'None yet',
    health,
    constraints: firstLine(v.roadblocks)[0] || (ta.roadblocks.length ? ta.roadblocks.length + ' roadblock' + (ta.roadblocks.length === 1 ? '' : 's') : 'None noted'),
    notes: (() => { const l = firstLine(v.notes); return l.length ? l[0] + (l.length > 1 ? ' · ' + l.length + ' lines' : '') : 'No notes'; })(),
  };

  function toggleType(t: string) {
    const on = v.types.includes(t);
    if (!on) { set({ types: [...v.types, t] }); return; }
    const d = details[t];
    const drop = () => set({ types: v.types.filter((x) => x !== t) });
    if (d && d.completed) {
      Alert.alert(TYPE_LABEL[t] + ' is already logged for this day.', 'Remove it from the plan? The recorded activity itself is kept.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Remove from plan', style: 'destructive', onPress: drop },
      ]);
    } else if (d && plannedSub(t, d)) {
      Alert.alert('Remove ' + TYPE_LABEL[t] + ' from the plan?', 'Its planned details (' + plannedSub(t, d) + ') will be cleared.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: drop },
      ]);
    } else drop();
  }

  // the form's fields onto the stored plan; details only for the types still planned
  async function commit(reviewed: boolean) {
    const types = v.restDay ? [] : v.types;
    const pruned: Record<string, unknown> = {};
    types.forEach((t) => { if (details[t]) pruned[t] = details[t]; });
    const patch: Record<string, unknown> = {
      restDay: v.restDay, trainingTypes: types, trainingDetails: pruned, ...nut, roadblocks: v.roadblocks, dayNotes: v.notes,
    };
    const t = new Date().toISOString();
    if (reviewed) patch.planReviewedAt = t;
    if (v.intention.trim() !== stored.intention.trim()) patch.morningPrime = mergedPrime(plan, { intention: v.intention.trim().slice(0, 200) }, t);
    router.back();
    await fb.setPlanFields(date, plan, patch);
    if (reviewed && readiness !== 'planned') say(date === today ? 'Today is planned' : longDayLabel(date) + ' is planned');
  }
  function close() {
    if (!dirty) { router.back(); return; }
    Alert.alert('Discard your changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  }

  const sec = (k: Sec, body: React.ReactNode) => (
    <View style={s.sec} key={k}>
      <Pressable
        onPress={() => setOpen({ ...openSecs, [k]: !openSecs[k] })} style={s.secHead}
        accessibilityRole="button" accessibilityState={{ expanded: !!openSecs[k] }} accessibilityLabel={LABEL[k] + ', ' + sums[k]}
      >
        <Text style={s.secLabel}>{LABEL[k]}</Text>
        <Text style={[T.meta, { flex: 1, textAlign: 'right' }]} numberOfLines={1}>{sums[k]}</Text>
        <Text style={s.chev}>{openSecs[k] ? '⌃' : '⌄'}</Text>
      </Pressable>
      {openSecs[k] ? <View style={{ paddingBottom: S[4] }}>{body}</View> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[s.wrap, { paddingBottom: 120 + inset.bottom }]} keyboardShouldPersistTaps="handled">
        <SheetHead title={date === today ? 'Today' : longDayLabel(date)} sub={readyLine} onClose={close} closeLabel={dirty ? 'Cancel' : 'Close'} />

        {sec('direction', (
          <>
            <Text style={s.label}>Intention</Text>
            <TextInput
              style={[s.input, s.intention]} value={v.intention} onChangeText={(t) => set({ intention: t })} maxLength={200} multiline
              placeholder="Focused, consistent and calm." placeholderTextColor={C.text3} accessibilityLabel="Intention"
            />
          </>
        ))}

        {sec('actions', (
          <>
            {dayActs.map((c) => (
              <Pressable key={c.id} onPress={() => open(c)} style={({ pressed }) => [s.actRow, pressed && { opacity: 0.6 }]} accessibilityRole="button">
                <View style={[s.dot, { backgroundColor: categoryOf(c.category)?.color || C.text3 }]} />
                <Text style={[T.body, { flex: 1 }, c.status === 'completed' && { color: C.text3, textDecorationLine: 'line-through' }]} numberOfLines={2}>
                  {(c.isKeyTask ? '★ ' : '') + c.title}
                </Text>
                <Text style={s.chevR}>›</Text>
              </Pressable>
            ))}
            {date === today ? (
              <Pressable onPress={() => router.push('/add')} style={s.addRow} accessibilityRole="button"><Text style={s.link}>+ Add an Action</Text></Pressable>
            ) : null}
          </>
        ))}

        {sec('health', (
          <>
            <Pressable
              onPress={() => set({ restDay: !v.restDay })} style={[s.rest, v.restDay && s.restOn]}
              accessibilityRole="switch" accessibilityState={{ checked: v.restDay }}
            >
              <Text style={[s.restText, v.restDay && { color: C.ink }]}>{v.restDay ? '✓ Rest day' : 'Mark as rest day'}</Text>
            </Pressable>
            {!v.restDay ? (
              <>
                <Text style={s.label}>Training planned</Text>
                <View style={s.chips}>{TRAINING_TYPES.map((t) => <Chip key={t} title={TYPE_LABEL[t]} on={v.types.includes(t)} onPress={() => toggleType(t)} />)}</View>
                {v.types.length ? (
                  <View style={s.group}>
                    {v.types.map((t, i) => (
                      <Pressable
                        key={t} style={({ pressed }) => [s.row, i > 0 && s.rowLine, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={TYPE_LABEL[t] + ' details'}
                        onPress={() => router.push({ pathname: '/training', params: { type: t, date, mode: 'plan' } })}
                      >
                        <View style={{ flex: 1, paddingVertical: S[3] }}>
                          <Text style={T.body}>{TYPE_LABEL[t]}</Text>
                          <Text style={T.meta}>{(details[t] && plannedSub(t, details[t])) || 'Add details'}</Text>
                        </View>
                        <Text style={s.chevR}>›</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}
            <Text style={s.label}>Nutrition Plan</Text>
            <View style={s.chips}>
              {NUTRITION_PLAN_OPTIONS.map((o) => <Chip key={o.value || 'none'} title={o.label} on={v.nutrition === o.value} onPress={() => set({ nutrition: o.value })} />)}
              <Chip title={accOptionLabel(plan as never)} on={v.nutrition === 'acc'} onPress={() => set({ nutrition: 'acc' })} />
            </View>
            <Text style={s.label}>Food Plan</Text>
            {date === today ? (
              <Pressable onPress={() => router.push('/meals')} style={({ pressed }) => [s.group, s.row, pressed && { opacity: 0.6 }]} accessibilityRole="button">
                <View style={{ flex: 1, paddingVertical: S[3] }}>
                  <Text style={T.body} numberOfLines={2}>{meals.length ? meals.map((m) => m.text).join(', ') : 'No meals planned'}</Text>
                </View>
                <Text style={s.chevR}>›</Text>
              </Pressable>
            ) : (
              <Text style={T.meta}>{meals.length ? meals.map((m) => m.text).join(', ') : 'No meals planned'}</Text>
            )}
          </>
        ))}

        {sec('constraints', (
          <>
            <TextInput
              style={[s.input, { minHeight: 80 }]} value={v.roadblocks} onChangeText={(t) => set({ roadblocks: t })} multiline
              placeholder="Client meeting 14:00–16:00, dinner out, kids home early, travel day" placeholderTextColor={C.text3}
              accessibilityLabel="Constraints and roadblocks"
            />
            {ta.roadblocks.map((c) => (
              <Pressable key={c.id} onPress={() => open(c)} style={s.actRow} accessibilityRole="button">
                <View style={[s.dot, { backgroundColor: C.danger }]} />
                <Text style={[T.body, { flex: 1 }]} numberOfLines={2}>{c.title}</Text>
                <Text style={s.chevR}>›</Text>
              </Pressable>
            ))}
          </>
        ))}

        {sec('notes', (
          <TextInput
            style={[s.input, { minHeight: 110 }]} value={v.notes} onChangeText={(t) => set({ notes: t })} multiline
            placeholder="Anything worth remembering about this day" placeholderTextColor={C.text3} accessibilityLabel="Day notes"
          />
        ))}
      </ScrollView>

      <View style={[s.bar, { paddingBottom: Math.max(inset.bottom, S[4]) }]}>
        {readiness === 'planned' ? (
          <Button title="Save changes" onPress={() => commit(false)} disabled={!dirty} style={{ flex: 1 }} />
        ) : (
          <>
            <Button title="Save draft" kind="quiet" onPress={() => commit(false)} style={{ flex: 1 }} />
            <Button title="Finish planning" onPress={() => commit(true)} style={{ flex: 1.4 }} />
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5] },
  label: { ...T.label, marginTop: S[4], marginBottom: S[2] } as object,
  sec: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 54 },
  secLabel: { color: C.text, fontSize: 16, fontWeight: '600' },
  chev: { color: C.text3, fontSize: 16, width: 16, textAlign: 'center' },
  chevR: { color: C.text3, fontSize: 20 },
  input: {
    backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top',
  },
  intention: { fontStyle: 'italic', minHeight: 52 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  actRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  addRow: { minHeight: 44, justifyContent: 'center' },
  link: { color: C.gold, fontSize: 15, fontWeight: '600' },
  rest: { minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center', marginTop: S[2] },
  restOn: { backgroundColor: C.gold, borderColor: C.gold },
  restText: { color: C.text2, fontSize: 15, fontWeight: '600' },
  group: { marginTop: S[3], backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: S[4] },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: S[3], paddingHorizontal: S[5], paddingTop: S[3],
    backgroundColor: C.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line,
  },
});
