// DESIGN PREVIEW ONLY. Metro uses this file instead of sprint.ts when the app is bundled for the
// web: the same exports, kept in memory; a focus that moves goes through the preview's own
// writeFocus, so Today follows it.
import { writeFocus } from './firebase';
import { todayStr } from '../core/dates';
import type { KeptItem, Sprint, SprintWrite } from '../core/sprint';

const q = typeof window !== 'undefined' ? window.location.search : '';
const T0 = todayStr();
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
let sprints: Sprint[] = [];
if (/sprint/.test(q)) {
  sprints.push({
    id: 'sp1', ownerUid: 'preview-owner', date: T0, title: 'Reset sprint', state: 'active', startedAt: ago(/timeup/.test(q) ? 25 : 6), endedAt: null,
    durationMinutes: 20, timerDoneAt: null, currentItemId: 'i2', createdAt: ago(6), updatedAt: ago(6),
    items: [
      { id: 'i1', text: 'Put washing on', completed: true, completedAt: ago(4) },
      { id: 'i2', text: 'Tidy desk', completed: false, completedAt: null },
      { id: 'i3', text: 'Season chicken', completed: false, completedAt: null },
    ],
  });
}
sprints.push({
  id: 'sp0', ownerUid: 'preview-owner', date: T0, title: 'Reset sprint', state: 'finished', startedAt: ago(300), endedAt: ago(282),
  durationMinutes: 20, timerDoneAt: null, currentItemId: null, createdAt: ago(300), updatedAt: ago(282),
  items: [
    { id: 'h1', text: 'Shower', completed: true, completedAt: ago(295) },
    { id: 'h2', text: 'Eat lunch', completed: true, completedAt: ago(288) },
  ],
});
let kept: KeptItem[] = /kept/.test(q) ? [{ id: 'k1', text: 'Return the library books', keptAt: ago(1440) }] : [];
let n = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function newSprintId(): string { n += 1; return 'sp-new-' + n; }

export function watchSprints(since: string, cb: (list: Sprint[]) => void): () => void {
  const f = () => cb(sprints.filter((s) => s.date >= since).map((s) => ({ ...s })));
  subs.add(f); setTimeout(f, 0);
  return () => { subs.delete(f); };
}
export function watchKept(cb: (items: KeptItem[]) => void): () => void {
  const f = () => cb(kept.slice());
  subs.add(f); setTimeout(f, 0);
  return () => { subs.delete(f); };
}
export async function commitSprint(w: SprintWrite): Promise<void> {
  const i = sprints.findIndex((s) => s.id === w.sprint.id);
  if (i > -1) sprints[i] = w.sprint; else sprints = sprints.concat(w.sprint);
  if (w.focus) await writeFocus(w.focus);
  emit();
}
export async function saveKept(items: KeptItem[]): Promise<void> { kept = items; emit(); }
