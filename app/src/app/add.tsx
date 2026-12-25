// Add an Action to today. Claude's "why it matters" line follows from the server, as for any
// new Action (onActionCreatedWhy). From Comms it carries the conversation and matter it is for
// (and the S&J client or team), and its day can be chosen (pick).
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useStore } from '../data/store';
import { Button, Chip, SheetHead } from '../ui/parts';
import { DayPicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { CATEGORIES } from '../core/actions';
import { relativeDayLabel } from '../core/dates';

export default function Add() {
  // a day other than today (the Day Plan) and an outcome it moves (the Outcome sheet) come as params
  const p = useLocalSearchParams<{
    date?: string; outcomeId?: string; category?: string; pick?: string; conversationId?: string; matterId?: string; clientId?: string; teamId?: string; sj?: string;
  }>();
  const { addAction, today } = useStore();
  const [date, setDate] = useState(String(p.date || today));
  const pick = p.pick === '1';
  const links: Record<string, unknown> = {};
  if (p.conversationId) links.conversationId = String(p.conversationId);
  if (p.matterId) links.matterId = String(p.matterId);
  // the S&J tab's + marks it S&J with neither (sj=1)
  if (p.clientId || p.teamId || p.sj === '1') Object.assign(links, { sj: true, clientId: p.clientId ? String(p.clientId) : null, teamId: p.teamId ? String(p.teamId) : null });
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState(String(p.category || 'work'));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function add() {
    const t = title.trim();
    if (!t) return;
    setBusy(true); setErr('');
    try { await addAction(t, { category: cat, date, originalDate: date, ...(p.outcomeId ? { outcomeId: String(p.outcomeId) } : {}), ...links }); router.back(); }
    catch { setErr('Couldn’t add it. Check your connection and try again.'); }
    finally { setBusy(false); }
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={pick ? 'Add action' : date === today ? 'Add to today' : 'Add to ' + relativeDayLabel(date, today)} onClose={() => router.back()} />
        <TextInput
          style={s.input} value={title} onChangeText={setTitle} placeholder="What needs doing?" placeholderTextColor={C.text3}
          autoFocus returnKeyType="done" onSubmitEditing={add} maxLength={200} accessibilityLabel="What needs doing"
        />
        {pick ? (
          <View style={s.day}>
            <Text style={T.body}>Day</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S[3] }}>
              <Text style={T.sub}>{relativeDayLabel(date, today)}</Text>
              <DayPicker label="Day" value={date} onChange={setDate} />
            </View>
          </View>
        ) : null}
        <Text style={[T.label, { marginTop: S[5], marginBottom: S[2] }]}>Kind</Text>
        <View style={s.chips}>
          {CATEGORIES.map((c) => <Chip key={c.key} title={c.label} on={cat === c.key} onPress={() => setCat(c.key)} />)}
        </View>
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]}>{err}</Text> : null}
        <Button title="Add" onPress={add} disabled={busy || !title.trim()} style={{ marginTop: S[6] }} />
        {/* the web's + offers Ask Claude beside adding by hand */}
        <Button kind="link" title="Ask Claude instead" onPress={() => router.replace('/ask')} style={{ marginTop: S[2] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  input: { minHeight: 52, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 17, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  day: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, marginTop: S[4], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
});
