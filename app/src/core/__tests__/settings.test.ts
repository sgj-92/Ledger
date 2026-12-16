import { accSyncText, modalityTargetSummary, routineSummary, steppedTarget, toggledTypes, trainingFrequencySummary, trainingTypesSummary, withModalityTarget } from '../settings';
import { trainingTarget } from '../me';

describe('Settings', () => {
  it('says how aCcountable is talking', () => {
    const now = new Date(2026, 11, 16, 15, 0);
    expect(accSyncText(null, now)).toBe('Not connected yet');
    expect(accSyncText({ lastInAt: new Date(2026, 11, 16, 9, 5).toISOString() }, now)).toBe('Synced 09:05');
    expect(accSyncText({ lastOutAt: new Date(2026, 11, 14, 18, 30).toISOString() }, now)).toBe('Synced 14 Dec 18:30');
    const t = new Date(2026, 11, 16, 9, 5).toISOString();
    expect(accSyncText({ lastInAt: t, lastError: 'HTTP 500', lastErrorAt: new Date(2026, 11, 16, 10).toISOString() }, now)).toBe('Couldn’t send · HTTP 500');
  });
  it('summarises routines and training as the web does', () => {
    expect(routineSummary([{ enabled: true }, { enabled: false }, {}])).toBe('2 of 3 on');
    const t = trainingTarget({ trainingTarget: { daysPerWeek: 4, types: ['padel', 'resistance'] } });
    expect(trainingFrequencySummary(t)).toBe('4 days per week');
    expect(trainingTypesSummary(t)).toBe('Padel, Strength');
    expect(trainingTypesSummary(trainingTarget(null))).toBe('All training');
    expect(trainingFrequencySummary(trainingTarget(null))).toBe('Not set');
  });
  it('keeps at least one activity counting, in Ledger’s order', () => {
    expect(toggledTypes(['padel'], 'padel')).toBeNull();
    expect(toggledTypes(['yoga', 'padel'], 'cardio')).toEqual(['padel', 'cardio', 'yoga']);
    expect(toggledTypes(['padel', 'cardio'], 'padel')).toEqual(['cardio']);
  });
  it('steps a per-activity target through none, and keeps the rest of the record', () => {
    expect(steppedTarget(null, 1, 'weeklyTarget')).toBe(1);
    expect(steppedTarget(null, -1, 'weeklyTarget')).toBeNull();
    expect(steppedTarget(1, -1, 'weeklyTarget')).toBeNull();
    expect(steppedTarget(14, 1, 'weeklyTarget')).toBe(14);
    expect(modalityTargetSummary({ weeklyTarget: 2, monthlyTarget: 8 })).toBe('2 a week · 8 a month');
    expect(modalityTargetSummary({ weeklyTarget: null, monthlyTarget: null })).toBe('No targets');
    const next = withModalityTarget({ daysPerWeek: 4, modalities: { padel: { weeklyTarget: 2, monthlyTarget: 8 } } }, 'padel', 'weeklyTarget', 3);
    expect(next).toEqual({ daysPerWeek: 4, modalities: { padel: { weeklyTarget: 3, monthlyTarget: 8 } } });
  });
});
