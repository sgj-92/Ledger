import { focusChoices, startTimerDoc, trainingExercises, trainingOpenToday } from '../focusTimer';
import { Action, FocusDoc, Plan } from '../types';

const A = (id: string, extra: Partial<Action> = {}): Action => ({ id, title: 'T' + id, date: '2026-12-16', status: 'planned', category: 'work', ...extra } as Action);
const plan = { date: '2026-12-16', trainingTypes: ['resistance', 'padel'], trainingDetails: { resistance: { exercises: [{ name: 'Squat' }, { name: 'Row' }, { name: 'Squat' }] }, padel: { completed: true } } } as unknown as Plan;
const cur = (extra: Partial<FocusDoc>): FocusDoc => ({ ownerUid: 'u', status: 'active', type: 'action', sourceId: 'a2', childId: null, title: 'Ta2', updatedAt: '', sourceDeviceId: 'x', setAt: 'earlier', ...extra });

describe('focus timer', () => {
  test('a new focus gets the timer; the same focus keeps itself and gets it', () => {
    const now = Date.parse('2026-12-16T10:00:00Z');
    const d = startTimerDoc(null, { type: 'action', sourceId: 'a1', title: 'Write' }, 25, 'u', 'dev', '2026-12-16', now);
    expect(d).toMatchObject({ type: 'action', sourceId: 'a1', status: 'active', timerMin: 25, endsAt: '2026-12-16T10:25:00.000Z', date: '2026-12-16', sourceDeviceId: 'dev' });
    const same = startTimerDoc(cur({}), { type: 'action', sourceId: 'a2', title: 'Ta2' }, 10, 'u', 'dev', '2026-12-16', now);
    expect(same).toMatchObject({ setAt: 'earlier', timerMin: 10, endsAt: '2026-12-16T10:10:00.000Z' });
  });

  test('today’s open training, and its exercises once each', () => {
    expect(trainingOpenToday(plan)).toEqual(['resistance']);
    expect(trainingExercises(plan, 'resistance')).toEqual(['Squat', 'Row']);
    expect(trainingOpenToday({ ...plan, restDay: true })).toEqual([]);
  });

  test('choices: Prime, the sprint, Actions with key tasks first, training; the focus now first', () => {
    const rows = focusChoices({
      today: '2026-12-16', focus: cur({}), plan,
      openActions: [A('a1'), A('a2', { isKeyTask: true }), A('a3', { category: 'roadblock' }), A('a4', { status: 'completed' })],
      prime: { open: true, label: '2 of 5' },
      sprint: { id: 's1', items: [{ id: 'i1', text: 'Shower' }] },
    });
    expect(rows.map((r) => r.t.title)).toEqual(['Ta2', 'Morning Prime', 'Shower', 'Ta1', 'Strength', 'Squat', 'Row']);
    expect(rows[0]).toMatchObject({ on: true, sub: 'Work · Key task' });
    expect(rows[4].sub).toBe('Training · 2 exercises');
    expect(rows[6].sub).toBe('Strength · 2 of 2');
  });
});
