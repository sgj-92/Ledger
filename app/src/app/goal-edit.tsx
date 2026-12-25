// New goal, new 90-day goal, or edit one (index.html openPrioritySheet): the goal, its area and
// horizon (a 90-day goal's quarter and the year goal it's part of), why it matters, and how it's
// measured (none, a number, or Ledger's records). Save builds on the stored record. Editing also
// marks it achieved or dropped, makes it active again, or deletes it (two taps).
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { useMe } from '../data/meStore';
import { Button, Chip, SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { C, R, S, T } from '../ui/theme';
import { relativeDayLabel } from '../core/dates';
import { EVIDENCE_TYPES, nextQuarterOf, quarterLabel, quarterOf } from '../core/me';
import {
  GoalForm, GoalRec, activeGoals, byGoalOrder, fmtMeasure, goalArea, goalById, goalFromForm, goalHorizon, goalStatus, goalStatusPatch, goalValues,
} from '../core/goals';

export default function GoalEdit() {
  const p = useLocalSearchParams<{ id?: string; area?: string; horizon?: string; parentId?: string }>();
  const { goals, ctx } = useMe();
  const existing = p.id ? goalById(ctx, String(p.id)) : null;
  if (p.id && !existing) {
    return (
      <View style={s.wrap}>
        <SheetHead title="Edit goal" onClose={() => router.back()} />
        <Text style={T.sub}>{goals.length ? 'This goal has been deleted.' : 'Loading…'}</Text>
      </View>
    );
  }
  return <Form key={existing ? existing.id : 'new'} existing={existing} opts={p} />;
}

function hintFor(v: string): string {
  if (v === 'weight') return 'Uses your weight entries and the target weight under Targets.';
  if (v === 'actions') return 'Counts actions linked to this goal, or to an outcome that moves it.';
  if (v === 'nutrition') return 'Counts the nutrition days you log.';
  if (v === 'training') return 'Counts every training session you log.';
  const label = (EVIDENCE_TYPES.find((e) => e.key === v) || { label: '' }).label;
  return 'Counts the ' + (v === 'hiit' ? 'HIIT' : label.toLowerCase()) + ' sessions you log.';
}

function Form({ existing, opts }: { existing: GoalRec | null; opts: { area?: string; horizon?: string; parentId?: string } }) {
  const { today, say } = useStore();
  const { ctx, goals } = useMe();
  const g = existing || ({ id: '' } as GoalRec);
  const m = g.measure && g.measure.kind === 'number' ? g.measure : null;
  const cq = quarterOf(today), nq = nextQuarterOf(cq);
  const initialPeriod = existing && goalHorizon(g) === 'quarter' && g.period ? g.period : cq;
  const quarters = [cq, nq].includes(initialPeriod) ? [cq, nq] : [initialPeriod, cq, nq];
  const vals = goalValues(g);
  const st = goalStatus(g);
  const [f, setF] = useState<GoalForm>({
    title: String(g.title || ''), why: String(g.why || g.note || ''),
    area: goalArea(ctx, existing) || (opts.area === 'personal' ? 'personal' : 'business'),
    horizon: existing ? goalHorizon(g) : opts.horizon === 'quarter' ? 'quarter' : 'year',
    quarter: initialPeriod, parentId: (existing ? g.parentId : opts.parentId) || null,
    measureKind: m ? 'number' : g.evidenceType ? 'records' : 'none',
    unit: m && m.unit ? String(m.unit) : '', start: m && m.start != null ? String(m.start) : '', target: m && m.target != null ? String(m.target) : '',
    newValue: '', evidence: String(g.evidenceType || 'training'),
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const titleRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const set = (patch: Partial<GoalForm>) => setF((x) => ({ ...x, ...patch }));

  const parents = activeGoals(goals).filter((q) => goalHorizon(q) === 'year' && goalArea(ctx, q) === f.area && q.id !== g.id).sort(byGoalOrder(today));
  const curParent = f.parentId ? goalById(ctx, f.parentId) : null;
  const parentList = curParent && !parents.some((q) => q.id === curParent.id) ? [...parents, curParent] : parents;
  const kids = existing ? goals.filter((q) => q.parentId === g.id).length : 0;

  async function pickParent() {
    const i = await choose('Part of', ['No year goal', ...parentList.map((q) => String(q.title || 'Untitled goal'))], curParent ? parentList.indexOf(curParent) + 1 : 0);
    if (i < 0) return;
    set({ parentId: i === 0 ? null : parentList[i - 1].id });
  }
  async function pickEvidence() {
    const i = await choose('From', EVIDENCE_TYPES.map((e) => e.label), EVIDENCE_TYPES.findIndex((e) => e.key === f.evidence));
    if (i >= 0) set({ evidence: EVIDENCE_TYPES[i].key });
  }
  function save() {
    if (!f.title.trim()) { titleRef.current?.focus(); return; }
    const now = new Date().toISOString();
    const rec = goalFromForm(existing, f, today, now);
    const id = existing ? existing.id : fb.newRecordId('ledger_priorities');
    fb.setRecord('ledger_priorities', id, rec as Record<string, unknown>);
    router.back();
  }
  function setStatus(status: 'active' | 'achieved' | 'dropped') {
    if (!existing) return;
    fb.patchRecord('ledger_priorities', existing.id, goalStatusPatch(status, new Date().toISOString()) as Record<string, unknown>);
    router.back();
  }
  function del() {
    if (!existing) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    fb.deleteRecord('ledger_priorities', existing.id);
    say('Goal deleted');
    router.dismissAll();
  }

  const quarter = f.horizon === 'quarter';
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={existing ? 'Edit goal' : quarter ? 'New 90-day goal' : 'New goal'} onClose={() => router.back()} />
        <Text style={s.label}>Goal</Text>
        <TextInput
          ref={titleRef} style={s.input} value={f.title} onChangeText={(t) => set({ title: t })} maxLength={200} autoFocus={!existing}
          placeholder={quarter ? 'e.g. Five new retainer clients' : 'e.g. £60k revenue this year'} placeholderTextColor={C.text3} accessibilityLabel="Goal"
        />
        <Text style={s.label}>Area</Text>
        <View style={s.chips}>
          <Chip title="Business" on={f.area === 'business'} onPress={() => set({ area: 'business' })} />
          <Chip title="Personal" on={f.area === 'personal'} onPress={() => set({ area: 'personal' })} />
        </View>
        <Text style={s.label}>Horizon</Text>
        <View style={s.chips}>
          <Chip title="This year" on={!quarter} onPress={() => set({ horizon: 'year' })} />
          <Chip title="90 days" on={quarter} onPress={() => set({ horizon: 'quarter' })} />
        </View>
        {quarter ? (
          <>
            <Text style={s.label}>Quarter</Text>
            <View style={s.chips}>{quarters.map((q) => <Chip key={q} title={quarterLabel(q, today)} on={f.quarter === q} onPress={() => set({ quarter: q })} />)}</View>
            <Text style={s.label}>Part of</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Part of" onPress={pickParent} style={s.select}>
              <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>{curParent ? curParent.title : 'No year goal'}</Text>
              <Text style={{ color: C.text3, fontSize: 18 }}>⌄</Text>
            </Pressable>
          </>
        ) : null}
        <Text style={s.label}>Why it matters (optional)</Text>
        <TextInput
          style={[s.input, { minHeight: 70, textAlignVertical: 'top' }]} value={f.why} onChangeText={(t) => set({ why: t })} multiline
          placeholder="What reaching it changes" placeholderTextColor={C.text3} accessibilityLabel="Why it matters"
        />
        <Text style={s.label}>Measure</Text>
        <View style={s.chips}>
          <Chip title="None" on={f.measureKind === 'none'} onPress={() => set({ measureKind: 'none' })} />
          <Chip title="A number" on={f.measureKind === 'number'} onPress={() => set({ measureKind: 'number' })} />
          <Chip title="Ledger records" on={f.measureKind === 'records'} onPress={() => set({ measureKind: 'records' })} />
        </View>
        {f.measureKind === 'number' ? (
          <>
            <View style={{ flexDirection: 'row', gap: S[3] }}>
              <NumField label="Unit" value={f.unit} onChange={(t) => set({ unit: t })} placeholder="£, clients" text max={16} />
              <NumField label="Start" value={f.start} onChange={(t) => set({ start: t })} placeholder="0" />
              <NumField label="Target" value={f.target} onChange={(t) => set({ target: t })} />
            </View>
            <NumField label={vals.length ? 'New value' : 'Value now (optional)'} value={f.newValue} onChange={(t) => set({ newValue: t })} />
            {vals.slice(-3).reverse().map((v) => (
              <View key={v.date} style={s.valueRow}>
                <Text style={T.body}>{fmtMeasure(Number(v.value), m ? m.unit : '')}</Text>
                <Text style={T.meta}>{relativeDayLabel(v.date, today)}</Text>
              </View>
            ))}
          </>
        ) : f.measureKind === 'records' ? (
          <>
            <Text style={s.label}>From</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="From" onPress={pickEvidence} style={s.select}>
              <Text style={[T.body, { flex: 1 }]}>{(EVIDENCE_TYPES.find((e) => e.key === f.evidence) || EVIDENCE_TYPES[1]).label}</Text>
              <Text style={{ color: C.text3, fontSize: 18 }}>⌄</Text>
            </Pressable>
            <Text style={s.hint}>{hintFor(f.evidence)}</Text>
          </>
        ) : <Text style={s.hint}>Fine for goals that aren’t measured. Actions linked to it still show when you complete them.</Text>}

        <Button title="Save" onPress={save} style={{ marginTop: S[6] }} />

        {existing ? (
          <View style={s.rows}>
            {st === 'active' ? (
              <>
                <ActRow label="Mark achieved" glyph="✓" onPress={() => setStatus('achieved')} />
                <ActRow label="Drop this goal" meta="kept in the record" glyph="×" onPress={() => setStatus('dropped')} />
              </>
            ) : <ActRow label="Make active again" glyph="◎" onPress={() => setStatus('active')} />}
            <ActRow
              danger glyph="×" onPress={del}
              label={confirmDelete ? 'Tap again to delete' : 'Delete goal'}
              meta={confirmDelete ? (kids ? 'its ' + kids + ' 90-day goal' + (kids === 1 ? '' : 's') + ' will stand on their own' : 'it can’t be undone') : 'for a duplicate or a mistake'}
            />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function NumField({ label, value, onChange, placeholder, text, max }: { label: string; value: string; onChange: (t: string) => void; placeholder?: string; text?: boolean; max?: number }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        style={s.input} value={value} onChangeText={onChange} keyboardType={text ? 'default' : 'decimal-pad'} maxLength={max}
        placeholder={placeholder} placeholderTextColor={C.text3} accessibilityLabel={label}
      />
    </View>
  );
}

function ActRow({ label, meta, glyph, onPress, danger }: { label: string; meta?: string; glyph: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.act, pressed && { backgroundColor: C.surface2 }]}>
      <Text style={[s.actIc, danger && { color: C.danger }]}>{glyph}</Text>
      <Text style={[T.body, { flex: 1 }, danger && { color: C.danger }]}>{label}</Text>
      {meta ? <Text style={T.meta}>{meta}</Text> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[5], marginBottom: S[2] } as object,
  input: { backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], paddingVertical: S[3], minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  select: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface2, borderRadius: R.md, paddingHorizontal: S[4], minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  hint: { ...T.meta, marginTop: S[2], lineHeight: 18 } as object,
  valueRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 36, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rows: { marginTop: S[6], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  act: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line2 },
  actIc: { width: 22, textAlign: 'center', color: C.text2, fontSize: 16 },
});
