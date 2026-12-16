// Day notes (index.html getDayNotes, dayNotesLines, renderDayNotes): free text on the day's
// plan record, `dayNotes`. Context, never parsed into work, and never shared with a partner.
import type { Plan } from './types';

export const DAY_NOTES_PLACEHOLDER = 'Call Mark after lunch if he hasn\'t replied\nKids were up early, energy lower today';

export function dayNotesOf(plan: Plan | null | undefined): string {
  const v = plan ? (plan as Record<string, unknown>).dayNotes : '';
  return typeof v === 'string' ? v : '';
}

export function dayNotesLines(text: string | null | undefined): string[] {
  return String(text || '').split('\n').map((l) => l.trim()).filter((l) => !!l);
}

// the compact row: the first line (or the prompt), and a count once there is more than one
export function dayNotesRow(text: string | null | undefined): { empty: boolean; preview: string; count: string } {
  const lines = dayNotesLines(text);
  return { empty: !lines.length, preview: lines.length ? lines[0] : 'Add a note…', count: lines.length > 1 ? lines.length + ' lines' : '' };
}
