// Photos and PDFs, as Ledger keeps them (index.html photoSection, fileSection, compressImage):
// - a photo on an Action: ledger_commitments/{id}/photos/{photo} = { data (base64 JPEG),
//   mediaType, byUid, createdAt }, up to PHOTO_MAX, made phone-quality (about 1,600px) and
//   smaller again until it fits in one Firestore document;
// - a PDF on an Action: ledger_commitments/{id}/files/{file} = { name, size, mediaType, parts,
//   byUid, createdAt }, its bytes as base64 in parts/{0..n-1} = { i, data }, up to FILE_MAX of
//   FILE_MAX_BYTES each;
// - the Morning Prime body photo: a `photo` session whose photoDataUrl is a JPEG data URL,
//   900px at 0.65.

export const PHOTO_MAX = 4;
export const FILE_MAX = 5;
export const FILE_MAX_BYTES = 5 * 1024 * 1024;
export const FILE_PART = 700000;
// a data URL longer than this won't fit in a Firestore document with room to spare
export const PHOTO_FIT = 900000;

export interface Squeeze { maxDim: number; quality: number }
// an Action photo: smaller, until it fits
export const ACTION_PHOTO_STEPS: Squeeze[] = [
  { maxDim: 1600, quality: 0.8 }, { maxDim: 1200, quality: 0.7 }, { maxDim: 900, quality: 0.6 },
];
// the body photo: one size, as the web's activity form makes it
export const BODY_PHOTO_STEPS: Squeeze[] = [{ maxDim: 900, quality: 0.65 }];

// the resize that fits a w×h image inside maxDim on its long side, or null when it already fits
export function fitWithin(w: number, h: number, maxDim: number): { width: number } | { height: number } | null {
  if (w > h && w > maxDim) return { width: maxDim };
  if (h >= w && h > maxDim) return { height: maxDim };
  return null;
}

export const jpegDataUrl = (b64: string) => 'data:image/jpeg;base64,' + b64;
export const fitsInDoc = (b64: string) => jpegDataUrl(b64).length <= PHOTO_FIT;

export function fileSizeLabel(n: unknown): string {
  const v = Number(n) || 0;
  return v >= 1048576 ? Math.round(v / 104857.6) / 10 + ' MB' : Math.max(1, Math.round(v / 1024)) + ' KB';
}

// a PDF begins "%PDF-", which is "JVBERi0" in base64
export const isPdfBase64 = (b64: string) => b64.indexOf('JVBERi0') === 0;

export function cleanFileName(name: unknown): string {
  // eslint-disable-next-line no-control-regex
  return String(name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120) || 'Document.pdf';
}

// the base64 in Firestore-sized pieces
export function splitParts(b64: string, size = FILE_PART): string[] {
  const out: string[] = [];
  for (let i = 0; i < b64.length; i += size) out.push(b64.slice(i, i + size));
  return out.length ? out : [''];
}

// a picked PDF checked as the web checks it; a string is the reason it can't be added
export function checkPdf(size: number, b64: string): string | null {
  if (size > FILE_MAX_BYTES) return 'That file is ' + fileSizeLabel(size) + '. PDFs up to 5 MB fit.';
  if (!isPdfBase64(b64)) return 'Only PDFs can be added.';
  return null;
}

export interface ActionPhoto { id: string; data: string; mediaType?: string; byUid?: string; createdAt?: string }
export interface ActionFile { id: string; name?: string; size?: number; mediaType?: string; parts: number; byUid?: string; createdAt?: string }

const byCreated = (a: { createdAt?: string }, b: { createdAt?: string }) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
// the listings as the web reads them: whole records only, oldest first
export function photosOf(docs: Array<Record<string, unknown> & { id: string }>): ActionPhoto[] {
  return docs.filter((x) => typeof x.data === 'string').map((x) => x as unknown as ActionPhoto).sort(byCreated);
}
export function filesOf(docs: Array<Record<string, unknown> & { id: string }>): ActionFile[] {
  return docs.filter((x) => Number(x.parts) > 0).map((x) => ({ ...(x as object), parts: Number(x.parts) }) as ActionFile).sort(byCreated);
}
