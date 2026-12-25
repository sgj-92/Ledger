// The week's meals at Home (index.html openMealsSheet): this week or next, each day's breakfast,
// lunch and dinner for each of them, who's cooking, and a note. Shaun and Abi change it; a tap
// on a meal opens its editor under that day ("Same for" writes it for the others too).
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import { SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { C, R, S, T } from '../ui/theme';
import {
  MEAL_COOK_OTHER, MEAL_DAYS, MEAL_SLOTS, activeMembers, cookName, cookPatch, mealsAny, mealsCell, mealsCook, mealsDayOf, mealsNote, mealsPeople, mealsRange,
  mealsWeeks, meFirst, notePatch, shortDay,
} from '../core/home';
import { addDays } from '../core/dates';

const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
type Edit = { day: string; pid: string; slot: string } | null;

export default function HomeMealsSheet() {
  const h = useHome(), c = h.ctx, admin = c.admin;
  const [week, setWeek] = useState(0);
  const [edit, setEdit] = useState<Edit>(null);
  const [draft, setDraft] = useState('');
  const [also, setAlso] = useState<Record<string, boolean>>({});
  const weeks = mealsWeeks(c.today), ws = weeks[week], d = h.meals[ws];
  const people = mealsPeople(c, h.meals, ws, h.homeId);
  const write = (patch: Record<string, unknown>) => hd.mealsWrite(h.homeId, ws, h.me, !!d, people, patch);
  const todayKey = week === 0 ? mealsDayOf(c.today) : '';

  function open(day: string, pid: string, slot: string) {
    setEdit({ day, pid, slot });
    setDraft(slot === 'note' ? mealsNote(d, day) : mealsCell(d, day, pid, slot));
    setAlso({});
  }
  function save(text?: string) {
    if (!edit) return;
    const v = String(text != null ? text : draft).replace(/\s+/g, ' ').trim().slice(0, 200);
    if (edit.slot === 'note') write(notePatch(edit.day, v));
    else {
      const ids = [edit.pid, ...Object.keys(also).filter((k) => also[k])];
      const meals: Record<string, Record<string, string>> = {};
      ids.forEach((pid) => { meals[pid] = { [edit.slot]: v }; });
      write({ days: { [edit.day]: { meals } } });
    }
    setEdit(null);
  }
  async function cook(day: string, slot: string) {
    const cur = mealsCook(d, day, slot);
    const opts: [string, string][] = meFirst(c, activeMembers(c)).map((m) => [m.uid, m.uid === h.me ? 'Me' : m.displayName || 'Someone'] as [string, string])
      .concat([['out', MEAL_COOK_OTHER.out], ['takeaway', MEAL_COOK_OTHER.takeaway]]);
    if (cur) opts.push(['', 'Nobody']);
    const label = LONG[MEAL_DAYS.indexOf(day)] + ' · ' + (MEAL_SLOTS.find((x) => x[0] === slot) || ['', ''])[1] + ' · who’s cooking?';
    const i = await choose(label, opts.map((o) => o[1]), opts.findIndex((o) => o[0] === cur));
    if (i >= 0) write(cookPatch(day, slot, opts[i][0]));
  }

  const editor = (day: string) => {
    if (!edit || edit.day !== day) return null;
    const isNote = edit.slot === 'note';
    const who = isNote ? '' : (people.find((p) => p.id === edit.pid) || { name: '' }).name;
    const slot = isNote ? 'Note' : (MEAL_SLOTS.find((x) => x[0] === edit.slot) || ['', ''])[1];
    return (
      <View style={s.panel}>
        <Text style={[T.meta, { color: C.text2, fontWeight: '600' }]}>{LONG[MEAL_DAYS.indexOf(day)] + ' · ' + slot + (who ? ' · ' + who : '')}</Text>
        <TextInput
          style={[s.input, { marginTop: S[2] }]} value={draft} onChangeText={setDraft} autoFocus maxLength={200} returnKeyType="done" onSubmitEditing={() => save()}
          placeholder={isNote ? 'Eating out, leftovers, a birthday…' : 'e.g. Chicken and rice'} placeholderTextColor={C.text3} accessibilityLabel="Meal"
        />
        {!isNote && people.length > 1 ? (
          <View style={[s.row, { marginTop: S[2] }]}>
            <Text style={T.meta}>Same for</Text>
            {people.filter((p) => p.id !== edit.pid).map((p) => (
              <Pressable key={p.id} onPress={() => setAlso({ ...also, [p.id]: !also[p.id] })} accessibilityRole="button" accessibilityState={{ selected: !!also[p.id] }}
                style={[s.chip, also[p.id] && { backgroundColor: C.gold }]}>
                <Text style={{ color: also[p.id] ? C.ink : C.text, fontWeight: '600', fontSize: 13 }}>{p.name}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={[s.row, { justifyContent: 'flex-end', marginTop: S[3] }]}>
          {draft ? <Pressable onPress={() => save('')} accessibilityRole="button" style={s.act}><Text style={{ color: C.text2, fontWeight: '600' }}>Clear</Text></Pressable> : null}
          <Pressable onPress={() => setEdit(null)} accessibilityRole="button" style={s.act}><Text style={{ color: C.text, fontWeight: '600' }}>Cancel</Text></Pressable>
          <Pressable onPress={() => save()} accessibilityRole="button" style={[s.act, { backgroundColor: C.gold }]}><Text style={{ color: C.ink, fontWeight: '700' }}>Save</Text></Pressable>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Meals" sub={admin ? 'Breakfast, lunch and dinner, for each of them.' : 'What’s planned to eat, by Shaun and Abi.'} onClose={() => router.back()} />
        <View style={s.weeks} accessibilityRole="tablist">
          {weeks.map((w, i) => (
            <Pressable key={w} onPress={() => { setWeek(i); setEdit(null); }} accessibilityRole="tab" accessibilityState={{ selected: week === i }} style={[s.week, week === i && s.weekOn]}>
              <Text style={{ color: week === i ? C.ink : C.text2, fontWeight: '600', fontSize: 13 }}>{(i ? 'Next week' : 'This week') + ' · ' + mealsRange(w)}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[T.meta, { marginTop: S[3] }]}>{'For ' + people.map((p) => p.name).join(' · ')}</Text>
        {!admin && !mealsAny(d, people) ? <Text style={[T.sub, { marginTop: S[4] }]}>Nothing planned for this week yet.</Text> : null}
        {(admin || mealsAny(d, people)) ? MEAL_DAYS.map((day, i) => {
          const note = mealsNote(d, day);
          return (
            <View key={day} style={[s.day, day === todayKey && { borderColor: C.gold2 }]}>
              <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={[T.body, { fontWeight: '700' }]}>{LONG[i]}<Text style={T.meta}>{'  ' + shortDay(addDays(ws, i)).split(' ').slice(1).join(' ')}</Text></Text>
                {day === todayKey ? <Text style={{ color: C.gold, fontSize: 12, fontWeight: '700' }}>TODAY</Text> : null}
              </View>
              {note || admin ? (
                <Pressable disabled={!admin} onPress={() => open(day, '', 'note')} accessibilityRole={admin ? 'button' : undefined} accessibilityLabel={'Note' + (note ? ': ' + note : admin ? ': add' : '')}
                  style={{ minHeight: 32, justifyContent: 'center' }}>
                  <Text style={[T.sub, !note && { color: C.text3 }]}>{note || '+ Note'}</Text>
                </Pressable>
              ) : null}
              {MEAL_SLOTS.map(([slot, label]) => {
                const ck = cookName(c, mealsCook(d, day, slot));
                return (
                  <View key={slot} style={s.slot}>
                    <Pressable disabled={!admin} onPress={() => cook(day, slot)} accessibilityRole={admin ? 'button' : undefined}
                      accessibilityLabel={label + ': ' + (ck ? 'cooking, ' + ck : 'nobody cooking yet') + (admin ? '. Choose who' : '')} style={s.slotHead}>
                      <Text style={[T.meta, { color: C.text2, fontWeight: '600' }]}>{label}</Text>
                      <Text style={[T.meta, { fontSize: 12 }, ck ? { color: C.gold } : null]}>{ck || (admin ? '+ Cook' : '')}</Text>
                    </Pressable>
                    <View style={{ flex: 1, gap: 2 }}>
                      {people.map((p) => {
                        const v = mealsCell(d, day, p.id, slot);
                        const on = edit && edit.day === day && edit.pid === p.id && edit.slot === slot;
                        return (
                          <Pressable key={p.id} disabled={!admin} onPress={() => open(day, p.id, slot)} accessibilityRole={admin ? 'button' : undefined}
                            accessibilityLabel={p.name + ', ' + label + (v ? ': ' + v : admin ? ': add' : ': nothing planned')} style={[s.cell, on && { backgroundColor: C.goldSoft }]}>
                            <Text style={[T.meta, { width: 64 }]} numberOfLines={1}>{p.name}</Text>
                            <Text style={[T.sub, { flex: 1 }, !v && { color: C.text3 }]} numberOfLines={2}>{v || (admin ? '+' : '–')}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
              {editor(day)}
            </View>
          );
        }) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  weeks: { flexDirection: 'row', gap: S[2], marginTop: S[1] },
  week: { flex: 1, minHeight: 40, borderRadius: R.sm, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  weekOn: { backgroundColor: C.gold },
  day: { marginTop: S[4], backgroundColor: C.surface2, borderRadius: R.md, padding: S[3], borderWidth: 1, borderColor: 'transparent' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: S[2] },
  slot: { flexDirection: 'row', gap: S[3], paddingVertical: S[2], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  slotHead: { width: 78, minHeight: 36 },
  cell: { flexDirection: 'row', alignItems: 'center', gap: S[2], minHeight: 32, borderRadius: 8, paddingHorizontal: 4 },
  panel: { marginTop: S[3], backgroundColor: C.surface3, borderRadius: R.md, padding: S[3] },
  input: { minHeight: 44, backgroundColor: C.surface, borderRadius: R.sm, color: C.text, fontSize: 16, paddingHorizontal: S[3], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  chip: { minHeight: 32, paddingHorizontal: S[3], borderRadius: 16, backgroundColor: C.surface2, justifyContent: 'center' },
  act: { minHeight: 40, paddingHorizontal: S[4], borderRadius: R.sm, justifyContent: 'center', backgroundColor: C.surface2 },
});
