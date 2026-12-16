import { calEventHidden, calHiddenEvents, calHiddenIds, calHiddenNext, calShownEvents } from '../hiddenEvents';

const evs = [{ id: 'google:a', title: 'Nanny' }, { id: 'google:b', title: 'Dentist' }, { title: 'No id' }];

describe('hidden events', () => {
  it('reads only string ids from the plan', () => {
    expect(calHiddenIds(null)).toEqual([]);
    expect(calHiddenIds({ hiddenEvents: ['google:a', 3, '', null] })).toEqual(['google:a']);
  });
  it('splits the day into shown and hidden', () => {
    const plan = { hiddenEvents: ['google:a'] };
    expect(calShownEvents(evs, plan).map((e) => e.title)).toEqual(['Dentist', 'No id']);
    expect(calHiddenEvents(evs, plan).map((e) => e.title)).toEqual(['Nanny']);
    expect(calEventHidden(evs[0], plan)).toBe(true);
    expect(calEventHidden(evs[2], plan)).toBe(false);
    expect(calShownEvents(evs, null)).toBe(evs);
  });
  it('hides and shows one occurrence without duplicates', () => {
    expect(calHiddenNext(null, 'google:a', true)).toEqual(['google:a']);
    expect(calHiddenNext({ hiddenEvents: ['google:a'] }, 'google:a', true)).toEqual(['google:a']);
    expect(calHiddenNext({ hiddenEvents: ['google:a', 'google:b'] }, 'google:a', false)).toEqual(['google:b']);
  });
});
