// What the server says is connected for the calendars (ledger_meta/calendars), for a summary line.
import { useEffect, useState } from 'react';

import { watchCalendars } from '../data/calendars';
import { CalMeta } from '../core/calendars';

export function useCalMeta(): CalMeta | null {
  const [m, setM] = useState<CalMeta | null>(null);
  useEffect(() => watchCalendars(setM), []);
  return m;
}
