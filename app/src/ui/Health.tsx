// Today's Health & fitness (index.html renderPlanWidget, primary): one line per planned
// training (tap to log it, or see what was recorded), the Food Plan, the Nutrition Plan and
// the day's constraint; "Edit plan" opens the Day Plan at this section.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { SectionHead } from './parts';
import { C, S, T } from './theme';
import { TYPE_LABEL } from '../core/flow';
import { planMeals } from '../core/meals';
import { nutritionShown } from '../core/training';

export function Health() {
  const { plan, today } = useStore();
  const types = (plan && !plan.restDay ? plan.trainingTypes || [] : []).filter((t) => TYPE_LABEL[t]);
  const det = ((plan && plan.trainingDetails) || {}) as Record<string, Record<string, unknown>>;
  const meals = planMeals(plan, today);
  const eaten = meals.filter((m) => m.completed).length;
  const nut = nutritionShown(plan as never);
  const rb = String((plan && plan.roadblocks) || '').split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
  const any = !!(plan && plan.restDay) || types.length || meals.length || nut || rb;
  const edit = (open = 'health') => router.push({ pathname: '/plan-day', params: { open } });

  const line = (k: string, key: string, label: string, v: string, onPress: () => void, done = false) => (
    <Pressable key={key} onPress={onPress} style={({ pressed }) => [s.line, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={label + ': ' + v}>
      <Text style={s.k}>{k}</Text>
      <Text style={[T.body, { flex: 1 }, done && { color: C.text2 }]} numberOfLines={2}>{(done ? '✓ ' : '') + v}</Text>
      <Text style={s.chev}>›</Text>
    </Pressable>
  );

  return (
    <View style={{ marginTop: S[6] }}>
      <SectionHead
        label="Health & fitness"
        right={(
          <Pressable accessibilityRole="button" onPress={() => edit()} hitSlop={10}>
            <Text style={{ color: C.gold, fontSize: 14, fontWeight: '600' }}>{any ? 'Edit plan' : 'Plan today'}</Text>
          </Pressable>
        )}
      />
      {!any ? <Text style={T.meta}>Nothing planned yet.</Text> : null}
      {plan && plan.restDay ? line('Training', 'rest', 'Training', 'Rest day', () => edit()) : null}
      {types.map((t, i) => {
        const d = det[t] || {};
        const when = [String(d.activityTime || '').slice(0, 5), d.durationMin ? d.durationMin + ' min' : ''].filter(Boolean).join(' · ');
        const v = [d.className ? 'Class · ' + String(d.className) : TYPE_LABEL[t], d.completed ? 'Recorded' : d.inProgress ? 'In progress' : when].filter(Boolean).join(' · ');
        return line(i ? '' : 'Training', 't' + t, TYPE_LABEL[t], v, () => router.push({ pathname: '/training', params: { type: t } }), !!d.completed);
      })}
      {meals.length ? line('Food', 'meals', 'Food Plan', meals.length + ' planned' + (eaten ? ' · ' + eaten + ' eaten' : ''), () => router.push('/meals'), eaten > 0 && eaten === meals.length) : null}
      {nut ? line('Nutrition', 'nut', 'Nutrition Plan', nut, () => edit()) : null}
      {rb ? line('Roadblock', 'rb', 'Roadblock', rb, () => edit('constraints')) : null}
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 46, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  k: { ...T.meta, width: 78 } as object,
  chev: { color: C.text3, fontSize: 18 },
});
