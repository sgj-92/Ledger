// A PDF from Files, read whole, and a PDF shown in iOS's own viewer (Quick Look), from a copy
// in the app's cache. The web build has its own (pdf.web.ts).
import { Directory, File, Paths } from 'expo-file-system';

import { checkPdf, cleanFileName } from '../core/media';

export interface PickedPdf { name: string; size: number; data: string }

// null when nothing was chosen; throws the sentence to show when the file can't be added
export async function pickPdf(): Promise<PickedPdf | null> {
  const r = await File.pickFileAsync({ mimeTypes: 'application/pdf' });
  if (r.canceled || !r.result) return null;
  const f = r.result;
  const size = Number(f.size) || 0;
  const data = await f.base64();
  const why = checkPdf(size || Math.floor(data.length * 0.75), data);
  if (why) throw new Error(why);
  return { name: cleanFileName(f.name), size: size || Math.floor(data.length * 0.75), data };
}

export async function showPdf(id: string, name: string, data: string): Promise<void> {
  const dir = new Directory(Paths.cache, 'pdf-' + id.replace(/[^A-Za-z0-9]/g, ''));
  dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, cleanFileName(name).replace(/[/\\:]/g, '-'));
  if (file.exists) file.delete();
  file.create();
  await file.write(data, { encoding: 'base64' });
  await file.preview();
}
