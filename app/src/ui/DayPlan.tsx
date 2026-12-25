// The Day Plan's sections (Actions, Health & fitness, Constraints, Day notes, and Direction on the
// Day Plan sheet), each folding with what it holds in its header. One component for the Day Plan
// sheet (app/plan-day.tsx), which keeps a draft until Save, and Morning Prime's Plan half
// (app/prime.tsx), which saves as you go (useLiveDayForm). Key tasks are starred in the list.
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { Chip } from './parts';
import { useOpenAction } from './openAction';
import { C, R, S, T } from './theme';
import type { Action, Plan } from '../core/types';
import { categoryOf, KEY_TASK_MAX, todayActions } from '../core/actions';
import { TRAINING_TYPES, TYPE_LABEL } from '../core/flow';
import { planMeals } from '../core/meals';
import { DayForm, formPatch, storedForm } from '../core/dayPlan';
import { accOptionLabel, healthSummary, NUTRITION_PLAN_OPTIONS, nutritionChoice, plannedSub } from '../core/training';

export type Sec = 'direction' | 'actions' | 'health' | 'constraints' | 'notes';
export const SEC_LABEL: Record<Sec, string> = { direction: 'Direction', actions: 'Actions', health: 'Health & fitness', constraints: 'Constraints', notes: 'Day notes' };
const lines = (t: string) => t.split('\n').map((l) => l.trim()).filter(Boolean);

// what each section holds, for its header
export function daySums(plan: Plan | null, acts: Action[], date: string, v: DayForm): Record<Sec, string> {
  const details = ((plan && plan.trainingDetails) || {}) as Record<string, Record<string, unknown>>;
  const nut = nutritionChoice(plan as never, v.nutrition);
  const ta = todayActions(acts, date, plan);
  const dayActs = [...ta.roadblocks, ...ta.open, ...ta.done];
  const keyN = dayActs.filter((c) => c.isKeyTask).length;
  const nl = lines(v.notes);
  return {
    direction: v.intention.trim() ? 'Intention set' : 'No intention yet',
    actions: dayActs.length ? dayActs.length + (dayActs.length === 1 ? ' action' : ' actions') + (keyN ? ' · ' + keyN + ' key' : '') : 'None yet',
    health: healthSummary({ restDay: v.restDay, trainingTypes: v.restDay ? [] : v.types, trainingDetails: details, meals: planMeals(plan, date), ...nut }),
    constraints: lines(v.roadblocks)[0] || (ta.roadblocks.length ? ta.roadblocks.length + ' roadblock' + (ta.roadblocks.length === 1 ? '' : 's') : 'None noted'),
    notes: nl.length ? nl[0] + (nl.length > 1 ? ' · ' + nl.length + ' lines' : '') : 'No notes',
  };
}

// A star on an Action: a key task at once, up to three. On today it also records that key tasks
// were chosen (Morning Prime's step).
export function useKeyStar(date: string, acts: Action[]) {
  const { editAction, patchPrime, today, say } = useStore();
  return (c: Action) => {
    const on = !c.isKeyTask;
    const keys = todayActions(acts, date, null).open.filter((x) => x.isKeyTask && x.id !== c.id).length;
    if (on && keys >= KEY_TASK_MAX) { say('Up to three key tasks'); return; }
    editAction(c, { isKeyTask: on })
      .then(() => (date === today ? patchPrime({ keysReviewedAt: new Date().toISOString() }) : undefined))
      .catch(() => say('Couldn’t save that. Try again.'));
  };
}

