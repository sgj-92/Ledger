// The day's Nutrition record (index.html openSheet('nutrition') and renderNutritionReadOnly):
// how the day went, the food diary, the daily checks with a suspected gluten exposure, calories.
// ?date= opens that day's record (today's without it), or starts one. "Close nutrition" marks
// the day logged and shows its summary, with Reopen Nutrition. Saving builds on the stored
// record, so aCcountable's food and a ticked meal's diary line stay as they were.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useDaySessions } from '../data/day';
import { Button, SheetHead } from '../ui/parts';
import { DayPicker, TimePicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { DAY_COLOR, DAY_RATING_LABEL, Sess } from '../core/me';
import {
  AccFood, DAY_RATINGS, DIARY_MAX, EXPOSURE_CONFIDENCE_LABEL, NutritionForm, accFoodOf, accPair, accPending, closedRecord, dailyChecksSummary, diaryLinesOf,
  nutritionFormOf, nutritionRecord, reopenedRecord, withAccAdd,
} from '../core/nutrition';

const nowHm = () => { const d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export default function Nutrition() {
  const p = useLocalSearchParams<{ date?: string }>();
  const { today } = useStore();
  const date = String(p.date || today);
  const rec = (useDaySessions(date).find((x) => x.type === 'nutrition') as Sess | undefined) || null;
  // the summary just closed, until the record says so itself
  const [closedNow, setClosedNow] = useState<Record<string, unknown> | null>(null);
  const [reopened, setReopened] = useState(false);
  const shownClosed = closedNow || (rec && rec.closed && !reopened ? rec : null);
  if (shownClosed) {
    return (
      <Summary
        d={shownClosed as Sess} rec={rec}
        onReopen={() => {
          const base = (rec || shownClosed) as Sess;
          const r = reopenedRecord(base as Record<string, unknown>);
          fb.saveSession(base.id || null, r);
          setClosedNow(null); setReopened(true);
        }}
      />
    );
  }
  return <Form key={rec ? rec.id : 'new'} date={date} today={today} rec={rec} onClosed={setClosedNow} />;
}

function Form({ date, today, rec, onClosed }: { date: string; today: string; rec: Sess | null; onClosed: (r: Record<string, unknown>) => void }) {
  const [f, setF] = useState<NutritionForm | null>(null);
  const form = f || nutritionFormOf(rec, date);
  const set = (patch: Partial<NutritionForm>) => setF({ ...form, ...patch });
  const [checksOpen, setChecksOpen] = useState(!rec);
  const [confirm, setConfirm] = useState(false);
  const acc = accFoodOf(rec);

  const out = () => nutritionRecord(rec, form, new Date().toISOString());
  async function later() {
    const o = out();
    router.back();
    await fb.saveSession(rec ? rec.id : null, o);
  }
  async function close() {
    const o = closedRecord(out(), new Date().toISOString());
    const id = await fb.saveSession(rec ? rec.id : null, o);
    onClosed({ ...o, id });
  }
  // symptoms get their own dated record; the exposure is saved first so it can be linked to
  async function logSymptoms() {
    const id = await fb.saveSession(rec ? rec.id : null, out());
    router.replace({ pathname: '/symptom', params: { exposureId: id } });
  }
  async function remove() {
    if (!rec) return;
    if (!confirm) { setConfirm(true); return; }
    router.back();
    await fb.deleteSession(rec.id);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Nutrition" sub="Food fuels a remarkable you." onClose={() => router.back()} />
        <View style={s.line}>
          <Text style={[T.body, { flex: 1 }]}>Date</Text>
          <DayPicker label="Date" value={form.date} onChange={(d) => set({ date: d })} />
        </View>
        <View style={s.line}>
          <Text style={[T.body, { flex: 1 }]}>Time</Text>
          {form.activityTime ? <TimePicker label="Time" value={form.activityTime} onChange={(t) => set({ activityTime: t })} /> : null}
          <Pressable accessibilityRole="button" onPress={() => set({ activityTime: nowHm() })} hitSlop={6} style={s.now}><Text style={s.nowT}>Now</Text></Pressable>
        </View>

        <Text style={s.label}>How was the day?</Text>
        <View style={s.seg}>
          {DAY_RATINGS.map((r) => (
            <SegBtn key={r.value} title={r.label} on={form.dayRating === r.value} onPress={() => set({ dayRating: form.dayRating === r.value ? null : r.value })} />
          ))}
        </View>

        {acc ? <AccFoodView a={acc} rec={rec} /> : (
          <>
            <View style={s.labelRow}>
              <Text style={[s.label, { flex: 1 }]}>Food diary</Text>
              <Text style={T.meta}>{form.foodDiary.length + '/1,000'}</Text>
            </View>
            <TextInput
              style={s.diary} value={form.foodDiary} onChangeText={(t) => set({ foodDiary: t })} multiline maxLength={DIARY_MAX} accessibilityLabel="Food diary"
              placeholder="What did you eat today" placeholderTextColor={C.text3}
            />
          </>
        )}

        <Pressable accessibilityRole="button" accessibilityState={{ expanded: checksOpen }} onPress={() => setChecksOpen(!checksOpen)} style={s.checksHead}>
          <Text style={[T.body, { fontWeight: '600' }]}>Daily checks</Text>
          {!checksOpen ? <Text style={[T.meta, { flex: 1, marginLeft: S[3] }]} numberOfLines={1}>{dailyChecksSummary(form)}</Text> : <View style={{ flex: 1 }} />}
          <Text style={s.chev}>{checksOpen ? '⌃' : '⌄'}</Text>
        </Pressable>
        {checksOpen ? (
          <View>
            <YesNo label="Gluten-free" value={form.glutenFree} onChange={(v) => set({ glutenFree: v })} />
            <YesNo label="Minimal processed foods" value={form.minimalProcessed} onChange={(v) => set({ minimalProcessed: v })} />
            <YesNo label="Sufficient water intake" value={form.sufficientWater} onChange={(v) => set({ sufficientWater: v })} />
            <View style={s.yn}>
              <Text style={[T.body, { flex: 1 }]}>Approx. water amount</Text>
              <TextInput style={s.small} value={form.waterAmount} onChangeText={(t) => set({ waterAmount: t })} placeholder="e.g. 2L" placeholderTextColor={C.text3} accessibilityLabel="Approx. water amount" />
            </View>
            <YesNo label="Suspected gluten exposure" value={form.glutenExposure} onChange={(v) => set({ glutenExposure: v })} />
            {form.glutenExposure ? (
              // what was eaten and when; symptoms are a separate, separately dated record
              <View style={s.exposure}>
                <Field label="Possible source" value={form.glutenSource} onChange={(t) => set({ glutenSource: t })} placeholder="e.g. soy sauce at dinner" />
                <Field label="Approx. meal / time" value={form.glutenTime} onChange={(t) => set({ glutenTime: t })} placeholder="e.g. dinner, 19:30" />
                <Text style={s.label}>Confidence</Text>
                <View style={s.seg}>
                  {Object.keys(EXPOSURE_CONFIDENCE_LABEL).map((k) => (
                    <SegBtn key={k} title={EXPOSURE_CONFIDENCE_LABEL[k]} on={form.glutenConfidence === k} onPress={() => set({ glutenConfidence: k })} />
                  ))}
                </View>
                <Field label="Note (optional)" value={form.glutenNote} onChange={(t) => set({ glutenNote: t })} placeholder="anything worth remembering" />
                <Text style={[T.meta, { marginTop: S[3], lineHeight: 18 }]}>
                  Symptoms are recorded separately, on the day you actually notice them — often the next morning. Ledger keeps the two dates apart so a pattern can be seen honestly.
                </Text>
                <Pressable accessibilityRole="button" onPress={logSymptoms} style={({ pressed }) => [s.rowBtn, pressed && { opacity: 0.7 }]}>
                  <Text style={[T.body, { flex: 1 }]}>Log symptoms now</Text>
                  <Text style={s.chev}>›</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}

        <Text style={s.label}>Calories</Text>
        <TextInput style={s.input} value={form.calories} onChangeText={(t) => set({ calories: t })} keyboardType="number-pad" placeholder="2200" placeholderTextColor={C.text3} accessibilityLabel="Calories" />

        <Button title={'Close nutrition' + (form.date === today ? ' for today' : '')} onPress={close} style={{ marginTop: S[7] }} />
        <Button title="Save and finish later" kind="quiet" onPress={later} style={{ marginTop: S[2] }} />
        {rec ? <Button title={confirm ? 'Tap again to delete' : 'Delete'} kind="danger" onPress={remove} style={{ marginTop: S[2] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Summary({ d, rec, onReopen }: { d: Sess; rec: Sess | null; onReopen: () => void }) {
  const lines = diaryLinesOf(d);
  const rating = d.dayRating ? String(d.dayRating) : '';
  const color = rating === 'good' ? DAY_COLOR.good : rating === 'off-track' ? DAY_COLOR.bad : DAY_COLOR.neutral;
  const acc = accFoodOf(d);
  const row = (k: string, v: boolean | string, text?: boolean) => (
    <View style={s.sumRow} key={k}>
      <Text style={[T.body, { flex: 1 }]}>{k}</Text>
      <Text style={[T.body, { color: !text && !v ? C.text3 : C.text }]}>{text ? String(v) : v ? 'Yes' : 'No'}</Text>
    </View>
  );
  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Nutrition" onClose={() => router.back()} />
      {rating ? <Text style={{ color, fontSize: 13, fontWeight: '600', marginTop: S[1] }}>{DAY_RATING_LABEL[rating] || rating}</Text> : null}
      {acc ? <AccFoodView a={acc} rec={rec} /> : (
        <>
          <Text style={s.label}>Food diary</Text>
          {lines.length ? <Text style={[T.body, { lineHeight: 24 }]}>{lines.join('\n')}</Text> : <Text style={T.sub}>No food diary recorded</Text>}
        </>
      )}
      <Text style={s.label}>Daily checks</Text>
      {row('Gluten-free', !!d.glutenFree)}
      {row('Minimal processed', !!d.minimalProcessed)}
      {row('Water', !!d.sufficientWater)}
      {d.waterAmount ? row('Water amount', String(d.waterAmount), true) : null}
      {row('Suspected gluten', !!d.glutenExposure)}
      {d.calories ? (
        <>
          <Text style={s.label}>Calories</Text>
          <Text style={{ fontSize: 30, color: C.text, fontWeight: '600' }}>{String(d.calories)}</Text>
        </>
      ) : null}
      <Button title="Reopen Nutrition" kind="quiet" onPress={onReopen} style={{ marginTop: S[7] }} />
    </ScrollView>
  );
}

// the day's food from aCcountable: read here; food added goes to it as an entry, shown as
// sending until its next day includes it
function AccFoodView({ a, rec }: { a: AccFood; rec: Sess | null }) {
  const [text, setText] = useState('');
  const pairs = [
    ['Calories', accPair(a.eatenKcal, a.targetKcal, '')], ['Protein', accPair(a.proteinG, a.targetProteinG, ' g')],
    ['Carbs', accPair(a.carbsG, a.targetCarbsG, ' g')], ['Fat', accPair(a.fatG, a.targetFatG, ' g')],
  ].filter((x) => x[1]) as [string, string][];
  const diary = Array.isArray(a.diary) ? a.diary.map(String) : [];
  const pending = accPending(rec);
  function add() {
    if (!rec || !rec.id) return;
    const next = withAccAdd(rec, text, newId(), new Date().toISOString());
    if (!next) return;
    fb.saveSession(rec.id, next);
    setText('');
  }
  return (
    <View>
      <View style={s.labelRow}>
        <Text style={[s.label, { flex: 1 }]}>Food</Text>
        <Text style={[T.meta, { marginTop: S[6] }]}>from aCcountable</Text>
      </View>
      <View style={s.accNums}>
        {pairs.map(([l, v]) => (
          <View key={l} style={{ minWidth: '45%' }}>
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '600' }}>{v}</Text>
            <Text style={T.meta}>{l}</Text>
          </View>
        ))}
      </View>
      {a.dayType ? <Text style={[T.sub, { marginTop: S[2] }]}>{String(a.dayType)}</Text> : null}
      {diary.length ? diary.map((l, i) => <Text key={i} style={[T.body, { marginTop: S[1] }]}>{'• ' + l}</Text>) : <Text style={[T.sub, { marginTop: S[2] }]}>Nothing logged in aCcountable yet.</Text>}
      {pending.map((x) => (
        <View key={x.id} style={{ flexDirection: 'row', marginTop: S[1], gap: S[2] }}>
          <Text style={[T.body, { flex: 1, color: C.text2 }]}>{'• ' + x.text}</Text>
          <Text style={T.meta}>sending to aCcountable</Text>
        </View>
      ))}
      {rec && rec.id ? (
        <View style={s.accAdd}>
          <TextInput
            style={[s.input, { flex: 1, marginTop: 0 }]} value={text} onChangeText={setText} maxLength={300} returnKeyType="done" onSubmitEditing={add}
            placeholder="Add food — e.g. 2 eggs and toast" placeholderTextColor={C.text3} accessibilityLabel="Add food"
          />
          <Button title="Add" kind="quiet" onPress={add} disabled={!text.trim()} style={{ minHeight: 44 }} />
        </View>
      ) : null}
    </View>
  );
}

function SegBtn({ title, on, onPress }: { title: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress} style={({ pressed }) => [s.segBtn, on && s.segOn, pressed && { opacity: 0.7 }]}>
      <Text style={[s.segT, on && { color: C.ink }]}>{title}</Text>
    </Pressable>
  );
}
function YesNo({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={s.yn}>
      <Text style={[T.body, { flex: 1 }]}>{label}</Text>
      <View style={s.ynSeg} accessibilityRole="radiogroup" accessibilityLabel={label}>
        <SegBtn title="Yes" on={value} onPress={() => onChange(true)} />
        <SegBtn title="No" on={!value} onPress={() => onChange(false)} />
      </View>
    </View>
  );
}
function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (t: string) => void; placeholder: string }) {
  return (
    <>
      <Text style={s.label}>{label}</Text>
      <TextInput style={s.input} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.text3} accessibilityLabel={label} />
    </>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: S[3] },
  now: { minHeight: 36, justifyContent: 'center', paddingHorizontal: S[2] },
  nowT: { color: C.gold, fontSize: 15, fontWeight: '600' },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  labelRow: { flexDirection: 'row', alignItems: 'center' },
  seg: { flexDirection: 'row', gap: S[2] },
  segBtn: { flex: 1, minHeight: 40, borderRadius: R.sm, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S[3] },
  segOn: { backgroundColor: C.gold },
  segT: { color: C.text2, fontSize: 14, fontWeight: '600' },
  diary: { minHeight: 190, borderRadius: R.sm, backgroundColor: C.surface2, color: C.text, fontSize: 16, lineHeight: 22, padding: S[3], textAlignVertical: 'top' },
  checksHead: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginTop: S[5], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  chev: { color: C.text3, fontSize: 18 },
  yn: { flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: S[3], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  ynSeg: { flexDirection: 'row', gap: S[1], width: 128 },
  small: { width: 110, minHeight: 40, borderRadius: R.sm, backgroundColor: C.surface2, color: C.text, fontSize: 15, paddingHorizontal: S[3] },
  exposure: { paddingBottom: S[2] },
  input: { minHeight: 44, borderRadius: R.sm, backgroundColor: C.surface2, color: C.text, fontSize: 16, paddingHorizontal: S[3] },
  rowBtn: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginTop: S[3], paddingHorizontal: S[3], borderRadius: R.sm, backgroundColor: C.surface2 },
  sumRow: { flexDirection: 'row', alignItems: 'center', minHeight: 40, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  accNums: { flexDirection: 'row', flexWrap: 'wrap', rowGap: S[3], columnGap: S[4] },
  accAdd: { flexDirection: 'row', alignItems: 'center', gap: S[2], marginTop: S[3] },
});
