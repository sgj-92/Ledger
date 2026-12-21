import {
  completedDetails, exSetFields, exSummary, fieldsOf, formOf, healthSummary, newExercises, nutritionChoice, nutritionPlanValue,
  planReadiness, plannedPatch, plannedSub, removedPatch, accOptionLabel, strengthLabel, strengthTypesOf, withStrengthType,
  DEFAULT_STRENGTH_TYPES,
} from '../training';
import type { Plan } from '../types';

const T = '2026-12-14T09:00:00.000Z';

describe('training form', () => {
  test('padel round trip keeps a match and drops empty sets', () => {
    const f = formOf('padel', { padelType: 'match', result: 'win', sets: [{ yourGames: 6, oppGames: 3 }], players: ['A', 'B'], durationMin: 90, venue: 'Hub' });
    expect(f.players).toEqual(['A', 'B', '', '']);
    f.sets!.push({ yourGames: '', oppGames: '' });
    const out = fieldsOf('padel', f);
    expect(out).toMatchObject({ padelType: 'match', result: 'win', sets: [{ yourGames: 6, oppGames: 3 }], durationMin: 90, venue: 'Hub' });
    const social = fieldsOf('padel', { ...f, padelType: 'social' });
    expect(social.result).toBeNull();
    expect(social.sets).toEqual([]);
  });
  test('resistance exercises: known names, one empty set is none, class clears them', () => {
    const f = formOf('resistance', {});
    f.exercises = [{ name: 'bench press', unit: 'kg', list: [{ reps: '10', value: '60' }, { reps: '10', value: '65' }] }, { name: 'Lunge', unit: 'kg', list: [{ reps: '', value: '' }] }];
    const out = fieldsOf('resistance', f, ['Bench press']);
    const ex = out.exercises as { name: string; sets: number | null; reps: number | null; value: number | null }[];
    expect(ex[0]).toMatchObject({ name: 'Bench press', sets: 2, reps: 10, value: 65 });
    expect(ex[1]).toMatchObject({ name: 'Lunge', sets: null });
    expect(newExercises(out, [{ name: 'Bench press', unit: 'kg' }])).toEqual([{ name: 'Lunge', unit: 'kg' }]);
    const cls = fieldsOf('resistance', { ...f, asClass: true, className: '  Body   Pump ' });
    expect(cls).toMatchObject({ className: 'Body Pump', exercises: [] });
  });
  test('Strength by its type alone: no exercises, no class, no bodyweight field', () => {
    const f = formOf('resistance', { workoutType: 'Upper body', bodyweight: 88 });
    expect(f).toMatchObject({ byType: true, asClass: false, workoutType: 'Upper body' });
    expect('bodyweight' in f).toBe(false);
    const out = fieldsOf('resistance', { ...f, exercises: [{ name: 'Row', unit: 'kg', list: [] }] });
    expect(out).toMatchObject({ workoutType: 'Upper body', className: null, exercises: [] });
    expect('bodyweight' in out).toBe(false);
    // exercises mode clears the type; a class wins over it
    expect(fieldsOf('resistance', { ...f, byType: false }).workoutType).toBeNull();
    expect(formOf('resistance', { className: 'Spin', workoutType: 'Legs' }).byType).toBe(false);
  });
  test('the type list: his own, else the defaults; adding once', () => {
    expect(strengthTypesOf(null)).toEqual(DEFAULT_STRENGTH_TYPES);
    expect(strengthTypesOf({ strengthTypes: ['Arms', ' '] })).toEqual(['Arms']);
    const l = ['Push', 'Pull'];
    expect(withStrengthType(l, ' push ')).toBe(l);
    expect(withStrengthType(l, ' Back  and biceps ')).toEqual(['Push', 'Pull', 'Back and biceps']);
  });
  test('the label: class, then type, then Strength', () => {
    expect(strengthLabel({ workoutType: 'Upper body' })).toBe('Strength · Upper body');
    expect(strengthLabel({ className: 'Pump', workoutType: 'Legs' })).toBe('Class · Pump');
    expect(strengthLabel({})).toBe('Strength');
    expect(plannedSub('resistance', { workoutType: 'Core', durationMin: 30 })).toContain('Core');
  });
  test('set summaries', () => {
    expect(exSummary({ unit: 'kg', ...exSetFields([{ reps: 12, value: 20 }, { reps: 12, value: 20 }, { reps: 12, value: 20 }]) })).toBe('3×12 · 20 kg');
    expect(exSummary({ unit: 'kg', ...exSetFields([{ reps: 12, value: 20 }, { reps: 10, value: 22.5 }]) })).toBe('12 @ 20 · 10 @ 22.5 kg');
  });
});

