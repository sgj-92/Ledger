// Signing Morning Prime (Shaun, 2026-12-19: "a section that I have to sign that I will commit to
// my days plan/task with a hand drawn signature when finishing my morning prime"). The signature is
// kept on the day's plan as primeSignature, drawn in a 320×120 box whatever size the pad was:
//   { v: 1, w: 320, h: 120, strokes: ['x,y,x,y,…', …], signedAt: ISO, typed?: true }
// Each stroke is stored as one string of numbers: Firestore refuses nested arrays (and the
// native SDK crashed on saving them, 2026-12-21). In the app a stroke is a number[]; sigStrokesIn
// reads either form, sigForStore writes the stored one.
// Points are rounded to 1 decimal, a point closer than 1.5 to the last is dropped, and the whole
// signature is capped at 1500 points. "Sign with a tap" (for VoiceOver, which can't draw) stores
// no strokes and typed: true. Only completing a Prime that isn't complete yet needs one; one done
// before this, or already signed, isn't asked again.
// Mirrors index.html's sigAddPoint, sigHasInk, sigRecord and the SIG_ constants by name; its
// sigPathD and primeSignNeeded are sigPath and primeNeedsSignature here.

export const SIG_W = 320;
export const SIG_H = 120;
export const SIG_MIN_GAP = 1.5;
export const SIG_MAX_POINTS = 1500;

export interface PrimeSignature {
  v: 1;
  w: number;
  h: number;
  strokes: number[][];
  signedAt: string;
  typed?: boolean;
  /** what was signed for (core/wordKept.ts): Actions as 'a:<id>', training as 't:<type>' */
  commits?: SigCommit[];
}
export interface SigCommit { k: string; t: string }
export const SIG_MAX_COMMITS = 60;
export const SIG_COMMIT_TITLE = 120;

// the list signed for, as kept on the record: the whole list shown (not just the first 6), capped
export function sigCommitList(o: { actions: { id: string; title?: string }[]; training: { type: string; label: string }[] }): SigCommit[] {
  const out: SigCommit[] = [];
  o.actions.forEach((a) => { if (a && a.id) out.push({ k: 'a:' + a.id, t: String(a.title || '').trim().slice(0, SIG_COMMIT_TITLE) }); });
  o.training.forEach((x) => { if (x && x.type) out.push({ k: 't:' + x.type, t: String(x.label || x.type).slice(0, SIG_COMMIT_TITLE) }); });
  return out.slice(0, SIG_MAX_COMMITS);
}
const cleanCommits = (l: unknown): SigCommit[] => (Array.isArray(l) ? l : [])
  .filter((c): c is SigCommit => !!c && typeof c === 'object' && typeof (c as SigCommit).k === 'string' && !!(c as SigCommit).k)
  .slice(0, SIG_MAX_COMMITS)
  .map((c) => ({ k: c.k, t: String(c.t == null ? '' : c.t).slice(0, SIG_COMMIT_TITLE) }));

const r1 = (n: number) => Math.round(n * 10) / 10;

// how a pad of padW × padH maps into the box: one scale (no stretching), centred
export function sigFit(padW: number, padH: number): { s: number; ox: number; oy: number } {
  const w = padW > 0 ? padW : SIG_W, h = padH > 0 ? padH : SIG_H;
  const s = Math.min(SIG_W / w, SIG_H / h);
  return { s, ox: (SIG_W - w * s) / 2, oy: (SIG_H - h * s) / 2 };
}

export function sigPointCount(strokes: number[][]): number {
  return strokes.reduce((n, st) => n + Math.floor(st.length / 2), 0);
}

// a point from the pad (its own coordinates) added to the last stroke, or a new stroke started;
// returns the strokes unchanged when the point is too close or the cap is reached
export function sigAddPoint(strokes: number[][], padX: number, padY: number, padW: number, padH: number, start: boolean): number[][] {
  if (sigPointCount(strokes) >= SIG_MAX_POINTS) return strokes;
  const f = sigFit(padW, padH);
  const x = r1(Math.max(0, Math.min(SIG_W, padX * f.s + f.ox)));
  const y = r1(Math.max(0, Math.min(SIG_H, padY * f.s + f.oy)));
  if (start || !strokes.length) return [...strokes, [x, y]];
  const last = strokes[strokes.length - 1];
  const lx = last[last.length - 2], ly = last[last.length - 1];
  if (Math.hypot(x - lx, y - ly) < SIG_MIN_GAP) return strokes;
  return [...strokes.slice(0, -1), [...last, x, y]];
}

