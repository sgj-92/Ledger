// Today's body photo (Ledger's photo session; Morning Prime's Body photo step): take one or
// choose one, and log it. The photo is kept the way the web keeps it (core/media.ts): a JPEG
// data URL on the day's ledger_sessions record, so it shows in Ledger as well. ?date= opens
// another day's (the Calendar, a recorded photo's row); without it, today's.
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useDaySessions } from '../data/day';
import * as fb from '../data/firebase';
import { pickPhotos, PhotoSource } from '../data/photos';
import { Button, SheetHead } from '../ui/parts';
import { PhotoViewer } from '../ui/Attachments';
import { TimePicker } from '../ui/Pickers';
import { C, R, S, T } from '../ui/theme';
import { BODY_PHOTO_STEPS, jpegDataUrl } from '../core/media';
import { niceDate } from '../core/me';

const nowHm = () => { const d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };

export default function BodyPhoto() {
  const p = useLocalSearchParams<{ date?: string }>();
  const { today, saveSession, say } = useStore();
  const date = String(p.date || today);
  const isToday = date === today;
  const sessions = useDaySessions(date);
  const rec = sessions.find((x) => x.type === 'photo') || null;
  const saved = rec && typeof rec.photoDataUrl === 'string' ? rec.photoDataUrl : null;
  const [pending, setPending] = useState<string | null>(null);
  // another day's record arrives after the sheet opens, so the time follows it until changed
  const [timeIn, setTime] = useState<string | null>(null);
  const time = timeIn != null ? timeIn : String((rec && rec.activityTime) || nowHm());
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  const shown = pending || saved;

  async function pick(src: PhotoSource) {
    setBusy(true);
    try {
      const [b64] = await pickPhotos(src, 1, BODY_PHOTO_STEPS);
      if (b64) { setPending(jpegDataUrl(b64)); if (!rec) setTime(nowHm()); }
    } catch (e) {
      Alert.alert('That photo couldn’t be used', e instanceof Error ? e.message : undefined);
    } finally { setBusy(false); }
  }

  async function save() {
    if (!shown) return;
    const out = {
      ...(rec || {}), type: 'photo', date, photoDataUrl: shown, activityTime: time, notes: String((rec && rec.notes) || ''),
      createdAt: (rec && rec.createdAt) || new Date().toISOString(),
    };
    router.back();
    await saveSession(rec ? rec.id : null, out);
    say(rec ? 'Body photo saved' : 'Body photo logged');
  }

  function remove() {
    if (!rec) return;
    Alert.alert(isToday ? 'Delete today’s body photo?' : 'Delete this body photo?', 'It goes from Ledger too.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { router.back(); fb.deleteSession(rec.id); say('Body photo deleted'); } },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Body photo" sub={isToday ? (rec ? 'Logged today' : undefined) : (rec ? 'Logged · ' : 'For ') + niceDate(date)} onClose={() => router.back()} />
      {shown ? (
        <Pressable onPress={() => setFull(true)} accessibilityRole="imagebutton" accessibilityLabel="Body photo, full screen" style={s.preview}>
          <Image source={{ uri: shown }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          {busy ? <View style={s.busy}><ActivityIndicator color={C.gold} /></View> : null}
        </Pressable>
      ) : (
        <View style={[s.preview, s.empty]}>
          {busy ? <ActivityIndicator color={C.gold} /> : <Text style={[T.sub, { textAlign: 'center' }]}>Same spot, same light, each morning.</Text>}
        </View>
      )}
      <Text style={s.label}>{shown ? 'Replace photo' : 'Photo'}</Text>
      <View style={s.pair}>
        <Button title="Take photo" kind={shown ? 'quiet' : 'primary'} onPress={() => pick('camera')} disabled={busy} style={{ flex: 1 }} />
        <Button title="Choose photo" kind="quiet" onPress={() => pick('library')} disabled={busy} style={{ flex: 1 }} />
      </View>
      <View style={s.timeRow}>
        <Text style={[T.body, { flex: 1 }]}>Time</Text>
        <TimePicker label="Time" value={time} onChange={setTime} />
      </View>
      <Button title={rec ? 'Save' : 'Log photo'} onPress={save} disabled={!shown || busy || (!pending && time === String(rec?.activityTime || ''))} style={{ marginTop: S[6] }} />
      {rec ? <Button title="Delete photo" kind="danger" onPress={remove} style={{ marginTop: S[3] }} /> : null}
      <PhotoViewer uri={full ? shown : null} onClose={() => setFull(false)} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  label: { ...T.label, marginTop: S[6], marginBottom: S[2] } as object,
  preview: { marginTop: S[4], alignSelf: 'center', width: '64%', aspectRatio: 3 / 4, borderRadius: R.md, overflow: 'hidden', backgroundColor: C.surface2 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: S[5], borderWidth: 1, borderColor: C.line2, borderStyle: 'dashed' },
  busy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  pair: { flexDirection: 'row', gap: S[3] },
  timeRow: { flexDirection: 'row', alignItems: 'center', marginTop: S[5], minHeight: 44 },
});
