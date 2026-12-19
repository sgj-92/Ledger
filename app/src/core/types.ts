// The records Ledger Native reads and writes. These are the same Firestore documents the web
// app uses (index.html is the reference); only the fields this app touches are named here.
// Every record keeps whatever else it holds: writes are field-level updates, never rebuilds.

export type ActionStatus = 'planned' | 'completed' | 'partial' | 'disrupted' | 'not_done';
export type ExecState = 'not_started' | 'in_progress' | 'waiting' | 'blocked' | 'done' | null;

export interface Action {
  id: string;
  title: string;
  date: string;                 // YYYY-MM-DD
  originalDate?: string | null;
  status: ActionStatus | string;
  execState?: ExecState | string;
  statusContext?: string | null;
  category?: string | null;
  isKeyTask?: boolean;
  why?: string | null;
  whySuggested?: boolean;
  time?: string | null;         // HH:MM
  durationMin?: number | null;
  createdAt?: string | null;
  moveCount?: number;
  sourceType?: string | null;
  conversationId?: string | null;
  matterId?: string | null;
  primeItem?: string | null;
  primeSection?: string | null;
  [key: string]: unknown;
}

export interface FocusBlock {
  time: string;
  durationMin: number;
  actionId: string | null;
  lockedAt: string | null;
}

export interface RoutineItem {
  id: string;
  key: string | null;
  label: string;
  enabled?: boolean;
  custom?: boolean;
}

export interface MorningPrimeRecord {
  intention?: string;
  mealsAcknowledged?: boolean;
  completedAt?: string | null;
  skippedDay?: string | null;
  keysReviewedAt?: string | null;
  checks?: Record<string, Record<string, string>>;
  skipped?: Record<string, { at: string; reason: string | null }>;
  later?: Record<string, { at: string; actionId: string }>;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface Plan {
  date: string;
  hiddenEvents?: string[];          // calendar events hidden from this day (core/hiddenEvents.ts)
  doneEvents?: string[];            // calendar events ticked off in Ledger this day (core/doneEvents.ts)
  restDay?: boolean;
  trainingTypes?: string[];
  meals?: unknown[];
  actionOrder?: string[];
  planReviewedAt?: string | null;
  focusBlock?: Partial<FocusBlock> | null;
  morningPrime?: MorningPrimeRecord;
  primeSignature?: unknown;         // Morning Prime's signature (core/signature.ts)
  [key: string]: unknown;
}

export interface FocusDoc {
  ownerUid: string;
  status: 'active' | 'cleared';
  type?: 'action' | 'sprint_item' | 'training' | 'prime';
  sourceId?: string;
  childId?: string | null;
  title?: string;
  date?: string;
  setAt?: string;
  updatedAt: string;
  clearedAt?: string;
  sourceDeviceId: string;
  timerMin?: number | null;
  endsAt?: string | null;
}

export interface Presets {
  routines?: { plan?: RoutineItem[]; move?: RoutineItem[]; [k: string]: unknown };
  [key: string]: unknown;
}
