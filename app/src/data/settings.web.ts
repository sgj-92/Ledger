// DESIGN PREVIEW ONLY: aCcountable's sync record as a sample.
import type { AccSync } from '../core/settings';

export function watchAccountable(cb: (a: AccSync | null) => void): () => void {
  const t = setTimeout(() => cb({ lastInAt: new Date(Date.now() - 42 * 60000).toISOString(), lastOutAt: new Date(Date.now() - 3 * 3600000).toISOString() }), 0);
  return () => clearTimeout(t);
}
