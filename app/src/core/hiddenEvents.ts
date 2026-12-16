// Calendar events hidden from the day (Shaun, 2026-12-16: a shared calendar with Abi, and some
// of her events aren't his day). One occurrence at a time, by the id Ledger's server gives each
// event on each day (functions/calendar.js spread), kept on that day's plan as hiddenEvents.
// The server stores no recurring-series id (Google is read with singleEvents, Outlook's
// calendarView expands them), so there is no "every time". Hidden events leave Flow's
// timeline, its free time and Plan's line for the day; they stay in the calendar itself.
// Mirrors index.html's calHiddenIds / calShownEventsFor / calHiddenEventsFor / setCalEventHidden.

interface HasHidden { hiddenEvents?: unknown }
interface HasId { id?: unknown }

export function calHiddenIds(plan: HasHidden | null | undefined): string[] {
  const list = plan && Array.isArray(plan.hiddenEvents) ? plan.hiddenEvents : [];
  return list.filter((x): x is string => typeof x === 'string' && !!x);
}
export function calEventHidden(e: HasId | null | undefined, plan: HasHidden | null | undefined): boolean {
  return !!(e && typeof e.id === 'string' && e.id) && calHiddenIds(plan).includes(e.id as string);
}
export function calShownEvents<T>(events: T[], plan: HasHidden | null | undefined): T[] {
  const h = calHiddenIds(plan);
  if (!h.length) return events;
  return events.filter((e) => { const id = (e as HasId)?.id; return !(typeof id === 'string' && h.includes(id)); });
}
export function calHiddenEvents<T>(events: T[], plan: HasHidden | null | undefined): T[] {
  const h = calHiddenIds(plan);
  return events.filter((e) => { const id = (e as HasId)?.id; return typeof id === 'string' && h.includes(id); });
}
// the day's list after hiding or showing one
export function calHiddenNext(plan: HasHidden | null | undefined, id: string, hide: boolean): string[] {
  const rest = calHiddenIds(plan).filter((x) => x !== id);
  return hide && id ? [...rest, id] : rest;
}
