// A planned training session (index.html openPlanTrainingLogSheet / openTrainingDetailSheet,
// one activity form in two modes). Log: what happened, recorded as a ledger_sessions record and
// linked back to the plan entry; "Save and finish later" keeps it on the plan, in progress.
// Plan: the details planned for it ("Save to plan"), with Log activity and Remove from plan.
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useDayPlan, useDaySessions } from '../data/day';
import { Button, Chip, SheetHead } from '../ui/parts';
import { TimePicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { TRAINING_TYPES, TYPE_LABEL } from '../core/flow';
import { focusActive, FOCUS_TIMER_CHOICES } from '../core/focus';
import { focusForTraining } from '../core/focusTimer';
import { fmtDuration } from '../core/dates';
import { askNotifyPermission } from '../data/notify';
import {
  completedDetails, DEFAULT_CARDIO_TYPES, DEFAULT_EXERCISES, DISTANCE_UNITS, DURATION_HINT, fieldsOf, formOf, newExercises,
  PADEL_TYPES, plannedPatch, removedPatch, strengthTypesOf, TrainingForm, withStrengthType,
} from '../core/training';
import { askText } from '../ui/choose';

const UNIT_OPTIONS = ['kg', 'lb', 'reps', 'sec', 'm'];
const nowHm = () => { const d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };

export default function Training() {
  const p = useLocalSearchParams<{ type: string; date?: string; mode?: string; id?: string }>();
  const { today, presets, say, focus, setFocus } = useStore();
  const type = String(p.type || 'padel');
  const date = String(p.date || today);
  const { plan, have } = useDayPlan(date);
  const sessions = useDaySessions(date);
  const det = ((plan && plan.trainingDetails) || {}) as Record<string, Record<string, unknown>>;
  const entry = det[type] || {};
  const done = !!entry.completed;
  // a session the plan didn't have (logged from the Calendar) leaves the plan alone, as on the web
  const planned = !!det[type] || (Array.isArray(plan && plan.trainingTypes) && (plan!.trainingTypes as string[]).includes(type));
  // ?id= opens a recorded session the plan may not know (a Calendar or Progress row)
  const session = p.id ? sessions.find((x) => x.id === p.id) || null : done && entry.sessionId ? sessions.find((x) => x.id === entry.sessionId) || null : null;
  const planning = p.mode === 'plan';
  const knownEx = (Array.isArray(presets && presets.exercises) ? presets!.exercises : DEFAULT_EXERCISES) as { name: string; unit: string }[];
  const cardioTypes = (Array.isArray(presets && presets.cardioTypes) ? presets!.cardioTypes : DEFAULT_CARDIO_TYPES) as string[];
  const strengthTypes = strengthTypesOf(presets as { strengthTypes?: unknown } | null);

  const seed = useMemo(() => {
    if (!planning && session) return formOf(type, session);
    const f = formOf(type, entry);
    if (type === 'cardio' && !f.cardioType) f.cardioType = cardioTypes[0];
    if (type === 'resistance' && !f.exercises!.length && !f.asClass && !f.byType) f.exercises = [{ name: '', unit: 'kg', list: [{ reps: '', value: '' }] }];
    return f;
    // the form starts from what's stored when the sheet opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [have, !!session]);
  const [f, setF] = useState<TrainingForm | null>(null);
  const form = f || seed;
  const set = (patch: Partial<TrainingForm>) => setF({ ...form, ...patch });
  const [newCardio, setNewCardio] = useState<string | null>(null);

  const label = TYPE_LABEL[type] || 'Training';
  const sub = planning ? 'Planning' : done || session ? 'Recorded' : entry.inProgress ? 'In progress' : planned ? 'From plan' : undefined;
  const canLog = date <= today;
  // Strength by its type alone needs one picked
  const typeMissing = type === 'resistance' && !!form.byType && !form.asClass && !String(form.workoutType || '').trim();
  // today's planned session can be the current focus, so it shows in the Live Activity and the
  // Focus widget (as index.html's trainFocusBtn; here with a timer, as an Action's sheet has)
  const canFocus = !planning && !session && !done && planned && date === today && TRAINING_TYPES.includes(type);
  const curFocus = focusActive(focus);
  const focused = !!curFocus && curFocus.type === 'training' && curFocus.sourceId === type && !curFocus.childId;
  async function focusOn(min: number | null) {
    if (min) askNotifyPermission();
    try {
      await setFocus(focusForTraining(type, null), min);
      router.back();
      router.push('/focus');
    } catch { say('Couldn’t set the focus. Try again.'); }
  }

  function fields() {
    const out = fieldsOf(type, newCardio != null && newCardio.trim() ? { ...form, cardioType: newCardio.trim() } : form, knownEx.map((e) => e.name));
    return out;
  }
  function afterSave(out: Record<string, unknown>) {
    const extra = type === 'resistance' ? newExercises(out, knownEx) : [];
    if (extra.length) fb.setPresetField('exercises', [...knownEx, ...extra]);
    const ct = type === 'cardio' ? String(out.cardioType || '') : '';
    if (ct && cardioTypes.indexOf(ct) === -1) {
      setTimeout(() => Alert.alert('Keep “' + ct + '” as a cardio type?', 'It’s then one tap next time.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Keep it', onPress: () => fb.setPresetField('cardioTypes', [...cardioTypes, ct]) },
      ]), 400);
    }
  }

  // the plan entry carries the type it was logged as, so Today's line reads "Strength · Upper body"
  const withType = (all: Record<string, unknown>, out: Record<string, unknown>) => {
    const d = (all.resistance || {}) as Record<string, unknown>;
    if (type !== 'resistance' || (!out.workoutType && !d.workoutType)) return all;
    return { ...all, resistance: { ...d, workoutType: out.workoutType || null, ...(out.workoutType ? { className: null } : {}) } };
  };
  async function addStrengthType() {
    const v = await askText('Add your own', 'A type of workout, e.g. Arms or Back and biceps');
    if (!v) return;
    const next = withStrengthType(strengthTypes, v);
    const picked = next.find((x) => x.toLowerCase() === v.trim().replace(/\s+/g, ' ').toLowerCase()) || v.trim();
    set({ workoutType: picked });
    if (next !== strengthTypes) fb.setPresetField('strengthTypes', next).catch(() => say('Couldn’t keep that type. Try again.'));
  }
  async function log(fromPlanning: boolean) {
    const out = fields(), t = new Date().toISOString();
    let base = plan;
    if (fromPlanning) base = { ...(plan || { date }), ...plannedPatch(plan, type, out, false, t) } as typeof plan;
    const keep: Record<string, unknown> = {};
    if (session) ['accountable', 'syncSource', 'syncedAt', 'bodyweight'].forEach((k) => { if (session[k] !== undefined) keep[k] = session[k]; });
    const rec = { ...keep, ...out, type, date, createdAt: (session && session.createdAt) || t };
    router.back();
    const id = await fb.saveSession(session ? session.id : null, rec);
    if (!session && (planned || fromPlanning)) await fb.setPlanFields(date, plan, { ...(fromPlanning ? { trainingTypes: base!.trainingTypes } : {}), trainingDetails: withType(completedDetails(base, type, id, t), out) });
    afterSave(out);
    say(session ? label + ' updated' : label + ' logged');
  }
  async function later() {
    const out = fields();
    router.back();
    await fb.setPlanFields(date, plan, plannedPatch(plan, type, out, true, new Date().toISOString()));
    afterSave(out);
    say(label + ' saved · finish it later');
  }
  async function savePlan() {
    const out = fields();
    router.back();
    await fb.setPlanFields(date, plan, plannedPatch(plan, type, out, false, new Date().toISOString()));
    afterSave(out);
  }
  function remove() {
    Alert.alert('Remove ' + label + ' from the plan?', done ? 'The recorded activity itself is kept.' : 'Its planned details will be cleared.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => { router.back(); await fb.setPlanFields(date, plan, removedPatch(plan, type)); } },
    ]);
  }

  // ---- the parts of the form ----
  const input = (value: string, onChange: (v: string) => void, placeholder: string, a11y: string, extra: object = {}) => (
    <TextInput style={s.input} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.text3} accessibilityLabel={a11y} {...extra} />
  );
  const num = (value: string, onChange: (v: string) => void, placeholder: string, a11y: string) =>
    input(value, onChange, placeholder, a11y, { keyboardType: 'decimal-pad', maxLength: 7 });

  const match = type === 'padel' && (form.padelType || 'match') === 'match';
  const exs = form.exercises || [];
  const setEx = (i: number, patch: Partial<NonNullable<TrainingForm['exercises']>[number]>) =>
    set({ exercises: exs.map((e, k) => (k === i ? { ...e, ...patch } : e)) });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={label} sub={sub} onClose={() => router.back()} />

        <View style={s.timeRow}>
          <Text style={[T.body, { flex: 1 }]}>Time</Text>
          {form.activityTime ? (
            <>
              <TimePicker label="Time" value={form.activityTime.slice(0, 5)} onChange={(v) => set({ activityTime: v })} />
              <Pressable onPress={() => set({ activityTime: '' })} hitSlop={8} style={{ marginLeft: S[3] }} accessibilityRole="button"><Text style={s.clear}>Clear</Text></Pressable>
            </>
          ) : (
            <Pressable onPress={() => set({ activityTime: nowHm() })} hitSlop={8} accessibilityRole="button"><Text style={s.link}>Now</Text></Pressable>
          )}
        </View>

        {type === 'padel' ? (
          <>
            <Text style={s.label}>Session type</Text>
            <View style={s.chips}>{PADEL_TYPES.map((x) => <Chip key={x.value} title={x.label} on={(form.padelType || 'match') === x.value} onPress={() => set({ padelType: x.value })} />)}</View>
            {match && !planning ? (
              <>
                <Text style={s.label}>Result</Text>
                <View style={s.chips}>
                  <Chip title="Win" on={form.result === 'win'} onPress={() => set({ result: form.result === 'win' ? null : 'win' })} />
                  <Chip title="Loss" on={form.result === 'loss'} onPress={() => set({ result: form.result === 'loss' ? null : 'loss' })} />
                </View>
                <Text style={s.label}>Sets</Text>
                {(form.sets || []).map((st, i) => (
                  <View key={i} style={s.setRow}>
                    <Text style={[T.meta, { width: 48 }]}>Set {i + 1}</Text>
                    <TextInput style={[s.input, s.small]} value={st.yourGames} keyboardType="number-pad" maxLength={2} placeholder="Us" placeholderTextColor={C.text3} accessibilityLabel={'Set ' + (i + 1) + ', your games'}
                      onChangeText={(v) => set({ sets: (form.sets || []).map((x, k) => (k === i ? { ...x, yourGames: v } : x)) })} />
                    <Text style={T.meta}>–</Text>
                    <TextInput style={[s.input, s.small]} value={st.oppGames} keyboardType="number-pad" maxLength={2} placeholder="Them" placeholderTextColor={C.text3} accessibilityLabel={'Set ' + (i + 1) + ', their games'}
                      onChangeText={(v) => set({ sets: (form.sets || []).map((x, k) => (k === i ? { ...x, oppGames: v } : x)) })} />
                    <Pressable onPress={() => set({ sets: (form.sets || []).filter((_, k) => k !== i) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={'Remove set ' + (i + 1)}><Text style={s.clear}>✕</Text></Pressable>
                  </View>
                ))}
                <Pressable onPress={() => set({ sets: [...(form.sets || []), { yourGames: '', oppGames: '' }] })} style={s.addRow} accessibilityRole="button"><Text style={s.link}>+ Add set</Text></Pressable>
              </>
            ) : null}
            <Text style={s.label}>Venue / location</Text>
            {input(form.venue, (v) => set({ venue: v }), 'e.g. PadelHub Epsom', 'Venue')}
            <Text style={s.label}>Players</Text>
            <View style={{ gap: S[2] }}>
              {[0, 1, 2, 3].map((i) => <View key={i}>{input((form.players || [])[i] || '', (v) => set({ players: [0, 1, 2, 3].map((k) => (k === i ? v : (form.players || [])[k] || '')) }), 'Player ' + (i + 1), 'Player ' + (i + 1))}</View>)}
            </View>
          </>
        ) : null}

        {type === 'resistance' ? (
          <>
            <Text style={s.label}>What you did</Text>
            <View style={s.chips}>
              <Chip title="Exercises" on={!form.asClass && !form.byType} onPress={() => set({ asClass: false, byType: false, exercises: form.exercises && form.exercises.length ? form.exercises : [{ name: '', unit: 'kg', list: [{ reps: '', value: '' }] }] })} />
              <Chip title="A class" on={!!form.asClass} onPress={() => set({ asClass: true, byType: false })} />
              <Chip title="Just the type" on={!form.asClass && !!form.byType} onPress={() => set({ asClass: false, byType: true })} />
            </View>
            {!form.asClass && form.byType ? (
              <>
                <Text style={s.label}>Type</Text>
                <View style={s.chips}>
                  {strengthTypes.map((t) => <Chip key={t} title={t} on={form.workoutType === t} onPress={() => set({ workoutType: t })} />)}
                  {form.workoutType && !strengthTypes.includes(form.workoutType) ? <Chip title={form.workoutType} on onPress={() => undefined} /> : null}
                  <Chip title="+ Add your own" on={false} onPress={addStrengthType} />
                </View>
              </>
            ) : form.asClass ? (
              <>
                <Text style={s.label}>Class</Text>
                {input(form.className || '', (v) => set({ className: v }), 'e.g. Body Pump, Spin, Circuits', 'Class', { maxLength: 80 })}
              </>
            ) : (
              <>
                <Text style={s.label}>Exercises</Text>
                {exs.map((e, i) => (
                  <View key={i} style={s.exCard}>
                    <View style={s.exHead}>
                      <TextInput style={[T.body, { flex: 1, paddingVertical: 8 }]} value={e.name} placeholder="Exercise" placeholderTextColor={C.text3} accessibilityLabel={'Exercise ' + (i + 1)}
                        onChangeText={(v) => {
                          const k = knownEx.find((x) => x.name.toLowerCase() === v.trim().toLowerCase());
                          setEx(i, k ? { name: v, unit: k.unit } : { name: v });
                        }} />
                      <Pressable onPress={() => set({ exercises: exs.filter((_, k) => k !== i) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={'Remove ' + (e.name || 'exercise')}><Text style={s.clear}>✕</Text></Pressable>
                    </View>
                    {!e.name.trim() ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsLine} keyboardShouldPersistTaps="handled">
                        {knownEx.map((k) => <Chip key={k.name} title={k.name} on={false} onPress={() => setEx(i, { name: k.name, unit: k.unit })} />)}
                      </ScrollView>
                    ) : null}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chipsLine, { marginTop: S[2] }]}>
                      {UNIT_OPTIONS.map((u) => <Chip key={u} title={u} on={e.unit === u} onPress={() => setEx(i, { unit: u })} />)}
                    </ScrollView>
                    {e.list.map((x, j) => (
                      <View key={j} style={s.setRow}>
                        <Text style={[T.meta, { width: 48 }]}>Set {j + 1}</Text>
                        <TextInput style={[s.input, s.small]} value={x.reps} keyboardType="number-pad" maxLength={4} placeholder="Reps" placeholderTextColor={C.text3} accessibilityLabel={'Set ' + (j + 1) + ' reps'}
                          onChangeText={(v) => setEx(i, { list: e.list.map((y, k) => (k === j ? { ...y, reps: v } : y)) })} />
                        <TextInput style={[s.input, s.small]} value={x.value} keyboardType="decimal-pad" maxLength={6} placeholder={e.unit} placeholderTextColor={C.text3} accessibilityLabel={'Set ' + (j + 1) + ' ' + e.unit}
                          onChangeText={(v) => setEx(i, { list: e.list.map((y, k) => (k === j ? { ...y, value: v } : y)) })} />
                        {e.list.length > 1 ? <Pressable onPress={() => setEx(i, { list: e.list.filter((_, k) => k !== j) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={'Remove set ' + (j + 1)}><Text style={s.clear}>✕</Text></Pressable> : null}
                      </View>
                    ))}
                    <Pressable onPress={() => { const last = e.list[e.list.length - 1]; setEx(i, { list: [...e.list, last ? { ...last } : { reps: '', value: '' }] }); }} style={s.addRow} accessibilityRole="button">
                      <Text style={s.link}>+ Add set</Text>
                    </Pressable>
                  </View>
                ))}
                <Pressable onPress={() => set({ exercises: [...exs, { name: '', unit: 'kg', list: [{ reps: '', value: '' }] }] })} style={s.addRow} accessibilityRole="button"><Text style={s.link}>+ Add exercise</Text></Pressable>
              </>
            )}
            <Text style={s.label}>Location</Text>
            {input(form.venue, (v) => set({ venue: v }), 'e.g. Purley gym', 'Location')}
          </>
        ) : null}

        {type === 'cardio' ? (
          <>
            <Text style={s.label}>Type</Text>
            <View style={s.chips}>
              {cardioTypes.map((t) => <Chip key={t} title={t} on={newCardio == null && form.cardioType === t} onPress={() => { setNewCardio(null); set({ cardioType: t }); }} />)}
              {form.cardioType && cardioTypes.indexOf(form.cardioType) === -1 ? <Chip title={form.cardioType} on={newCardio == null} onPress={() => setNewCardio(null)} /> : null}
              <Chip title="+ New type" on={newCardio != null} onPress={() => setNewCardio(newCardio == null ? '' : null)} />
            </View>
            {newCardio != null ? <View style={{ marginTop: S[2] }}>{input(newCardio, setNewCardio, 'e.g. Rowing machine', 'New cardio type', { autoFocus: true })}</View> : null}
            <Text style={s.label}>Location</Text>
            {input(form.venue, (v) => set({ venue: v }), 'e.g. local park, gym', 'Location')}
            <Text style={s.label}>Amount</Text>
            {num(form.distance || '', (v) => set({ distance: v }), '5', 'Amount')}
            <View style={[s.chips, { marginTop: S[2] }]}>{DISTANCE_UNITS.map((u) => <Chip key={u} title={u} on={(form.distanceUnit || 'km') === u} onPress={() => set({ distanceUnit: u })} />)}</View>
          </>
        ) : null}

        {type === 'yoga' ? (
          <>
            <Text style={s.label}>Focus</Text>
            {input(form.focus || '', (v) => set({ focus: v }), 'e.g. hip mobility, full flow', 'Focus')}
            <Text style={s.label}>Location</Text>
            {input(form.venue, (v) => set({ venue: v }), 'e.g. home, studio', 'Location')}
          </>
        ) : null}

        {type === 'hiit' ? (
          <>
            <Text style={s.label}>Workout outline</Text>
            {input(form.outline || '', (v) => set({ outline: v }), '5 rounds:\n30 sec bike sprint\n30 sec rest\n10 burpees', 'Workout outline', { multiline: true, style: [s.input, { minHeight: 110 }] })}
            <Text style={s.label}>Location</Text>
            {input(form.venue, (v) => set({ venue: v }), 'e.g. home, gym', 'Location')}
          </>
        ) : null}

        <Text style={s.label}>Duration (min)</Text>
        {num(form.durationMin, (v) => set({ durationMin: v }), DURATION_HINT[type] || '30', 'Duration in minutes')}
        <Text style={s.label}>Notes</Text>
        {input(form.notes, (v) => set({ notes: v }), 'Optional', 'Notes', { multiline: true, style: [s.input, { minHeight: 70 }] })}

        {planning ? (
          <>
            <Button title="Save to plan" onPress={savePlan} style={{ marginTop: S[7] }} />
            {canLog && !done ? <Button title="Log activity" kind="quiet" onPress={() => log(true)} disabled={typeMissing} style={{ marginTop: S[3] }} /> : null}
            <Button title="Remove from plan" kind="danger" onPress={remove} style={{ marginTop: S[3] }} />
          </>
        ) : (
          <>
            <Button title={session ? 'Save' : 'Log activity'} onPress={() => log(false)} disabled={!canLog || typeMissing} style={{ marginTop: S[7] }} />
            {!done && !session && planned ? <Button title={canLog ? 'Save and finish later' : 'Save to plan'} kind="quiet" onPress={canLog ? later : savePlan} style={{ marginTop: S[3] }} /> : null}
            {canFocus ? (
              focused ? (
                <Button title="Current focus ✓ · Clear" kind="link" onPress={() => { setFocus(null).catch(() => say('Couldn’t clear the focus. Try again.')); }} style={{ marginTop: S[4] }} />
              ) : (
                <View style={s.focusBox}>
                  <Text style={[T.body, { marginBottom: S[3] }]}>Set as current focus</Text>
                  <View style={s.focusChips}>
                    <Chip title="No timer" on={false} onPress={() => focusOn(null)} />
                    {(() => {
                      const planMin = Number(form.durationMin) || 0;
                      const list = FOCUS_TIMER_CHOICES.slice(0, 6);
                      const mins = planMin > 0 && planMin <= 240 && !list.includes(planMin) ? [planMin, ...list.slice(0, 5)] : list;
                      return mins.map((m) => <Chip key={m} title={fmtDuration(m)} on={false} onPress={() => focusOn(m)} />);
                    })()}
                  </View>
                </View>
              )
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  focusBox: { marginTop: S[6] },
  focusChips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  input: {
    backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: 12,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, textAlignVertical: 'top',
  },
  small: { flex: 1, paddingVertical: 9, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  chipsLine: { gap: S[2], paddingRight: S[5] },
  timeRow: { flexDirection: 'row', alignItems: 'center', marginTop: S[4], minHeight: 44 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: S[2], marginTop: S[2] },
  addRow: { minHeight: 44, justifyContent: 'center' },
  link: { color: C.gold, fontSize: 15, fontWeight: '600' },
  clear: { color: C.text2, fontSize: 14 },
  exCard: { backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, paddingHorizontal: S[4], paddingTop: S[2], marginBottom: S[3] },
  exHead: { flexDirection: 'row', alignItems: 'center', gap: S[3] },
});
