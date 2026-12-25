// The Comms sweep's channels (index.html openSweepChannelsSheet): the places he checks for
// messages, one per line, in the order he goes through them; and Outlook & Teams (2026-11-11):
// Connect or Disconnect Microsoft 365, and which channel its mail and its chats go under.
// Connecting opens Microsoft's sign-in in an in-app browser (data/signIn.ts); the server keeps the
// sign-in, and this sheet sees it arrive (ledger_meta/connections) and closes the browser. Names only ever come back, never messages.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import * as fb from '../data/firebase';
import { msDisconnect, msStart } from '../data/commsMs';
import { useSignIn } from '../data/signIn';
import { Button, SheetHead } from '../ui/parts';
import { choose } from '../ui/choose';
import { useMsConn, s as cs } from '../ui/Comms';
import { C, R, S, T } from '../ui/theme';
import { SWEEP_DEFAULT_CHANNELS, lines, sweepChannels } from '../core/sweep';
import { MS_SIGN_IN, msChannelFor, msStateLine } from '../core/commsMs';

export default function CommsConnect() {
  const { presets } = useStore();
  const conn = useMsConn();
  const before = sweepChannels(presets);
  const [text, setText] = useState(() => before.join('\n'));
  const [mail, setMail] = useState(() => msChannelFor('mail', before, presets));
  const [teams, setTeams] = useState(() => msChannelFor('teams', before, presets));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const on = !!(conn && conn.connected);
  const signIn = useSignIn(on);

  async function connect() {
    setBusy(true); setMsg('');
    const res = await msStart();
    setBusy(false);
    if (res.ok && res.body.url && MS_SIGN_IN.test(res.body.url)) { if (!(await signIn(res.body.url))) setMsg('Couldn’t start the sign-in.'); }
    else setMsg(res.body.error || 'Couldn’t start the sign-in.');
  }
  async function disconnect() {
    setBusy(true); setMsg('');
    const res = await msDisconnect();
    setBusy(false);
    setMsg(res.ok ? 'Outlook & Teams disconnected' : res.body.error || 'Couldn’t disconnect.');
  }
  async function pick(kind: 'mail' | 'teams') {
    const cur = kind === 'mail' ? mail : teams;
    const i = await choose(kind === 'mail' ? 'Outlook mail goes to' : 'Teams chats go to', before, Math.max(0, before.indexOf(cur)));
    if (i < 0) return;
    (kind === 'mail' ? setMail : setTeams)(before[i]);
  }
  async function save() {
    const seen: Record<string, true> = {};
    const list = lines(text).map((x) => x.slice(0, 40)).filter((x) => { const k = x.toLowerCase(); if (seen[k]) return false; seen[k] = true; return true; }).slice(0, 20);
    if (on) {
      const prev = ((presets && presets.sweepSources) || {}) as Record<string, unknown>;
      await fb.setPresetField('sweepSources', { ...prev, mail: before.includes(mail) ? mail : null, teams: before.includes(teams) ? teams : null });
    }
    await fb.setPresetField('sweepChannels', list.length ? list : SWEEP_DEFAULT_CHANNELS.slice());
    router.back();
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="Comms sweep channels" sub="The places you check for messages, in the order you go through them." onClose={() => router.back()} />
        <Text style={cs.label}>Channels · one per line</Text>
        <TextInput
          style={s.box} value={text} onChangeText={setText} multiline maxLength={800}
          accessibilityLabel="Channels, one per line" placeholderTextColor={C.text3}
        />

        <Text style={[cs.label, { marginTop: S[6] }]}>Outlook & Teams</Text>
        <View style={s.card}>
          <View style={s.row}>
            <Text style={[T.body, { flex: 1 }]} numberOfLines={1}>{conn === undefined ? 'Checking…' : msStateLine(conn)}</Text>
            {conn !== undefined ? (
              <Pressable onPress={on ? disconnect : connect} disabled={busy} accessibilityRole="button" hitSlop={8} style={{ opacity: busy ? 0.4 : 1 }}>
                <Text style={cs.link}>{on ? 'Disconnect' : 'Connect'}</Text>
              </Pressable>
            ) : null}
          </View>
          {on ? (
            <>
              <Pressable onPress={() => pick('mail')} accessibilityRole="button" accessibilityLabel={'Outlook mail goes to: ' + mail} style={[s.row, s.top]}>
                <Text style={[T.body, { flex: 1 }]}>Outlook mail goes to</Text>
                <Text style={T.sub} numberOfLines={1}>{mail + '  ›'}</Text>
              </Pressable>
              <Pressable onPress={() => pick('teams')} accessibilityRole="button" accessibilityLabel={'Teams chats go to: ' + teams} style={[s.row, s.top]}>
                <Text style={[T.body, { flex: 1 }]}>Teams chats go to</Text>
                <Text style={T.sub} numberOfLines={1}>{teams + '  ›'}</Text>
              </Pressable>
            </>
          ) : null}
        </View>
        {msg ? <Text style={[T.sub, { marginTop: S[2], color: C.text }]} accessibilityLiveRegion="polite">{msg}</Text> : null}
        <Text style={[T.meta, { marginTop: S[2] }]}>
          Adds who’s waiting for a reply — names only, never what they wrote. WhatsApp, Instagram and LinkedIn can’t be read by any app, so they stay yours to note.
          {!on ? ' Connect opens Microsoft’s sign-in here; it closes by itself once you’re connected.' : ''}
        </Text>

        <Button title="Save" onPress={save} style={{ marginTop: S[6] }} />
        <Button title="Back to the sweep" kind="quiet" onPress={() => router.back()} style={{ marginTop: S[3] }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  box: { minHeight: 180, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, lineHeight: 22, padding: S[4], textAlignVertical: 'top', borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  card: { backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 52, paddingHorizontal: S[4] },
  top: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
});
