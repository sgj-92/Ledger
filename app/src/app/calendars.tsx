// Calendars (index.html openCalendarsSheet): the accounts, which calendars show, and Sync now.
// Connecting opens Google's or Microsoft's sign-in in an in-app browser (data/signIn.ts); the
// server keeps the sign-in and finishes on the Ledger website, so this sheet watches the account
// arrive (ledger_meta/calendars) and closes the browser itself. Names from outside Ledger are only
// ever text.
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { calendarSync, googleDisconnect, googleStart, saveCalendarPrefs, watchCalendarPrefs, watchCalendars } from '../data/calendars';
import { msStart } from '../data/commsMs';
import { useSignIn } from '../data/signIn';
import { useMsConn } from '../ui/Comms';
import { Button, SectionHead, SheetHead } from '../ui/parts';
import { C, R, S, T } from '../ui/theme';
import {
  anyConnected, CalItem, CalMeta, CalPrefs, CAL_NOTE, calColor, calendarsOf, calName, calShown, GOOGLE_SIGN_IN, prefsToggled, Provider,
  syncedLine, syncSay,
} from '../core/calendars';
import { MS_SIGN_IN } from '../core/commsMs';

export default function Calendars() {
  const { say } = useStore();
  const [meta, setMeta] = useState<CalMeta | null | undefined>(undefined);
  const [prefs, setPrefs] = useState<CalPrefs>({});
  const [busy, setBusy] = useState<'' | 'google' | 'microsoft' | 'sync'>('');
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const msConn = useMsConn();
  useEffect(() => watchCalendars(setMeta), []);
  useEffect(() => watchCalendarPrefs(setPrefs), []);

  const m = meta || null, g = (m && m.google) || {}, ms = (m && m.microsoft) || {};
  const msConnected = !!(msConn && msConn.connected);
  const signInGoogle = useSignIn(!!g.connected);
  const signInMs = useSignIn(!!ms.calendar);
  // once an account arrives, the "finish signing in" line has done its job
  useEffect(() => { setMsg((x) => (x && !x.bad ? null : x)); }, [g.connected, ms.calendar]);

  async function connectGoogle() {
    setBusy('google'); setMsg(null);
    const res = await googleStart();
    setBusy('');
    if (res.ok && res.body.url && GOOGLE_SIGN_IN.test(res.body.url)) {
      setMsg({ text: 'Finish signing in; this closes by itself once Google is connected.', bad: false });
      if (!(await signInGoogle(res.body.url))) setMsg({ text: 'Couldn’t start the sign-in.', bad: true });
    } else setMsg({ text: res.body.error || 'Couldn’t start the sign-in.', bad: true });
  }
  async function connectMs() {
    setBusy('microsoft'); setMsg(null);
    const res = await msStart();
    setBusy('');
    if (res.ok && res.body.url && MS_SIGN_IN.test(res.body.url)) {
      setMsg({ text: 'Finish signing in; this closes by itself once Outlook is connected.', bad: false });
      if (!(await signInMs(res.body.url))) setMsg({ text: 'Couldn’t start the sign-in.', bad: true });
    } else setMsg({ text: res.body.error || 'Couldn’t start the sign-in.', bad: true });
  }
  async function disconnectGoogle() {
    const res = await googleDisconnect();
    say(res.ok ? 'Google Calendar disconnected' : res.body.error || 'Couldn’t disconnect.');
  }
  async function sync() {
    setBusy('sync'); setMsg(null);
    const res = await calendarSync();
    setBusy('');
    const out = syncSay(res.ok, res.body);
    say(out.text);
    if (out.bad) setMsg(out);
  }
  const pick = (prov: Provider, c: CalItem) => {
    const next = prefsToggled(prefs, prov, c);
    setPrefs(next);
    saveCalendarPrefs(next).catch(() => say('Couldn’t save that. Try again.'));
  };

  function list(prov: Provider) {
    const cals = calendarsOf(m, prov);
    if (!cals.length) return null;
    return (
      <>
        <SectionHead label={prov === 'google' ? 'Google calendars' : 'Outlook calendars'} />
        <View style={s.card}>
          {cals.map((c, i) => {
            const on = calShown(prefs, prov, c), col = calColor(c);
            return (
              <Pressable
                key={c.id} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={calName(c)}
                onPress={() => pick(prov, c)} style={({ pressed }) => [s.row, i > 0 && s.divider, pressed && { backgroundColor: C.surface3 }]}
              >
                <View style={[s.dot, col ? { backgroundColor: col } : null]} />
                <Text style={[T.body, { flex: 1 }, !on && { color: C.text3 }]} numberOfLines={1}>{calName(c)}</Text>
                <View style={[s.sw, on && s.swOn]}><View style={[s.knob, on && s.knobOn]} /></View>
              </Pressable>
            );
          })}
        </View>
      </>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Calendars" sub="Your Google and Outlook events in Today’s Flow and in Plan, and Ledger’s timed things in your calendars." onClose={() => router.back()} />

      <SectionHead label="Accounts" />
      <View style={s.card}>
        {g.connected ? (
          <View style={s.row}>
            <Text style={T.body}>Google</Text>
            <Text style={[s.val, { flex: 1 }]} numberOfLines={1}>{String(g.account || '')}</Text>
            <Pressable accessibilityRole="button" onPress={disconnectGoogle} hitSlop={8}><Text style={s.link}>Disconnect</Text></Pressable>
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={connectGoogle} disabled={!!busy} style={({ pressed }) => [s.row, pressed && { backgroundColor: C.surface3 }]}>
            <Text style={[T.body, { flex: 1 }]}>Google Calendar</Text>
            <Text style={s.val}>{busy === 'google' ? 'Opening Google…' : 'Connect'}</Text>
            <Text style={s.chev}>›</Text>
          </Pressable>
        )}
        {ms.calendar ? (
          <View style={[s.row, s.divider]}>
            <Text style={T.body}>Outlook</Text>
            <Text style={[s.val, { flex: 1 }]} numberOfLines={1}>{String(ms.account || '')}</Text>
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={connectMs} disabled={!!busy} style={({ pressed }) => [s.row, s.divider, pressed && { backgroundColor: C.surface3 }]}>
            <Text style={[T.body, { flex: 1 }]}>Outlook calendar</Text>
            <Text style={s.val}>{busy === 'microsoft' ? 'Opening Microsoft…' : msConnected ? 'Allow calendar' : 'Connect'}</Text>
            <Text style={s.chev}>›</Text>
          </Pressable>
        )}
      </View>
      {g.expired ? <Text style={[s.note, { color: C.danger }]}>Google stopped letting Ledger in. Connect it again.</Text> : null}
      {msConnected && !ms.calendar ? <Text style={s.note}>Microsoft 365 is connected for the Comms sweep. Allow calendar signs in once more, so Ledger can also use your Outlook calendar.</Text> : null}
      {msg ? <Text style={[s.note, msg.bad && { color: C.danger }]} accessibilityLiveRegion="polite">{msg.text}</Text> : null}

      {list('google')}
      {list('microsoft')}

      {anyConnected(m) ? (
        <>
          <View style={[s.card, { marginTop: S[5] }]}>
            <View style={s.row}>
              <Text style={[T.sub, { flex: 1 }]}>{syncedLine(m, new Date())}</Text>
              <Button title={busy === 'sync' ? 'Syncing…' : 'Sync now'} kind="quiet" onPress={sync} disabled={busy === 'sync'} />
            </View>
          </View>
          {m && m.lastError ? <Text style={[s.note, { color: C.danger }]}>{'Last sync: ' + String(m.lastError).slice(0, 200)}</Text> : null}
        </>
      ) : null}

      <Text style={[s.note, { marginTop: S[5] }]}>{CAL_NOTE}</Text>
      {meta === undefined ? <Text style={[T.meta, { marginTop: S[3] }]}>Loading…</Text> : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  card: { backgroundColor: C.surface2, borderRadius: R.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 52, paddingHorizontal: S[4] },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  val: { color: C.text2, fontSize: 14 },
  link: { color: C.gold, fontSize: 15, fontWeight: '600' },
  chev: { color: C.text3, fontSize: 18, width: 14, textAlign: 'center' },
  note: { ...T.meta, marginTop: S[2], lineHeight: 18 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.text3 },
  sw: { width: 44, height: 26, borderRadius: 13, backgroundColor: C.surface3, padding: 2, justifyContent: 'center' },
  swOn: { backgroundColor: C.gold },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.text },
  knobOn: { alignSelf: 'flex-end' },
});
