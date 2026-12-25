// A symptom episode (index.html openSymptomSheet): dated by when symptoms were noticed, never by
// when the food was eaten. The optional link to an exposure is stored as "possible" and phrased
// that way. ?id= edits one; ?date= starts one noticed that day (today's without it), and
// ?exposureId= links it to the exposure it came from (Catch-up, the nutrition form). A legacy
// exposure (type 'gluten', from before gluten tracking moved into Nutrition) opens here too, in
// the plain form the web gives it: date, time and notes.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { Button, Chip, SheetHead } from '../ui/parts';
import { DayPicker, TimePicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { Sess, TYPE_LABEL, sessionDetailText } from '../core/me';
import { candidateExposures, exposureLabel, shortDayLabel } from '../core/catchup';
import { GLUTEN_SYMPTOMS, SEVERITY_LABEL, SymptomForm, legacyGlutenRecord, symptomFormOf, symptomRecord, toggleSymptom } from '../core/nutrition';

const nowHm = () => { const d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };

export default function Symptom() {
  const p = useLocalSearchParams<{ id?: string; date?: string; exposureId?: string }>();
  const { today } = useStore();
  const { sessions, loaded } = useMe();
  if (p.id) {
    const rec = sessions.find((x) => x.id === p.id) || null;
    if (!rec) {
      return (
        <View style={s.wrap}>
          <SheetHead title="Symptoms" sub={loaded ? 'This record is no longer here.' : undefined} onClose={() => router.back()} />
        </View>
      );
    }
    if (rec.type === 'gluten') return <Legacy key={rec.id} rec={rec} all={sessions} />;
    return <Editor key={rec.id} rec={rec} date={rec.date} exposureId="" sessions={sessions} today={today} />;
  }
  return <Editor rec={null} date={String(p.date || today)} exposureId={String(p.exposureId || '')} sessions={sessions} today={today} />;
}

function Editor({ rec, date, exposureId, sessions, today }: { rec: Sess | null; date: string; exposureId: string; sessions: Sess[]; today: string }) {
  const [f, setF] = useState<SymptomForm>(() => symptomFormOf(rec, date, exposureId, nowHm()));
  const set = (patch: Partial<SymptomForm>) => setF({ ...f, ...patch });
  const [confirm, setConfirm] = useState(false);
  // changing the onset date changes which exposures are even plausible
  const cands = candidateExposures(sessions, f.date || today);
  const linked = cands.some((x) => x.id === f.possibleExposureId) ? f.possibleExposureId : '';

  async function save() {
    const out = symptomRecord(rec, { ...f, date: f.date || today, possibleExposureId: linked }, new Date().toISOString());
    router.back();
    await fb.saveSession(rec ? rec.id : null, out);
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
        <SheetHead title="Symptoms" sub="Recorded for when you noticed them." onClose={() => router.back()} />
        <View style={s.line}>
          <Text style={[T.body, { flex: 1 }]}>Noticed on</Text>
          <DayPicker label="Noticed on" value={f.date || today} onChange={(d) => set({ date: d })} />
        </View>
        <View style={s.line}>
          <Text style={[T.body, { flex: 1 }]}>Time</Text>
          <TimePicker label="Time" value={f.onsetTime || nowHm()} onChange={(t) => set({ onsetTime: t })} />
        </View>

        <Text style={s.label}>Symptoms</Text>
        <View style={s.chips}>
          {GLUTEN_SYMPTOMS.map((sym) => <Chip key={sym} title={sym} on={f.symptoms.includes(sym)} onPress={() => set({ symptoms: toggleSymptom(f.symptoms, sym) })} />)}
        </View>

        <Text style={s.label}>Severity</Text>
        <View style={s.seg}>
          {Object.keys(SEVERITY_LABEL).map((k) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: f.severity === k }} onPress={() => set({ severity: f.severity === k ? null : k })}
              style={({ pressed }) => [s.segBtn, f.severity === k && s.segOn, pressed && { opacity: 0.7 }]}>
              <Text style={[s.segT, f.severity === k && { color: C.ink }]}>{SEVERITY_LABEL[k]}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={s.label}>Recovery time</Text>
        <TextInput style={s.input} value={f.recoveryTime} onChangeText={(t) => set({ recoveryTime: t })} placeholder="e.g. 1 day" placeholderTextColor={C.text3} accessibilityLabel="Recovery time" />

        <Text style={s.label}>Possible related exposure</Text>
        <View style={s.chips}>
          <Chip title="Not linked to an exposure" on={!linked} onPress={() => set({ possibleExposureId: '' })} />
          {cands.map((ex) => <Chip key={ex.id} title={shortDayLabel(ex.date) + ' · ' + exposureLabel(ex)} on={linked === ex.id} onPress={() => set({ possibleExposureId: ex.id })} />)}
        </View>
        <Text style={[T.meta, { marginTop: S[2], lineHeight: 18 }]}>
          {cands.length ? 'Recorded as a possible relationship only — Ledger keeps both dates and never claims a cause.' : 'No suspected exposure recorded in the previous few days.'}
        </Text>

        <Text style={s.label}>Notes</Text>
        <TextInput style={s.notes} value={f.notes} onChangeText={(t) => set({ notes: t })} multiline placeholder="Anything worth remembering" placeholderTextColor={C.text3} accessibilityLabel="Notes" />

        <Button title="Save" onPress={save} style={{ marginTop: S[7] }} />
        {rec ? <Button title={confirm ? 'Tap again to delete' : 'Delete'} kind="danger" onPress={remove} style={{ marginTop: S[2] }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Legacy({ rec, all }: { rec: Sess; all: Sess[] }) {
  const [date, setDate] = useState(rec.date);
  const [time, setTime] = useState(String(rec.activityTime || ''));
  const [notes, setNotes] = useState(String(rec.notes || ''));
  const [confirm, setConfirm] = useState(false);
  async function save() {
    router.back();
    await fb.saveSession(rec.id, legacyGlutenRecord(rec, { date, activityTime: time, notes }));
  }
  async function remove() {
    if (!confirm) { setConfirm(true); return; }
    router.back();
    await fb.deleteSession(rec.id);
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={TYPE_LABEL.gluten} sub={sessionDetailText(rec, all)} onClose={() => router.back()} />
        <View style={s.line}>
          <Text style={[T.body, { flex: 1 }]}>Date</Text>
          <DayPicker label="Date" value={date} onChange={setDate} />
        </View>
        <View style={s.line}>
          <Text style={[T.body, { flex: 1 }]}>Time</Text>
          {time ? <TimePicker label="Time" value={time} onChange={setTime} /> : null}
          <Pressable accessibilityRole="button" onPress={() => setTime(nowHm())} hitSlop={6} style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: S[2] }}>
            <Text style={{ color: C.gold, fontSize: 15, fontWeight: '600' }}>Now</Text>
          </Pressable>
        </View>
        <Text style={s.label}>Notes</Text>
        <TextInput style={s.notes} value={notes} onChangeText={setNotes} multiline placeholder="Anything worth remembering" placeholderTextColor={C.text3} accessibilityLabel="Notes" />
        <Button title="Save" onPress={save} style={{ marginTop: S[7] }} />
        <Button title={confirm ? 'Tap again to delete' : 'Delete'} kind="danger" onPress={remove} style={{ marginTop: S[2] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: S[3] },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  seg: { flexDirection: 'row', gap: S[2] },
  segBtn: { flex: 1, minHeight: 40, borderRadius: R.sm, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.gold },
  segT: { color: C.text2, fontSize: 14, fontWeight: '600' },
  input: { minHeight: 44, borderRadius: R.sm, backgroundColor: C.surface2, color: C.text, fontSize: 16, paddingHorizontal: S[3] },
  notes: { minHeight: 80, borderRadius: R.sm, backgroundColor: C.surface2, color: C.text, fontSize: 16, padding: S[3], textAlignVertical: 'top' },
});
