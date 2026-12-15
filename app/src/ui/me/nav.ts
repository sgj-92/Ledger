// Moving within Me from a sheet or another view: "View … in Calendar", the Last 7 days
// Training cell, a goal's "View progress". The Me tab listens; a sheet goes back first.
export type MeSub = 'calendar' | 'stats' | 'focus';
export interface MeGo { sub: MeSub; date?: string; filter?: string; detail?: string }
const subs = new Set<(g: MeGo) => void>();
let pending: MeGo | null = null;
export function meGo(g: MeGo): void {
  pending = g;
  subs.forEach((f) => f(g));
}
export function onMeGo(f: (g: MeGo) => void): () => void { subs.add(f); return () => { subs.delete(f); }; }
// what was asked for before the tab was there to hear it
export function takePending(): MeGo | null { const p = pending; pending = null; return p; }
export function clearPending(): void { pending = null; }
