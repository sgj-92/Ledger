// The Day Plan (index.html openPlanSheet): Direction, Actions, Health & fitness, Constraints and
// Day notes, each a section that folds, with what it holds in its header. Finish planning
// declares the day planned (planReviewedAt, which Morning Prime's "Review today's plan" reads);
// Save draft keeps the changes without declaring it. The intention is Morning Prime's own field.
import React, { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useDayActions, useDayPlan } from '../data/day';
import { Button, SheetHead } from '../ui/parts';
import { DaySections } from '../ui/DayPlan';
import { C, S } from '../ui/theme';
import { longDayLabel } from '../core/dates';
import { mergedPrime } from '../core/prime';
import { DayForm, formPatch, storedForm } from '../core/dayPlan';
import { planReadiness } from '../core/training';

export default function PlanDay() {
  const p = useLocalSearchParams<{ date?: string; open?: string }>();
  const { today, say } = useStore();
  const date = String(p.date || today);
  const { plan, have } = useDayPlan(date);
  const acts = useDayActions(date);
  const inset = useSafeAreaInsets();

  // the form's state, from the stored plan when the sheet opens
  // the plan as it was when the sheet opened (or when it finished loading)
  const snap = useRef<{ have: boolean; form: DayForm } | null>(null);
  if (!snap.current || (!snap.current.have && have)) snap.current = { have, form: storedForm(plan || null) };
  const stored = snap.current.form;
  const [edits, setEdits] = useState<Partial<DayForm>>({});
  const v = { ...stored, ...edits };
  const set = (patch: Partial<DayForm>) => setEdits({ ...edits, ...patch });
  const dirty = Object.keys(edits).some((k) => (edits as Record<string, unknown>)[k] !== (stored as unknown as Record<string, unknown>)[k]);
  const [openSecs, setOpen] = useState<Record<string, boolean>>(() => {
    const o: Record<string, boolean> = {};
    String(p.open || 'actions,health').split(',').forEach((k) => { o[k] = true; });
    return o;
  });

  const readiness = planReadiness(plan, acts.length > 0);
  const reviewedAt = plan && plan.planReviewedAt ? new Date(String(plan.planReviewedAt)) : null;
  const readyLine = readiness === 'planned'
    ? 'Planned · reviewed ' + (reviewedAt ? ('0' + reviewedAt.getHours()).slice(-2) + ':' + ('0' + reviewedAt.getMinutes()).slice(-2) : '')
    : readiness === 'draft' ? 'Draft · some planning added' : 'Unplanned · start shaping the day';

  async function commit(reviewed: boolean) {
    const patch = formPatch(plan, v);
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

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={[s.wrap, { paddingBottom: 120 + inset.bottom }]} keyboardShouldPersistTaps="handled">
        <SheetHead title={date === today ? 'Today' : longDayLabel(date)} sub={readyLine} onClose={close} closeLabel={dirty ? 'Cancel' : 'Close'} />
        <DaySections
          date={date} plan={plan} acts={acts} v={v} set={set} secs={['direction', 'actions', 'health', 'constraints', 'notes']}
          open={openSecs} onFold={(k) => setOpen({ ...openSecs, [k]: !openSecs[k] })}
        />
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
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: S[3], paddingHorizontal: S[5], paddingTop: S[3],
    backgroundColor: C.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line,
  },
});
