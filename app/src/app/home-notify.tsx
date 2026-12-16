// Notifications (index.html notificationsSheetHtml, from Home's Notifications row): what the
// server notifies him about, on ledger_notification_prefs/<uid> — the same switches Ledger has.
// Turning notifications on for a device is done on that device, in Ledger: this app doesn't
// receive Ledger's server notifications, so it shows no device line.
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hp from '../data/homePeople';
import { SheetHead } from '../ui/parts';
import { Opt } from '../ui/Home';
import { C, S, T } from '../ui/theme';
import type { NotifKey, NotifPrefs } from '../core/homePeople';
import { notifOptions, prefOn } from '../core/homePeople';

export default function HomeNotifySheet() {
  const { user, say } = useStore();
  const h = useHome();
  const uid = user ? user.uid : '';
  const [prefs, setPrefs] = useState<NotifPrefs | null>(null);
  useEffect(() => { if (uid) hp.loadNotifPrefs(uid).then(setPrefs); }, [uid]);

  function flip(k: NotifKey) {
    if (!prefs) return;
    const on = !prefOn(prefs, k);
    const before = prefs;
    setPrefs({ ...prefs, [k]: on });
    hp.saveNotifPref(uid, k, on).catch(() => { setPrefs(before); say('Couldn’t save that — check your connection.'); });
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Notifications" sub="Each device is set up on that device." onClose={() => router.back()} />
      <Text style={[T.label, { marginTop: S[2] }]}>Notify me about</Text>
      {prefs ? notifOptions(h.ctx.admin).map((o) => <Opt key={o.key} title={o.title} sub={o.sub} on={prefOn(prefs, o.key)} onPress={() => flip(o.key)} />)
        : <Text style={[T.sub, { marginTop: S[3] }]}>Loading…</Text>}
      <Text style={[T.meta, { marginTop: S[5] }]}>On a lock screen a notification shows its first line. How long it stays is up to the device.</Text>
      <Text style={[T.meta, { marginTop: S[3], color: C.text3 }]}>They come to the devices you’ve turned notifications on for in Ledger.</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({ wrap: { padding: S[5], paddingBottom: S[8] } });
