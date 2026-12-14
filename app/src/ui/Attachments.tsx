// An Action's photos and PDFs (index.html photoSection and fileSection): a grid of photos with
// Add photo (camera or library), each opened full screen with Delete; and the PDFs, each
// opened in iOS's own viewer, with Add a PDF. Saved the way Ledger saves them (core/media.ts),
// so the web and the native app show the same ones.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path, Polyline } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as fb from '../data/firebase';
import { pickPhotos, PhotoSource } from '../data/photos';
import { pickPdf, showPdf } from '../data/pdf';
import { choose } from './choose';
import { C, R, S, T } from './theme';
import {
  ACTION_PHOTO_STEPS, ActionFile, ActionPhoto, FILE_MAX, fileSizeLabel, filesOf, jpegDataUrl, PHOTO_MAX, photosOf, splitParts,
} from '../core/media';

const sayErr = (title: string, e: unknown) => Alert.alert(title, e instanceof Error && e.message ? e.message : undefined);

// camera or library, from iOS's action sheet; null when neither
export async function askPhotoSource(title: string): Promise<PhotoSource | null> {
  const i = await choose(title, ['Take photo', 'Choose from library']);
  return i === 0 ? 'camera' : i === 1 ? 'library' : null;
}

export function ActionPhotos({ uid, actionId }: { uid: string; actionId: string }) {
  const [list, setList] = useState<ActionPhoto[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<ActionPhoto | null>(null);
  useEffect(() => fb.watchActionMedia(actionId, 'photos', (l) => setList(photosOf(l)), () => setList([])), [actionId]);
  const photos = list || [];

  async function add() {
    const src = await askPhotoSource('Add photo');
    if (!src) return;
    setAdding(true);
    try {
      const got = await pickPhotos(src, PHOTO_MAX - photos.length, ACTION_PHOTO_STEPS);
      for (const data of got) await fb.addActionPhoto(uid, actionId, data);
    } catch (e) { sayErr('That photo couldn’t be added', e); }
    finally { setAdding(false); }
  }

  return (
    <View style={{ marginTop: S[6] }}>
      <Text style={s.label}>Photos</Text>
      <View style={s.grid}>
        {photos.map((p, i) => (
          <Pressable key={p.id} onPress={() => setOpen(p)} accessibilityRole="imagebutton" accessibilityLabel={'Photo ' + (i + 1) + ' of ' + photos.length}
            style={({ pressed }) => [s.thumb, pressed && { opacity: 0.8 }]}>
            <Image source={{ uri: jpegDataUrl(p.data) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          </Pressable>
        ))}
        {adding ? <View style={[s.thumb, s.add]}><ActivityIndicator color={C.gold} /></View> : null}
        {!adding && photos.length < PHOTO_MAX ? (
          <Pressable onPress={add} accessibilityRole="button" accessibilityLabel="Add photo" style={({ pressed }) => [s.thumb, s.add, pressed && { opacity: 0.7 }]}>
            <CameraIcon />
            <Text style={s.addText}>Add photo</Text>
          </Pressable>
        ) : null}
      </View>
      <PhotoViewer
        uri={open ? jpegDataUrl(open.data) : null} onClose={() => setOpen(null)}
        onDelete={open ? () => { const id = open.id; setOpen(null); fb.deleteActionPhoto(actionId, id); } : undefined}
      />
    </View>
  );
}

// one photo, the whole screen; Delete asks first
export function PhotoViewer({ uri, onClose, onDelete, deleteLabel = 'Delete photo' }: { uri: string | null; onClose: () => void; onDelete?: () => void; deleteLabel?: string }) {
  const inset = useSafeAreaInsets();
  const del = () => Alert.alert('Delete this photo?', 'It goes from Ledger too.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onDelete },
  ]);
  return (
    <Modal visible={!!uri} animationType="fade" onRequestClose={onClose} presentationStyle="fullScreen" statusBarTranslucent>
      <View style={[s.viewer, { paddingTop: inset.top, paddingBottom: Math.max(inset.bottom, S[4]) }]}>
        <View style={s.viewerTop}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={s.close}>
            <Text style={{ color: C.text, fontSize: 20, lineHeight: 22 }}>✕</Text>
          </Pressable>
        </View>
        {uri ? <Image source={{ uri }} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel="Photo" /> : null}
        {onDelete ? (
          <Pressable onPress={del} accessibilityRole="button" style={({ pressed }) => [s.del, pressed && { opacity: 0.7 }]}>
            <Text style={{ color: C.danger, fontSize: 16, fontWeight: '600' }}>{deleteLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </Modal>
  );
}

export function ActionFiles({ uid, actionId }: { uid: string; actionId: string }) {
  const [list, setList] = useState<ActionFile[] | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  useEffect(() => fb.watchActionMedia(actionId, 'files', (l) => setList(filesOf(l)), () => setList([])), [actionId]);
  const files = list || [];

  async function add() {
    try {
      const f = await pickPdf();
      if (!f) return;
      setAdding(f.name);
      await fb.addActionFile(uid, actionId, { name: f.name, size: f.size, parts: splitParts(f.data) });
    } catch (e) { sayErr('That PDF couldn’t be added', e); }
    finally { setAdding(null); }
  }
  async function view(f: ActionFile) {
    setOpening(f.id);
    try { await showPdf(f.id, f.name || 'Document.pdf', await fb.actionFileData(actionId, f.id, f.parts)); }
    catch (e) { sayErr('This PDF couldn’t be opened', e); }
    finally { setOpening(null); }
  }
  async function more(f: ActionFile) {
    const i = await choose(f.name || 'Document.pdf', ['Open', 'Delete PDF']);
    if (i === 0) view(f);
    if (i === 1) {
      Alert.alert('Delete this PDF?', 'It goes from Ledger too.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => fb.deleteActionFile(actionId, f.id, f.parts) },
      ]);
    }
  }

  return (
    <View style={{ marginTop: S[6] }}>
      <Text style={s.label}>Files</Text>
      {files.length || adding ? (
        <View style={s.group}>
          {files.map((f, i) => (
            <Pressable
              key={f.id} onPress={() => view(f)} onLongPress={() => more(f)} accessibilityRole="button"
              accessibilityLabel={(f.name || 'Document.pdf') + ', PDF, ' + fileSizeLabel(f.size)} accessibilityHint="Opens it. Touch and hold for Delete."
              style={({ pressed }) => [s.fileRow, (i < files.length - 1 || adding) && s.rowLine, pressed && { backgroundColor: C.surface3 }]}
            >
              <FileIcon />
              <View style={{ flex: 1 }}>
                <Text style={T.body} numberOfLines={1}>{f.name || 'Document.pdf'}</Text>
                <Text style={T.meta}>PDF · {fileSizeLabel(f.size)}</Text>
              </View>
              {opening === f.id ? <ActivityIndicator color={C.text2} /> : (
                <Pressable onPress={() => more(f)} hitSlop={10} accessibilityRole="button" accessibilityLabel={'More for ' + (f.name || 'Document.pdf')} style={s.moreBtn}>
                  <Text style={{ color: C.text2, fontSize: 18, letterSpacing: 1 }}>···</Text>
                </Pressable>
              )}
            </Pressable>
          ))}
          {adding ? (
            <View style={s.fileRow}>
              <FileIcon />
              <View style={{ flex: 1 }}>
                <Text style={T.body} numberOfLines={1}>{adding}</Text>
                <Text style={T.meta}>Adding…</Text>
              </View>
              <ActivityIndicator color={C.text2} />
            </View>
          ) : null}
        </View>
      ) : null}
      {!adding && files.length < FILE_MAX ? (
        <Pressable onPress={add} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [s.addLink, pressed && { opacity: 0.6 }]}>
          <Text style={{ color: C.gold, fontSize: 15, fontWeight: '600' }}>+ Add a PDF</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function CameraIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={C.text2} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
      <Path d="M12 16a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z" />
    </Svg>
  );
}
function FileIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={C.gold2} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z" />
      <Polyline points="14 3.5 14 8 18.5 8" />
      <Line x1="9" y1="13" x2="15" y2="13" />
      <Line x1="9" y1="16.5" x2="13" y2="16.5" />
    </Svg>
  );
}

const s = StyleSheet.create({
  label: { ...T.label, marginBottom: S[2] } as object,
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2] },
  thumb: { width: 76, height: 76, borderRadius: R.sm, overflow: 'hidden', backgroundColor: C.surface2 },
  add: { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: C.line2, borderStyle: 'dashed' },
  addText: { color: C.text2, fontSize: 11, fontWeight: '500' },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerTop: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: S[4], paddingVertical: S[2] },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  del: { alignSelf: 'center', paddingHorizontal: S[6], minHeight: 48, justifyContent: 'center' },
  group: { backgroundColor: C.surface2, borderRadius: R.md, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2, overflow: 'hidden' },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: S[3], minHeight: 58, paddingHorizontal: S[4], paddingVertical: S[2] },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line2 },
  moreBtn: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  addLink: { marginTop: S[3], minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' },
});
