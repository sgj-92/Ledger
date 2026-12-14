// Photos from the phone (camera or library), made the size Ledger keeps them
// (core/media.ts). Resolves the JPEGs' base64, or [] when nothing was chosen; throws a
// sentence to show when a photo can't be used.
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { fitsInDoc, fitWithin, Squeeze } from '../core/media';

export type PhotoSource = 'camera' | 'library';

export async function pickPhotos(source: PhotoSource, max: number, steps: Squeeze[]): Promise<string[]> {
  if (max < 1) return [];
  let res: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Ledger Native can’t use the camera. Allow it in Settings › Ledger Native.');
    res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  } else {
    res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], quality: 1, allowsMultipleSelection: max > 1, selectionLimit: max, orderedSelection: true,
    });
  }
  if (res.canceled || !res.assets) return [];
  const out: string[] = [];
  for (const a of res.assets.slice(0, max)) out.push(await squeeze(a.uri, a.width, a.height, steps));
  return out;
}

// smaller, step by step, until it fits in one Firestore document
async function squeeze(uri: string, w: number, h: number, steps: Squeeze[]): Promise<string> {
  for (const st of steps) {
    const ctx = ImageManipulator.manipulate(uri);
    const fit = fitWithin(w, h, st.maxDim);
    if (fit) ctx.resize(fit);
    const img = await ctx.renderAsync();
    const saved = await img.saveAsync({ compress: st.quality, format: SaveFormat.JPEG, base64: true });
    if (saved.base64 && fitsInDoc(saved.base64)) return saved.base64;
  }
  throw new Error('That photo is too large to keep.');
}
