// Settings: which version is running, a way to get the latest now (as aCcountable has it),
// Ledger itself, and signing out. Updates arrive on their own at launch (docs/NATIVE_EXPO.md
// §6); this is for not waiting.
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

import { useStore } from '../data/store';
import { openInLedger } from '../data/links';
import { Button, SectionHead, SheetHead } from '../ui/parts';
import { C, S, T } from '../ui/theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => (n < 10 ? '0' : '') + n;
const fmt = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;

export default function Settings() {
  const { user, signOut } = useStore();
  const { isUpdatePending } = Updates.useUpdates();
  const [busy, setBusy] = useState(false);
  const version = Constants.expoConfig?.version ?? '';
  const fromUpdate = Updates.isEnabled && !Updates.isEmbeddedLaunch && !!Updates.createdAt;
  const running = !Updates.isEnabled ? 'Development build'
    : fromUpdate ? 'Update from ' + fmt(Updates.createdAt as Date) : 'The version installed from TestFlight';

  async function check() {
    setBusy(true);
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) { Alert.alert('Up to date', 'You have the latest version.'); return; }
      await Updates.fetchUpdateAsync();
      Alert.alert('Update ready', 'Ledger Native restarts to use it.', [{ text: 'Restart', onPress: () => { Updates.reloadAsync().catch(() => {}); } }]);
    } catch {
      Alert.alert('Couldn’t check for updates', 'Check your connection and try again.');
    } finally { setBusy(false); }
  }

  function confirmSignOut() {
    Alert.alert('Sign out of Ledger Native?', 'Ledger itself stays signed in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => { router.back(); signOut(); } },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Settings" onClose={() => router.back()} />

      <SectionHead label="Version" />
      <Text style={T.body}>{'Ledger Native ' + version}</Text>
      <Text style={[T.sub, { marginTop: 2 }]}>{running}</Text>
      {Updates.isEnabled && Updates.updateId ? <Text style={[T.meta, { marginTop: 2 }]}>{'Update ' + Updates.updateId.slice(0, 8)}</Text> : null}
      {Updates.isEnabled ? (
        isUpdatePending ? (
          <>
            <Text style={[T.sub, { marginTop: S[4], color: C.gold }]}>A new version is downloaded and ready.</Text>
            <Button title="Restart to update" onPress={() => { Updates.reloadAsync().catch(() => {}); }} style={{ marginTop: S[3] }} />
          </>
        ) : (
          <Button title={busy ? 'Checking…' : 'Check for updates'} kind="quiet" onPress={check} disabled={busy} style={{ marginTop: S[4] }} />
        )
      ) : null}

      <SectionHead label="Ledger" />
      <Button title="Open Ledger" kind="quiet" onPress={() => openInLedger()} />

      <SectionHead label="Account" />
      {user && user.email ? <Text style={[T.sub, { marginBottom: S[3] }]}>{'Signed in as ' + user.email}</Text> : null}
      <View>
        <Button title="Sign out" kind="danger" onPress={confirmSignOut} />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
});