// Morning Prime's form: chips save at once, text after a pause and on leaving the field
export function useLiveDayForm(date: string, plan: Plan | null) {
  const stored = storedForm(plan);
  const [drafts, setDrafts] = useState<{ roadblocks?: string; notes?: string }>({});
  const v: DayForm = { ...stored, ...drafts };
  const live = useRef({ plan, v });
  live.current = { plan, v };
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const { plan: p, v: cur } = live.current;
    const was = storedForm(p);
    if (cur.roadblocks === was.roadblocks && cur.notes === was.notes) return Promise.resolve();
    return fb.setPlanFields(date, p, { roadblocks: cur.roadblocks, dayNotes: cur.notes }).catch(() => {});
  };
  // a draft the stored plan has caught up with is done
  useEffect(() => {
    setDrafts((d) => {
      const n = { ...d };
      if (n.roadblocks === stored.roadblocks) delete n.roadblocks;
      if (n.notes === stored.notes) delete n.notes;
      return Object.keys(n).length === Object.keys(d).length ? d : n;
    });
  }, [stored.roadblocks, stored.notes]);
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => { flushRef.current(); }, []);
  const set = (patch: Partial<DayForm>) => {
    const text = Object.keys(patch).every((k) => k === 'roadblocks' || k === 'notes');
    if (text) {
      setDrafts({ ...drafts, ...(patch as { roadblocks?: string; notes?: string }) });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => { flush(); }, 900);
      return;
    }
    fb.setPlanFields(date, plan, formPatch(plan, { ...v, ...patch })).catch(() => {});
  };
  return { v, set, flush };
}

interface Props {
  date: string;
  plan: Plan | null;
  acts: Action[];
  v: DayForm;
  set: (patch: Partial<DayForm>) => void;
  secs: Sec[];
  open: Record<string, boolean>;
  onFold: (k: Sec) => void;
  /** Morning Prime: a step's mark before a section's label, its own summary, and Later / Skip */
  mark?: Partial<Record<Sec, React.ReactNode>>;
  sum?: Partial<Record<Sec, string>>;
  right?: Partial<Record<Sec, React.ReactNode>>;
  /** Morning Prime, while key tasks aren't chosen: "No key tasks today" */
  onNoKeys?: () => void;
  onBlurText?: () => void;
}

