// Partner Sharing, the owner's side (index.html startShareListeners, publishShare, unpublishShare):
// the memberships and projections the owner holds (queried by ownerUid, as the rules require), and
// the private record of what each projection was chosen to include (ledger_meta/sharing).
// Publishing writes only the projection a core/share.ts publication() built; nothing private is read
// by, or written for, the partner.
import { collection, deleteDoc, doc, onSnapshot, query, setDoc, where } from '@react-native-firebase/firestore';

import { db, queued } from './firebase';
import type { ShareMember, SharedSnap, SharingMeta } from '../core/share';

export interface ShareState { members: ShareMember[]; snaps: SharedSnap[]; meta: SharingMeta | null; loaded: boolean; unavailable: boolean }

export function watchSharing(uid: string, cb: (s: ShareState) => void): () => void {
  const st: ShareState = { members: [], snaps: [], meta: null, loaded: false, unavailable: false };
  const got = { members: false, snaps: false, meta: false };
  const emit = () => { st.loaded = got.members && got.snaps && got.meta; cb({ ...st }); };
  const refused = (k: keyof typeof got) => (e: Error) => {
    got[k] = true;
    if (e && (e as Error & { code?: string }).code === 'firestore/permission-denied') st.unavailable = true;
    emit();
  };
  const stops = [
    onSnapshot(query(collection(db(), 'ledger_share_members'), where('ownerUid', '==', uid)), (snap) => {
      st.members = snap.docs.map((d) => ({ ...(d.data() as Omit<ShareMember, 'id'>), id: d.id }));
      got.members = true; st.unavailable = false; emit();
    }, refused('members')),
    onSnapshot(query(collection(db(), 'ledger_shared_snapshots'), where('ownerUid', '==', uid)), (snap) => {
      st.snaps = snap.docs.map((d) => ({ ...(d.data() as Omit<SharedSnap, 'id'>), id: d.id }));
      got.snaps = true; emit();
    }, refused('snaps')),
    onSnapshot(doc(db(), 'ledger_meta', 'sharing'), (snap) => {
      st.meta = snap.exists() ? (snap.data() as SharingMeta) : null;
      got.meta = true; emit();
    }, refused('meta')),
  ];
  return () => stops.forEach((f) => f());
}

// The projection first, then the private record of the choice (the web's order). Unlike most
// saves these wait for the server, as the web's do, so "Shared with Abi" is only said once it is.
export async function publishSnap(id: string, body: Record<string, unknown>, meta: SharingMeta): Promise<void> {
  await setDoc(doc(db(), 'ledger_shared_snapshots', id), body);
  await queued(setDoc(doc(db(), 'ledger_meta', 'sharing'), meta));
}
export async function unpublishSnap(id: string, meta: SharingMeta): Promise<void> {
  await deleteDoc(doc(db(), 'ledger_shared_snapshots', id));
  await queued(setDoc(doc(db(), 'ledger_meta', 'sharing'), meta));
}
