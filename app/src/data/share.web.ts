// DESIGN PREVIEW ONLY. Metro uses this file instead of share.ts when the app is bundled for the
// web: the same exports, kept in memory, with Abi as the partner. ?noshare gives no partner;
// ?sharefail makes publishing fail.
import type { ShareMember, SharedSnap, SharingMeta } from '../core/share';
import type { ShareState } from './share';

export type { ShareState };
const q = typeof window !== 'undefined' ? window.location.search : '';
let members: ShareMember[] = /noshare/.test(q) ? [] : [{
  id: 'preview-owner_preview-abi', ownerUid: 'preview-owner', partnerUid: 'preview-abi', displayName: 'Abi', ownerName: 'Shaun', active: true,
}];
let snaps: SharedSnap[] = [];
let meta: SharingMeta | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function watchSharing(uid: string, cb: (s: ShareState) => void): () => void {
  const f = () => cb({ members: members.filter((m) => m.ownerUid === uid), snaps: snaps.filter((s) => s.ownerUid === uid), meta, loaded: true, unavailable: false });
  subs.add(f); setTimeout(f, 0);
  return () => { subs.delete(f); };
}
export async function publishSnap(id: string, body: Record<string, unknown>, m: SharingMeta): Promise<void> {
  await new Promise((r) => setTimeout(r, 300));
  if (/sharefail/.test(q)) throw new Error('unavailable');
  snaps = snaps.filter((s) => s.id !== id).concat([{ ...(body as Omit<SharedSnap, 'id'>), id }]);
  meta = m; emit();
}
export async function unpublishSnap(id: string, m: SharingMeta): Promise<void> {
  snaps = snaps.filter((s) => s.id !== id);
  meta = m; emit();
}
