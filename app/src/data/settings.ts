// Settings' own reads. aCcountable's sync record
// (ledger_meta/accountable, owner-only, read only while Settings is open) says when it last
// heard from it and spoke to it.
import { doc, onSnapshot } from '@react-native-firebase/firestore';

import { db } from './firebase';
import type { AccSync } from '../core/settings';

export function watchAccountable(cb: (a: AccSync | null) => void): () => void {
  return onSnapshot(doc(db(), 'ledger_meta', 'accountable'), (snap) => cb(snap.exists() ? ((snap.data() as AccSync) || {}) : null), () => cb(null));
}
