import {
  checkPdf, cleanFileName, fileSizeLabel, filesOf, fitsInDoc, fitWithin, FILE_PART, isPdfBase64, photosOf, splitParts,
} from '../media';

test('fitWithin: the long side to maxDim, or nothing when it fits', () => {
  expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600 });
  expect(fitWithin(3000, 4000, 1600)).toEqual({ height: 1600 });
  expect(fitWithin(2000, 2000, 900)).toEqual({ height: 900 });
  expect(fitWithin(800, 600, 900)).toBeNull();
});

test('sizes, names and PDFs as the web labels and checks them', () => {
  expect(fileSizeLabel(500)).toBe('1 KB');
  expect(fileSizeLabel(250 * 1024)).toBe('250 KB');
  expect(fileSizeLabel(2.5 * 1048576)).toBe('2.5 MB');
  expect(cleanFileName('  Board\u0007 pack.pdf ')).toBe('Board pack.pdf');
  expect(cleanFileName('')).toBe('Document.pdf');
  expect(isPdfBase64('JVBERi0xLjQK')).toBe(true);
  expect(checkPdf(100, 'iVBORw0KGgo')).toBe('Only PDFs can be added.');
  expect(checkPdf(6 * 1048576, 'JVBERi0')).toBe('That file is 6 MB. PDFs up to 5 MB fit.');
  expect(checkPdf(100, 'JVBERi0xLjQK')).toBeNull();
});

test('splitParts: Firestore-sized pieces that join back', () => {
  const b64 = 'A'.repeat(FILE_PART * 2 + 5);
  const parts = splitParts(b64);
  expect(parts.map((p) => p.length)).toEqual([FILE_PART, FILE_PART, 5]);
  expect(parts.join('')).toBe(b64);
});

test('fitsInDoc: under the one-document limit', () => {
  expect(fitsInDoc('A'.repeat(1000))).toBe(true);
  expect(fitsInDoc('A'.repeat(900000))).toBe(false);
});

test('listings: whole records only, oldest first', () => {
  expect(photosOf([
    { id: 'b', data: 'x', createdAt: '2026-12-02' }, { id: 'a', data: 'y', createdAt: '2026-12-01' }, { id: 'c', createdAt: '2026-11-01' },
  ]).map((p) => p.id)).toEqual(['a', 'b']);
  expect(filesOf([{ id: 'f', parts: 2, name: 'x.pdf' }, { id: 'g', parts: 0 }]).map((f) => [f.id, f.parts])).toEqual([['f', 2]]);
});
