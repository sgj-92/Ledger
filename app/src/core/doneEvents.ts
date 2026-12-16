// Calendar events ticked off in Flow (Shaun, 2026-12-16: "so I know they're done. This doesn't
// have to be reflected in Google calendar"). Ledger only: one occurrence at a time, by the id
// Ledger's server gives each event on each day (the ids hiddenEvents uses), kept on that day's
// plan as doneEvents. Nothing is written to ledger_calendar_days or sent to a calendar; the
// server's plan triggers (onPlanForCalendar, onPlanForAccountable) don't read the field.
// A ticked event still takes its time (free time is unchanged) and doesn't count towards
// "N of M done"; with Hide done and past on it goes to the fold, as an ended one does.
// Mirrors index.html's calDoneIds / calEventDone / setCalEventDone.

interface HasDone { doneEvents?: unknown }
interface HasId { id?: unknown }

export function calDoneIds(plan: HasDone | null | undefined): string[] {
  const list = plan && Array.isArray(plan.doneEvents) ? plan.doneEvents : [];
  return list.filter((x): x is string => typeof x === 'string' && !!x);
}
export function calEventDone(e: HasId | null | undefined, plan: HasDone | null | undefined): boolean {
  return !!(e && typeof e.id === 'string' && e.id) && calDoneIds(plan).includes(e.id as string);
}
// the day's list after ticking or unticking one
export function calDoneNext(plan: HasDone | null | undefined, id: string, done: boolean): string[] {
  const rest = calDoneIds(plan).filter((x) => x !== id);
  return done && id ? [...rest, id] : rest;
}
