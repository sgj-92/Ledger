// What Ledger Native puts on the Lock Screen (docs/NATIVE_EXPO.md §7): the day's intention as a
// widget, and the focus now as a Live Activity, pinned for as long as it's set.

/** The day's quote (core/quotes.ts), shown while the widgets wait for the app to open. */
export interface DayQuote {
  /** the day it's for (YYYY-MM-DD) */
  date: string;
  text: string;
  by: string;
}

export interface IntentionProps {
  /** The day the intention is for (YYYY-MM-DD). On a later day the widget asks for a new one. */
  date: string;
  intention: string;
  /** a week of quotes from today: the one for the day shows until there's an intention */
  quotes?: DayQuote[];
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
  /** today's intention, and a fresh day (with its quote) from each midnight of the week */
  showIntention(p: IntentionProps): void;
  /** the focus now, or null to take it off the Lock Screen */
  showFocus(p: FocusActivityProps | null): void;
}

// ---- the Home Screen widgets (docs/NATIVE_EXPO.md §7): Today, Flow and Focus ----
// Props are small and serialisable: they're stored in the App Group and read by the widget
// extension. Today and Flow share one shape (the whole day); each timeline entry carries the
// same props and differs only in its date, so the layout works out "now" itself.

/** One thing on the day: an Action (a), planned training (t) or a timed calendar event (e). */
export interface WidgetRow {
  /** the Flow key: 'a:<id>', 't:<type>' or 'e:<eventId>' (a button's target) */
  k: string;
  kind: 'a' | 't' | 'e';
  title: string;
  /** 'HH:MM', or '' when untimed */
  time: string;
  /** minutes from midnight when it ends (0 when it has no length) */
  end: number;
  /** done when the props were written; a tick in the widget flips it (toggled) */
  done: boolean;
  /** a key task */
  star: boolean;
  /** where tapping it opens Ledger Native */
  url: string;
}

export interface DayWidgetProps {
  /** the day (YYYY-MM-DD); '' when signed out. On a later day the widgets ask to open the app. */
  date: string;
  /** "Wed 17 Dec" */
  label: string;
  /** Actions, training and timed events in Flow order */
  rows: WidgetRow[];
  /** Morning Prime while it isn't done ("Morning Prime · 2 of 6"), else '' */
  prime: string;
  /** keys ticked or unticked in the widget since the app last wrote it */
  toggled: string[];
  /** a week of quotes from the day: on a later day, that day's quote shows until the app opens */
  quotes?: DayQuote[];
}
export const EMPTY_DAY: DayWidgetProps = { date: '', label: '', rows: [], prime: '', toggled: [] };

export interface FocusWidgetProps {
  /** false when signed out */
  on: boolean;
  /** the focus now, or '' for none */
  title: string;
  /** when it was set (ms) */
  since: number;
  /** when its timer ends (ms), or 0 for no timer */
  endsAt: number;
}
export const EMPTY_FOCUS: FocusWidgetProps = { on: false, title: '', since: 0, endsAt: 0 };

export interface WidgetEntry<P> { date: Date; props: P }

export interface HomeWidgets {
  /** the day for Today and Flow, on each of these dates */
  showDay(p: DayWidgetProps, dates: Date[]): void;
  /** the focus, on each of these dates */
  showFocus(p: FocusWidgetProps, dates: Date[]): void;
  /** Today's and Flow's timelines as they stand, ticks in the widget included */
  readDay(): Promise<WidgetEntry<DayWidgetProps>[][]>;
  /** a circle tapped on a widget while the app runs; returns the unsubscribe */
  onPress(cb: () => void): () => void;
}