describe('the plan entry', () => {
  test('Strength by type goes on the plan; a stored bodyweight survives a later save', () => {
    const pl = { date: '2026-12-14', trainingTypes: ['resistance'], trainingDetails: { resistance: { bodyweight: 88 } } } as unknown as Plan;
    const out = fieldsOf('resistance', { ...formOf('resistance', {}), byType: true, workoutType: 'Push' });
    const p = plannedPatch(pl, 'resistance', out, true, T) as { trainingDetails: Record<string, Record<string, unknown>> };
    expect(p.trainingDetails.resistance).toMatchObject({ workoutType: 'Push', className: null, exercises: [], bodyweight: 88 });
  });
  const plan = { date: '2026-12-14', trainingTypes: ['padel'], trainingDetails: { padel: { activityTime: '18:00', syncSessions: [1] } } } as unknown as Plan;
  test('logging links the session and keeps the rest', () => {
    const d = completedDetails(plan, 'padel', 's1', T) as Record<string, Record<string, unknown>>;
    expect(d.padel).toMatchObject({ completed: true, completedAt: T, sessionId: 's1', inProgress: false, activityTime: '18:00', syncSessions: [1] });
  });
  test('planning writes its fields and adds the type; later keeps the log-only ones', () => {
    const p = plannedPatch(plan, 'cardio', { activityTime: '07:00', cardioType: 'Running', distance: 5, distanceUnit: 'km', durationMin: 30 }, false, T);
    expect(p.trainingTypes).toEqual(['padel', 'cardio']);
    expect(p.trainingDetails.cardio).toMatchObject({ activityTime: '07:00', cardioType: 'Running', distance: 5, durationMin: 30 });
    const l = plannedPatch(plan, 'padel', { result: 'loss', sets: [{ yourGames: 2, oppGames: 6 }] }, true, T);
    expect(l.trainingDetails.padel).toMatchObject({ inProgress: true, startedAt: T, result: 'loss', syncSessions: [1] });
    expect(removedPatch(plan, 'padel')).toEqual({ trainingTypes: [], trainingDetails: {} });
  });
  test('row line', () => {
    expect(plannedSub('hiit', { activityTime: '07:00', durationMin: 20, outline: '5 rounds:\n30s on' })).toBe('07:00 · 20 min · 5 rounds');
    expect(plannedSub('padel', { completed: true })).toBe('Recorded');
  });
});

describe('the day plan', () => {
  test('nutrition choice and aCcountable', () => {
    expect(nutritionPlanValue({ fasting: true, carbLevel: 'low' })).toBe('fasting');
    expect(nutritionChoice(null, 'low')).toEqual({ fasting: false, carbLevel: 'low', carbByAccountable: false, carbSource: null });
    expect(nutritionChoice({ carbLevel: 'high', carbSource: 'accountable' }, 'acc')).toMatchObject({ carbLevel: 'high', carbByAccountable: true });
    expect(nutritionChoice({ carbLevel: 'high' }, 'acc')).toMatchObject({ carbLevel: null, carbByAccountable: true });
    expect(accOptionLabel({ carbByAccountable: true })).toBe('TBD by aCcountable');
    expect(accOptionLabel({ carbLevel: 'low', carbSource: 'accountable' })).toBe('aCcountable: No / Low Carb');
  });
  test('summary and readiness', () => {
    expect(healthSummary({ restDay: false, trainingTypes: ['padel'], trainingDetails: { padel: { durationMin: 90 } }, meals: [{ text: 'Oats' }, { text: ' ' }], fasting: false, carbLevel: 'normal', carbByAccountable: false, carbSource: null }))
      .toBe('Padel 90 min · 1 meal · Normal nutrition');
    expect(planReadiness(null, false)).toBe('unplanned');
    expect(planReadiness({ date: 'x', dayNotes: 'hi' } as Plan, false)).toBe('draft');
    expect(planReadiness({ date: 'x', planReviewedAt: T } as Plan, false)).toBe('planned');
  });
});
