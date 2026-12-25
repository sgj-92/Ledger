// The day's Food Plan (index.html openPlanMealsSheet): the meals planned, ticked as they're
// eaten (into the food diary), added one or several at a time, and "No meals to plan today"
// when there's nothing to plan. Tap a meal to change it; empty it to remove it.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as fb from '../data/firebase';
import { useDayPlan, useDaySessions } from '../data/day';

import { useStore } from '../data/store';
import { Button, SheetHead, Tick } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import { addMeals, editMeal, isAccMeal, Meal, mealFoods, mealLabel, mealsSub, Nutrition, planMeals, toggleMeal } from '../core/meals';
import { lines } from '../core/sweep';

export default function Meals() {
  // any day's Food Plan (the Day Plan passes its date); today's by default
  const p = useLocalSearchParams<{ date?: string }>();
  const { today: now, saveSession, patchPrime } = useStore();
  const today = String(p.date || now);
  const { plan } = useDayPlan(today);
  const sessions = useDaySessions(today);
  const savePlanField = (field: string, value: unknown) => fb.setPlanFields(today, plan, { [field]: value });
  const meals = planMeals(plan, today);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const n = lines(draft).length;

  const save = (next: Meal[]) => savePlanField('meals', next);
  function add() {
    if (!n) return;
    save(addMeals(meals, draft));
    setDraft('');
  }
  async function tick(m: Meal) {
    const nutrition = (sessions.find((x) => x.type === 'nutrition') as unknown as Nutrition) || null;
    const r = toggleMeal(meals, m.id, nutrition, today, new Date().toISOString());
    if (r.nutrition) await saveSession(r.nutrition.id ? String(r.nutrition.id) : null, r.nutrition);
    save(r.meals);
  }
  function commitEdit(id: string) {
    save(editMeal(meals, id, editText));
    setEditing(null);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Food Plan" sub={mealsSub(meals)} onClose={() => router.back()} />

        {meals.length ? (
          <View style={s.group}>
            {meals.map((m, i) => (
              <View key={m.id} style={[s.row, i > 0 && s.rowLine]}>
                <Tick done={m.completed} label={(m.completed ? 'Mark not eaten: ' : 'Mark eaten: ') + mealLabel(m)} onPress={() => tick(m)} />
                {editing === m.id ? (
                  <TextInput
                    style={[T.body, s.edit]} value={editText} onChangeText={setEditText} autoFocus returnKeyType="done"
                    onSubmitEditing={() => commitEdit(m.id)} onBlur={() => commitEdit(m.id)} accessibilityLabel="Meal" maxLength={200}
                  />
                ) : (
                  <Pressable
                    style={{ flex: 1, marginLeft: S[3], paddingVertical: 12 }} disabled={isAccMeal(m)}
                    onPress={() => { setEditing(m.id); setEditText(m.text); }} accessibilityRole="button" accessibilityHint="Change or remove it"
                  >
                    <Text style={[T.body, m.completed && { color: C.text3, textDecorationLine: 'line-through' }]}>{mealLabel(m)}</Text>
                    {mealFoods(m) ? <Text style={[T.meta, { marginTop: 2 }]} numberOfLines={2}>{mealFoods(m)}</Text> : null}
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        ) : <Text style={[T.sub, { marginVertical: S[3] }]}>No meals planned for this day yet.</Text>}

        <Text style={s.label}>New meal <Text style={T.meta}>or paste several, one per line</Text></Text>
        <View style={s.add}>
          <TextInput
            style={[T.body, { flex: 1, paddingVertical: 12 }]} value={draft} onChangeText={setDraft} placeholder="e.g. Chicken and rice"
            placeholderTextColor={C.text3} multiline={n > 1 || draft.includes('\n')} blurOnSubmit={false} onSubmitEditing={add}
            returnKeyType="done" accessibilityLabel="New meal" maxLength={2000}
          />
          <Pressable onPress={add} disabled={!n} hitSlop={8} accessibilityRole="button" style={{ opacity: n ? 1 : 0.4, paddingLeft: S[3] }}>
            <Text style={{ color: C.gold, fontWeight: '700', fontSize: 16 }}>{n > 1 ? 'Add ' + n : 'Add'}</Text>
          </Pressable>
        </View>

        <Button title="Done" onPress={() => { if (n) add(); router.back(); }} style={{ marginTop: S[7] }} />
        {!meals.length && today === now ? (
          <Button title="No meals to plan today" kind="link" onPress={() => { patchPrime({ mealsAcknowledged: true }); router.back(); }} style={{ marginTop: S[2] }} />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  group: { backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: S[4] },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  edit: { flex: 1, marginLeft: S[3], paddingVertical: 12 },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  add: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface2, borderRadius: R.md,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, paddingHorizontal: S[4],
  },
});
