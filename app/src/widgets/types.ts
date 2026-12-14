// What Ledger Native puts on the Lock Screen (docs/NATIVE_EXPO.md §7): the day's intention as a
// widget, and the focus now as a Live Activity, pinned for as long as it's set.

export interface IntentionProps {
  /** The day the intention is for (YYYY-MM-DD). On a later day the widget asks for a new one. */
  date: string;
  intention: string;
}
export const EMPTY_INTENTION: IntentionProps = { date: '', intention: '' };

export interface FocusActivityProps {
  title: string;
  /** when the focus was set (ms): with no timer the Lock Screen counts up from it */
  since: number;
  /** when the timer ends (ms), or 0 for no timer */
  endsAt: number;
}

export interface LockScreen {
  /** today's intention, and a fresh day from midnight */
  showIntention(p: IntentionProps): void;
  /** the focus now, or null to take it off the Lock Screen */
  showFocus(p: FocusActivityProps | null): void;
}