// enough to count as signing: a stroke of at least three points
export function sigHasInk(strokes: number[][] | null | undefined): boolean {
  return !!strokes && strokes.some((st) => Array.isArray(st) && st.length >= 6);
}

// a stroke as an SVG path in the box's coordinates, smoothed through the midpoints
export function sigPath(stroke: number[]): string {
  const n = Math.floor(stroke.length / 2);
  if (!n) return '';
  const p = (i: number) => [stroke[i * 2], stroke[i * 2 + 1]];
  const [x0, y0] = p(0);
  if (n === 1) return 'M' + x0 + ' ' + y0 + ' L' + r1(x0 + 0.1) + ' ' + y0;
  if (n === 2) { const [x1, y1] = p(1); return 'M' + x0 + ' ' + y0 + ' L' + x1 + ' ' + y1; }
  let d = 'M' + x0 + ' ' + y0;
  for (let i = 1; i < n - 1; i++) {
    const [x, y] = p(i), [nx, ny] = p(i + 1);
    d += ' Q' + x + ' ' + y + ' ' + r1((x + nx) / 2) + ' ' + r1((y + ny) / 2);
  }
  const [lx, ly] = p(n - 1);
  return d + ' L' + lx + ' ' + ly;
}

// the record to save
export function sigRecord(strokes: number[][], nowIso: string, typed = false, commits?: SigCommit[]): PrimeSignature {
  const list = commits ? { commits: cleanCommits(commits) } : {};
  if (typed) return { v: 1, w: SIG_W, h: SIG_H, strokes: [], signedAt: nowIso, typed: true, ...list };
  let left = SIG_MAX_POINTS;
  const keep: number[][] = [];
  for (const st of strokes) {
    if (left <= 0) break;
    const pts = st.slice(0, Math.min(st.length - (st.length % 2), left * 2)).map(r1);
    if (pts.length) { keep.push(pts); left -= pts.length / 2; }
  }
  return { v: 1, w: SIG_W, h: SIG_H, strokes: keep, signedAt: nowIso, ...list };
}

// strokes as stored (strings) or drawn (number arrays) → number arrays, keeping only finite numbers
export function sigStrokesIn(raw: unknown): number[][] {
  if (!Array.isArray(raw)) return [];
  return raw.map((st) => {
    const list: unknown[] = typeof st === 'string' ? st.split(',') : Array.isArray(st) ? st : [];
    return list.map((n) => (typeof n === 'number' ? n : parseFloat(String(n))));
  }).filter((st) => st.length > 0 && st.every((n) => isFinite(n)));
}
// the record as it's written to the day's plan: each stroke as one string
export function sigForStore(sig: PrimeSignature): Omit<PrimeSignature, 'strokes'> & { strokes: string[] } {
  return { ...sig, strokes: sig.strokes.map((st) => st.join(',')) };
}

// the day's signature, if it's a real one
export function primeSignatureOf(plan: { primeSignature?: unknown } | null | undefined): PrimeSignature | null {
  const g = plan && plan.primeSignature as Partial<PrimeSignature> | null | undefined;
  if (!g || typeof g !== 'object' || typeof g.signedAt !== 'string' || !g.signedAt) return null;
  const strokes = sigStrokesIn(g.strokes);
  if (!strokes.length && !g.typed) return null;
  return { v: 1, w: SIG_W, h: SIG_H, strokes, signedAt: g.signedAt, ...(g.typed ? { typed: true } : {}), ...(Array.isArray(g.commits) ? { commits: cleanCommits(g.commits) } : {}) };
}

// does this save need a signature first? Only one that completes a Prime not yet complete, with
// none stored and none drawn (or tapped) now
export function primeNeedsSignature(o: { storedCompletedAt: string | null | undefined; completes: boolean; stored: PrimeSignature | null; pending: boolean }): boolean {
  return !o.storedCompletedAt && o.completes && !o.stored && !o.pending;
}

// "Signed 07:42" (local time); on another day, the time alone still reads right beside the day
export function sigSignedLabel(sig: PrimeSignature): string {
  const d = new Date(sig.signedAt);
  if (isNaN(d.getTime())) return 'Signed';
  const pad = (n: number) => (n < 10 ? '0' : '') + n;
  return 'Signed ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

// what's being signed for: the intention, what's still to do (6, then "+N more") and the training
export function commitLines(o: { intention: string; open: string[]; training: string[] }): { intention: string; items: string[]; more: number; training: string } {
  const open = o.open.map((t) => String(t || '').trim()).filter(Boolean);
  return {
    intention: String(o.intention || '').trim(),
    items: open.slice(0, 6),
    more: Math.max(0, open.length - 6),
    training: o.training.join(' · '),
  };
}
