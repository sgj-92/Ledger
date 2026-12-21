import {
  commitLines, primeNeedsSignature, primeSignatureOf, sigAddPoint, sigFit, sigHasInk, sigPath, sigPointCount,
  sigForStore, sigRecord, sigSignedLabel, sigStrokesIn, SIG_MAX_POINTS,
} from '../signature';

describe('signature', () => {
  it('fits a pad into the 320×120 box with one scale, centred', () => {
    expect(sigFit(320, 120)).toEqual({ s: 1, ox: 0, oy: 0 });
    const f = sigFit(640, 120);   // wider: scale by width, centred vertically
    expect(f.s).toBe(0.5);
    expect(f.ox).toBe(0);
    expect(f.oy).toBe(30);
  });

  it('adds points, rounding and dropping ones too close', () => {
    let s: number[][] = [];
    s = sigAddPoint(s, 10.04, 20.06, 320, 120, true);
    expect(s).toEqual([[10, 20.1]]);
    s = sigAddPoint(s, 10.5, 20.5, 320, 120, false);   // under 1.5 away
    expect(s).toEqual([[10, 20.1]]);
    s = sigAddPoint(s, 14, 22, 320, 120, false);
    expect(s).toEqual([[10, 20.1, 14, 22]]);
    s = sigAddPoint(s, 100, 50, 320, 120, true);
    expect(s.length).toBe(2);
  });

  it('scales the pad into the box and clamps to it', () => {
    const s = sigAddPoint([], 640, 999, 640, 120, true);
    expect(s[0][0]).toBe(320);
    expect(s[0][1]).toBe(120);
  });

  it('caps the points', () => {
    let s: number[][] = [];
    for (let i = 0; i < SIG_MAX_POINTS + 50; i++) s = sigAddPoint(s, (i % 300) + (i % 2) * 2, (i * 7) % 120, 320, 120, i % 50 === 0);
    expect(sigPointCount(s)).toBeLessThanOrEqual(SIG_MAX_POINTS);
  });

  it('counts ink only for a stroke of three points', () => {
    expect(sigHasInk([])).toBe(false);
    expect(sigHasInk([[1, 1, 5, 5]])).toBe(false);
    expect(sigHasInk([[1, 1, 5, 5, 9, 9]])).toBe(true);
  });

  it('draws smoothed paths', () => {
    expect(sigPath([])).toBe('');
    expect(sigPath([1, 2, 3, 4])).toBe('M1 2 L3 4');
    expect(sigPath([0, 0, 10, 10, 20, 0])).toBe('M0 0 Q10 10 15 5 L20 0');
  });

  it('builds the record and reads it back', () => {
    const rec = sigRecord([[1, 2, 3, 4, 5, 6]], '2026-12-19T07:42:00.000Z');
    expect(rec).toEqual({ v: 1, w: 320, h: 120, strokes: [[1, 2, 3, 4, 5, 6]], signedAt: '2026-12-19T07:42:00.000Z' });
    expect(primeSignatureOf({ primeSignature: rec })).toEqual(rec);
    const typed = sigRecord([], '2026-12-19T07:42:00.000Z', true);
    expect(typed.typed).toBe(true);
    expect(primeSignatureOf({ primeSignature: typed })).toEqual(typed);
    expect(primeSignatureOf({ primeSignature: { strokes: [], signedAt: 'x' } })).toBeNull();
    expect(primeSignatureOf({ primeSignature: { strokes: [[1, 2]] } })).toBeNull();
    expect(primeSignatureOf(null)).toBeNull();
  });

  it('asks for a signature only when completing an unsigned Prime', () => {
    const sig = sigRecord([[1, 1, 5, 5, 9, 9]], 't');
    expect(primeNeedsSignature({ storedCompletedAt: null, completes: true, stored: null, pending: false })).toBe(true);
    expect(primeNeedsSignature({ storedCompletedAt: null, completes: true, stored: null, pending: true })).toBe(false);
    expect(primeNeedsSignature({ storedCompletedAt: null, completes: true, stored: sig, pending: false })).toBe(false);
    expect(primeNeedsSignature({ storedCompletedAt: 'x', completes: true, stored: null, pending: false })).toBe(false);   // done before this
    expect(primeNeedsSignature({ storedCompletedAt: null, completes: false, stored: null, pending: false })).toBe(false);
  });

  it('labels the time signed', () => {
    const d = new Date(2026, 11, 19, 7, 5);
    expect(sigSignedLabel(sigRecord([], d.toISOString(), true))).toBe('Signed 07:05');
  });

  it('lists what is committed to', () => {
    const c = commitLines({ intention: ' Calm ', open: ['a', 'b', 'c', 'd', 'e', 'f', 'g', ' '], training: ['Cardio', 'Strength'] });
    expect(c).toEqual({ intention: 'Calm', items: ['a', 'b', 'c', 'd', 'e', 'f'], more: 1, training: 'Cardio · Strength' });
  });
});

// Firestore refuses nested arrays: what's written must have none (2026-12-21 crash on save)
describe('signature storage', () => {
  it('stores each stroke as a string, with no nested arrays', () => {
    const r = sigForStore(sigRecord([[10, 20, 11.5, 22, 13, 25]], '2026-12-21T07:00:00Z'));
    expect(r.strokes).toEqual(['10,20,11.5,22,13,25']);
    const nested = (v: unknown): boolean => Array.isArray(v) ? v.some((x) => Array.isArray(x) || nested(x)) : !!v && typeof v === 'object' && Object.values(v as object).some(nested);
    expect(nested(r)).toBe(false);
  });
  it('reads strings and number arrays alike', () => {
    expect(sigStrokesIn(['1,2,3,4', [5, 6, 7, 8], 'x,1', 7])).toEqual([[1, 2, 3, 4], [5, 6, 7, 8]]);
    const s = primeSignatureOf({ primeSignature: { v: 1, signedAt: '2026-12-21T07:00:00Z', strokes: ['10,20,11,22,13,25'] } });
    expect(s && s.strokes).toEqual([[10, 20, 11, 22, 13, 25]]);
  });
});
