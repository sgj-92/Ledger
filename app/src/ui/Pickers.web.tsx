// DESIGN PREVIEW ONLY: the browser's own inputs stand in for iOS's pickers.
import React from 'react';
import { C, R } from './theme';

const style = { background: C.surface2, color: C.text, border: '1px solid ' + C.line2, borderRadius: R.sm, padding: '8px 10px', fontSize: 15, colorScheme: 'dark' } as const;

export function DayPicker({ value, onChange, label }: { value: string; onChange: (d: string) => void; label: string }) {
  return <input aria-label={label} type="date" value={value} style={style} onChange={(e) => e.target.value && onChange(e.target.value)} />;
}
export function TimePicker({ value, onChange, label }: { value: string; onChange: (t: string) => void; label: string }) {
  return <input aria-label={label} type="time" value={value} style={style} onChange={(e) => e.target.value && onChange(e.target.value)} />;
}
