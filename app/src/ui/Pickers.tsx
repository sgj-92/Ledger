// iOS's own date and time pickers (SwiftUI, through @expo/ui): the compact button that opens
// the calendar or the time wheel. Values are Ledger's strings, YYYY-MM-DD and HH:MM.
import React from 'react';
import { DatePicker, Host } from '@expo/ui/swift-ui';
import { datePickerStyle, labelsHidden } from '@expo/ui/swift-ui/modifiers';
import { fmtDate } from '../core/dates';
import { C, SCHEME } from './theme';

const two = (n: number) => ('0' + n).slice(-2);

export function DayPicker({ value, onChange, label }: { value: string; onChange: (d: string) => void; label: string }) {
  const sel = new Date(value + 'T12:00:00');
  return (
    <Host matchContents colorScheme={SCHEME} seedColor={C.gold}>
      <DatePicker
        title={label} selection={sel} displayedComponents={['date']} modifiers={[datePickerStyle('compact'), labelsHidden()]}
        onDateChange={(d) => onChange(fmtDate(d))}
      />
    </Host>
  );
}

export function TimePicker({ value, onChange, label }: { value: string; onChange: (t: string) => void; label: string }) {
  const [h, m] = value.split(':').map(Number);
  const sel = new Date(); sel.setHours(h || 0, m || 0, 0, 0);
  return (
    <Host matchContents colorScheme={SCHEME} seedColor={C.gold}>
      <DatePicker
        title={label} selection={sel} displayedComponents={['hourAndMinute']} modifiers={[datePickerStyle('compact'), labelsHidden()]}
        onDateChange={(d) => onChange(two(d.getHours()) + ':' + two(d.getMinutes()))}
      />
    </Host>
  );
}
