// Someone at Home (index.html openHomeMemberSheet): Shaun removes them, which ends their access
// at once and keeps their requests and history, or adds them back. Removing is a state, never
// a delete: the record is written whole, with memberShape's keys.
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hp from '../data/homePeople';
import { Button, SheetHead } from '../ui/parts';
import { C, S, T } from '../ui/theme';
import type { PeopleMember } from '../core/homePeople';
import { memberSub, removedMember, restoredMember } from '../core/homePeople';

export default function HomeMemberSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { say } = useStore();
  const h = useHome();
  const [people, setPeople] = useState<PeopleMember[] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => (h.homeId ? hp.watchPeople(h.homeId, setPeople) : undefined), [h.homeId]);
  const m = (people || []).find((x) => x.uid === String(id)) || null;
  const owner = !!h.homeId && h.homeId === h.me;

  if (!m || !owner || m.uid === h.me) {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="People at Home" sub={people === null ? 'Loading…' : 'This person isn’t here any more.'} onClose={() => router.back()} />
      </ScrollView>
    );
  }
  const active = m.status === 'active';
  const name = m.displayName || 'Someone';

  async function write(rec: Record<string, unknown>, done: string, fail: string) {
    setBusy(true); setErr('');
    try { await hp.setMember(m!.uid, rec); router.back(); say(done); } catch { setBusy(false); setErr('Couldn’t ' + fail + ' — check your connection.'); }
  }
  const remove = () => {
    if (!confirm) { setConfirm(true); return; }
    write(removedMember(m, h.me, new Date().toISOString()), name + ' removed', 'remove them');
  };
  const restore = () => write(restoredMember(m, h.me, new Date().toISOString()), name + ' is back', 'add them back');

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title={name} sub={memberSub(m)} onClose={() => router.back()} closeLabel="Back" />
      {active ? (
        <>
          <Text style={T.sub}>{'Removing ' + name + ' ends their access at once. Their requests and history stay.'}</Text>
          <Button title={busy ? 'Removing…' : confirm ? 'Remove ' + name + ' from Home? Tap again' : 'Remove from Home'} kind="danger" onPress={remove} disabled={busy} style={{ marginTop: S[5] }} />
        </>
      ) : (
        <Button title={busy ? 'Adding back…' : 'Add back to Home'} onPress={restore} disabled={busy} />
      )}
      {err ? <Text style={s.err} accessibilityLiveRegion="assertive">{err}</Text> : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  err: { color: C.danger, marginTop: S[3] },
});
