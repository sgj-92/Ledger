// The routine editor (index.html openRoutineEditor / openRoutineItemEditor): Morning Prime's
// Plan and Move, and the Evening Wind-down. Switch a step on or off, rename it (a linked step
// keeps its link), add a plain checklist item, delete one you added, and reorder: on the web
// by dragging, here with Reorder's up and down. Every change saves at once to
// presets.routines[section], the other sections kept.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import * as fb from '../data/firebase';
import { useStore } from '../data/store';
import { Button, Check, Chip, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import {
  added, editableRoutine, itemEditorSub, itemSub, moved, newRoutineId, relabelled, removed, ROUTINE_SECTION_LABEL,
  RoutineSection, routinesWith, routineSub, toggled,
} from '../core/primeRoutine';
import { RoutineItem } from '../core/types';

const SECTIONS: RoutineSection[] = ['plan', 'move', 'windDown'];

export default function RoutineEdit() {
  const p = useLocalSearchParams<{ section?: string }>();
  const { presets, say } = useStore();
  const [section, setSection] = useState<RoutineSection>(SECTIONS.includes(p.section as RoutineSection) ? (p.section as RoutineSection) : 'plan');
  const [editing, setEditing] = useState<RoutineItem | 'new' | null>(null);
  const [reorder, setReorder] = useState(false);
  const items = editableRoutine(section, presets);

  const persist = (next: RoutineItem[]) => fb.setPresetField('routines', routinesWith(presets, section, next));

  if (editing) {
    return (
      <ItemEditor
        item={editing === 'new' ? null : editing}
        onBack={() => setEditing(null)}
        onSave={(label) => {
          persist(editing === 'new' ? added(items, label, newRoutineId()) : relabelled(items, editing.id, label));
          setEditing(null);
        }}
        onDelete={editing !== 'new' && editing.custom ? () => {
          persist(removed(items, editing.id));
          setEditing(null);
          say('Deleted · ' + editing.label);
        } : undefined}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title={ROUTINE_SECTION_LABEL[section] + ' routine'} sub={routineSub(section)} onClose={() => router.back()} />
      <View style={s.chips} accessibilityRole="radiogroup">
        {SECTIONS.map((k) => (
          <Chip key={k} title={k === 'windDown' ? 'Wind-down' : ROUTINE_SECTION_LABEL[k]} on={section === k} onPress={() => { setSection(k); setReorder(false); }} />
        ))}
      </View>

      <View style={s.list}>
        {items.map((it, i) => {
          const off = it.enabled === false;
          return (
            <View key={it.id} style={[s.row, i > 0 && s.divider]}>
              <View style={[s.body, off && { opacity: 0.5 }]}>
                <Text style={T.body}>{it.label}</Text>
                <Text style={T.meta}>{itemSub(it)}{off ? ' · Off' : ''}</Text>
              </View>
              {reorder ? (
                <>
                  <RoundBtn label={'Move ' + it.label + ' up'} disabled={i === 0} onPress={() => persist(moved(items, it.id, -1))}><Text style={s.arrow}>↑</Text></RoundBtn>
                  <RoundBtn label={'Move ' + it.label + ' down'} disabled={i === items.length - 1} onPress={() => persist(moved(items, it.id, 1))}><Text style={s.arrow}>↓</Text></RoundBtn>
                </>
              ) : (
                <>
                  <RoundBtn label={(off ? 'Enable ' : 'Disable ') + it.label} on={!off} pressed={!off} onPress={() => persist(toggled(items, it.id))}>
                    {off ? <View style={s.offRing} /> : <Check color={C.ink} />}
                  </RoundBtn>
                  <RoundBtn label={'Edit ' + it.label} onPress={() => setEditing(it)}><Text style={s.pen}>✎</Text></RoundBtn>
                </>
              )}
            </View>
          );
        })}
      </View>

      {reorder ? (
        <Button title="Done" onPress={() => setReorder(false)} style={{ marginTop: S[5] }} />
      ) : (
        <>
          <Button title="+ Add item" kind="quiet" onPress={() => setEditing('new')} style={{ marginTop: S[5] }} />
          {items.length > 1 ? <Button title="Reorder" kind="link" onPress={() => setReorder(true)} style={{ marginTop: S[2] }} /> : null}
        </>
      )}
    </ScrollView>
  );
}

function RoundBtn({ label, onPress, children, on, pressed, disabled }: {
  label: string; onPress: () => void; children: React.ReactNode; on?: boolean; pressed?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      accessibilityState={pressed === undefined ? { disabled } : { selected: pressed, disabled }}
      onPress={onPress} hitSlop={4}
      style={({ pressed: p }) => [s.btn, on && s.btnOn, p && { opacity: 0.6 }, disabled && { opacity: 0.3 }]}
    >
      {children}
    </Pressable>
  );
}

function ItemEditor({ item, onBack, onSave, onDelete }: {
  item: RoutineItem | null; onBack: () => void; onSave: (label: string) => void; onDelete?: () => void;
}) {
  const [label, setLabel] = useState(item ? item.label : '');
  const [confirm, setConfirm] = useState(false);
  const ok = !!label.trim();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={item ? 'Edit item' : 'Add item'} sub={itemEditorSub(item)} onClose={onBack} closeLabel="Back" />
        <Text style={[T.label, { marginBottom: S[2] }]}>Label</Text>
        <TextInput
          style={s.input} value={label} onChangeText={setLabel} placeholder="e.g. Ten minutes of reading" placeholderTextColor={C.text3}
          autoFocus maxLength={80} accessibilityLabel="Label" returnKeyType="done" onSubmitEditing={() => { if (ok) onSave(label); }}
        />
        <Button title={item ? 'Save' : 'Add item'} onPress={() => onSave(label)} disabled={!ok} style={{ marginTop: S[6] }} />
        {onDelete ? (
          <Button title={confirm ? 'Tap again to delete' : 'Delete item'} kind="danger" onPress={() => (confirm ? onDelete() : setConfirm(true))} style={{ marginTop: S[2] }} />
        ) : null}
        <Button title="Back" kind="quiet" onPress={onBack} style={{ marginTop: S[3] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginBottom: S[4] },
  list: { backgroundColor: C.surface2, borderRadius: R.md, paddingHorizontal: S[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 60, paddingVertical: S[2] },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  body: { flex: 1 },
  btn: { width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  btnOn: { backgroundColor: C.gold, borderColor: C.gold },
  offRing: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.4, borderColor: C.text3 },
  pen: { color: C.text2, fontSize: 17 },
  arrow: { color: C.text, fontSize: 18, fontWeight: '600' },
  input: {
    minHeight: 52, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 17,
    paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
  },
});
