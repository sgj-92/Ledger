// A new request, or a task of my own (index.html openHomeNew): who it's for, who asked, what's
// needed and why, a checklist, when, a note, and whether everyone at Home sees it.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import { Button, Chip, SheetHead } from '../ui/parts';
import { Label, Opt, When } from '../ui/Home';
import { C, R, S, T } from '../ui/theme';
import { activeMembers, listLines, meFirst, nameOf, newRequestDoc, settleAsker } from '../core/home';
import { addDays } from '../core/dates';

export default function HomeNewSheet() {
  const p = useLocalSearchParams<{ forMe?: string; checklist?: string }>();
  const { say } = useStore();
  const h = useHome(), c = h.ctx, me = h.me;
  const people = meFirst(c, activeMembers(c));
  // chosen people; until then, me (read now, not when the sheet opened)
  const [forPick, setFor] = useState<string | null>(null);
  const [byPick, setBy] = useState<string | null>(null);
  const forUid = forPick || (p.forMe ? me : null);
  const [text, setText] = useState('');
  const [why, setWhy] = useState('');
  const [withList, setWithList] = useState(!!p.checklist);
  const [list, setList] = useState('');
  const [timing, setTiming] = useState('today');
  const [date, setDate] = useState(addDays(c.today, 1));
  const [note, setNote] = useState('');
  const [shareTouched, setShareTouched] = useState(false);
  const [sharedPick, setShared] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const self = forUid === me;
  const by = forUid ? settleAsker(c, forUid, byPick || me) : byPick || me;
  const shared = shareTouched ? sharedPick : self;
  const fromOn = c.admin || self;
  const textLabel = self ? (by === me ? 'What will you do?' : 'What did ' + nameOf(c, by) + ' ask you to do?') : (by === me ? 'What’s needed?' : 'What did ' + nameOf(c, by) + ' ask for?');

  async function save() {
    const t = text.trim();
    if (!forUid) { setErr('Choose who it’s for.'); return; }
    if (!t) { setErr('Say what’s needed.'); return; }
    setBusy(true); setErr('');
    const items = withList ? listLines(list).slice(0, 40) : [];
    const d = timing === 'date' ? date : null;
    const rec = newRequestDoc(h.homeId, me, { forUid, byUid: by, text: t, why, note, timing: timing as 'today', date: d, shared, items }, new Date().toISOString());
    await hd.create(hd.newId(), rec, me, { timing, date: d, onBehalf: by !== me }, items);
    router.back();
    say(self ? (shared ? 'Added to Home — everyone can see it' : 'Added to Home') : 'Sent to ' + nameOf(c, forUid));
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title={self ? 'New task' : 'New request'} onClose={() => router.back()} closeLabel="Cancel" />
        <Label t="For" />
        <View style={s.chips}>
          {people.map((m) => <Chip key={m.uid} title={m.uid === me ? 'Me' : m.displayName || 'Someone'} on={forUid === m.uid} onPress={() => setFor(m.uid)} />)}
        </View>
        {fromOn ? (
          <View>
            <Label t="Asked by" />
            <View style={s.chips}>
              {people.filter((m) => self || m.uid !== forUid).map((m) => <Chip key={m.uid} title={m.uid === me ? 'Me' : m.displayName || 'Someone'} on={by === m.uid} onPress={() => setBy(m.uid)} />)}
            </View>
            {by !== me ? (
              <Text style={[T.meta, { marginTop: S[2] }]}>
                {self ? nameOf(c, by) + ' asked you in person. It shows as from ' + nameOf(c, by) + ', added by you.' : 'You’re adding it for ' + nameOf(c, by) + '. It shows as created by you on their behalf.'}
              </Text>
            ) : null}
          </View>
        ) : null}
        <Label t={textLabel} />
        <TextInput
          style={[s.input, s.multi]} value={text} onChangeText={setText} multiline maxLength={280} placeholder={withList ? 'e.g. Weekly groceries' : undefined}
          placeholderTextColor={C.text3} accessibilityLabel={textLabel}
        />
        <Label t="Why it matters" opt />
        <TextInput
          style={[s.input, s.multi]} value={why} onChangeText={setWhy} multiline maxLength={300} placeholder="So they know the reason — e.g. so Magda can iron ahead of Sunday"
          placeholderTextColor={C.text3} accessibilityLabel="Why it matters"
        />
        <Opt title="With a checklist" sub="Things to tick off — the shopping, say." on={withList} onPress={() => setWithList(!withList)} />
        {withList ? (
          <View>
            <Label t="Items — one per line" />
            <TextInput style={[s.input, { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }]} value={list} onChangeText={setList} multiline maxLength={4000}
              placeholder={'Milk\nEggs\nRice'} placeholderTextColor={C.text3} accessibilityLabel="Items, one per line" />
          </View>
        ) : null}
        <When timing={timing} setTiming={setTiming} date={date} setDate={setDate} noneLabel="No preference" today={c.today} />
        <Label t="Note" opt />
        <TextInput style={[s.input, s.multi]} value={note} onChangeText={setNote} multiline maxLength={500} accessibilityLabel="Note" />
        <Opt title="Everyone at Home can see it" sub="Otherwise only the people in it." on={shared} onPress={() => { setShareTouched(true); setShared(!shared); }} />
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityRole="alert">{err}</Text> : null}
        <Button title={self ? 'Add to Home' : 'Send request'} onPress={save} disabled={busy} style={{ marginTop: S[5] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  multi: { minHeight: 72, paddingTop: 12, textAlignVertical: 'top' },
});