export function DaySections({ date, plan, acts, v, set, secs, open, onFold, mark, sum, right, onNoKeys, onBlurText }: Props) {
  const openAction = useOpenAction();
  const star = useKeyStar(date, acts);
  const details = ((plan && plan.trainingDetails) || {}) as Record<string, Record<string, unknown>>;
  const meals = planMeals(plan, date);
  const ta = todayActions(acts, date, plan);
  const dayActs = [...ta.roadblocks, ...ta.open, ...ta.done];
  const sums = { ...daySums(plan, acts, date, v), ...(sum || {}) };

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

  const body: Record<Sec, () => React.ReactNode> = {
    direction: () => (
      <>
        <Text style={s.label}>Intention</Text>
        <TextInput
          style={[s.input, s.intention]} value={v.intention} onChangeText={(t) => set({ intention: t })} maxLength={200} multiline
          placeholder="Focused, consistent and calm." placeholderTextColor={C.text3} accessibilityLabel="Intention"
        />
      </>
    ),
    actions: () => (
      <>
        {dayActs.map((c) => {
          const starrable = c.status !== 'completed' && c.category !== 'roadblock' && c.sourceType !== 'prime';
          return (
            <View key={c.id} style={s.actRow}>
              <Pressable onPress={() => openAction(c)} style={({ pressed }) => [s.actMain, pressed && { opacity: 0.6 }]} accessibilityRole="button">
                <View style={[s.dot, { backgroundColor: categoryOf(c.category)?.color || C.text3 }]} />
                <Text style={[T.body, { flex: 1 }, c.status === 'completed' && { color: C.text3, textDecorationLine: 'line-through' }]} numberOfLines={2}>
                  {c.title}
                </Text>
              </Pressable>
              {starrable ? (
                <Pressable
                  onPress={() => star(c)} hitSlop={6} style={s.star}
                  accessibilityRole="button" accessibilityState={{ selected: !!c.isKeyTask }}
                  accessibilityLabel={(c.isKeyTask ? 'Unmark key task: ' : 'Make key task: ') + c.title}
                >
                  <Text style={{ color: c.isKeyTask ? C.gold : C.text3, fontSize: 20 }}>{c.isKeyTask ? '★' : '☆'}</Text>
                </Pressable>
              ) : <View style={s.star}>{c.isKeyTask ? <Text style={{ color: C.text3, fontSize: 20 }}>★</Text> : null}</View>}
            </View>
          );
        })}
        <View style={s.links}>
          <Pressable onPress={() => router.push({ pathname: '/add', params: { date } })} style={s.addRow} accessibilityRole="button"><Text style={s.link}>+ Add an Action</Text></Pressable>
          {onNoKeys ? (
            <Pressable onPress={onNoKeys} style={s.addRow} accessibilityRole="button"><Text style={s.quiet}>No key tasks today</Text></Pressable>
          ) : null}
        </View>
      </>
    ),
    health: () => (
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
        <Pressable onPress={() => router.push({ pathname: '/meals', params: { date } })} style={({ pressed }) => [s.group, s.row, pressed && { opacity: 0.6 }]} accessibilityRole="button">
          <View style={{ flex: 1, paddingVertical: S[3] }}>
            <Text style={T.body} numberOfLines={2}>{meals.length ? meals.map((m) => m.text).join(', ') : 'No meals planned'}</Text>
          </View>
          <Text style={s.chevR}>›</Text>
        </Pressable>
      </>
    ),
    constraints: () => (
      <>
        <TextInput
          style={[s.input, { minHeight: 80 }]} value={v.roadblocks} onChangeText={(t) => set({ roadblocks: t })} multiline onBlur={onBlurText}
          placeholder="Client meeting 14:00–16:00, dinner out, kids home early, travel day" placeholderTextColor={C.text3}
          accessibilityLabel="Constraints and roadblocks"
        />
        {ta.roadblocks.map((c) => (
          <Pressable key={c.id} onPress={() => openAction(c)} style={s.actMain} accessibilityRole="button">
            <View style={[s.dot, { backgroundColor: C.danger }]} />
            <Text style={[T.body, { flex: 1 }]} numberOfLines={2}>{c.title}</Text>
            <Text style={s.chevR}>›</Text>
          </Pressable>
        ))}
      </>
    ),
    notes: () => (
      <TextInput
        style={[s.input, { minHeight: 110 }]} value={v.notes} onChangeText={(t) => set({ notes: t })} multiline onBlur={onBlurText}
        placeholder="Anything worth remembering about this day" placeholderTextColor={C.text3} accessibilityLabel="Day notes"
      />
    ),
  };

  return (
    <>
      {secs.map((k) => (
        <View style={s.sec} key={k}>
          <View style={s.secHead}>
            {mark && mark[k] ? mark[k] : null}
            <Pressable
              onPress={() => onFold(k)} style={s.secTap}
              accessibilityRole="button" accessibilityState={{ expanded: !!open[k] }} accessibilityLabel={SEC_LABEL[k] + ', ' + sums[k]}
            >
              <Text style={s.secLabel}>{SEC_LABEL[k]}</Text>
              <Text style={[T.meta, { flex: 1, textAlign: 'right' }]} numberOfLines={1}>{sums[k]}</Text>
              {right && right[k] ? null : <Text style={s.chev}>{open[k] ? '⌃' : '⌄'}</Text>}
            </Pressable>
            {right && right[k] ? right[k] : null}
          </View>
          {open[k] ? <View style={{ paddingBottom: S[4] }}>{body[k]()}</View> : null}
        </View>
      ))}
    </>
  );
}

const s = StyleSheet.create({
  label: { ...T.label, marginTop: S[4], marginBottom: S[2] } as object,
  sec: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 54 },
  secTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 54 },
  secLabel: { color: C.text, fontSize: 16, fontWeight: '600' },
  chev: { color: C.text3, fontSize: 16, width: 16, textAlign: 'center' },
  chevR: { color: C.text3, fontSize: 20 },
  input: {
    backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top',
  },
  intention: { fontStyle: 'italic', minHeight: 52 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  actRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  actMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 48 },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  links: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addRow: { minHeight: 44, justifyContent: 'center' },
  link: { color: C.gold, fontSize: 15, fontWeight: '600' },
  quiet: { color: C.text2, fontSize: 14, fontWeight: '500' },
  rest: { minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center', marginTop: S[2] },
  restOn: { backgroundColor: C.gold, borderColor: C.gold },
  restText: { color: C.text2, fontSize: 15, fontWeight: '600' },
  group: { marginTop: S[3], backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: S[4] },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
});
