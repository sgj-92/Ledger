// Quick log (index.html #quickLogGrid, openQuickLogType): Today's tiles, each opening the
// form that records it for the day.
export interface QuickLogTile { type: string; label: string; wide?: boolean }

export const QUICK_LOG: QuickLogTile[] = [
  { type: 'nutrition', label: 'Nutrition', wide: true },
  { type: 'weight', label: 'Weight' },
  { type: 'steps', label: 'Steps' },
  { type: 'photo', label: 'Daily photo' },
  { type: 'padel', label: 'Padel' },
  { type: 'cardio', label: 'Cardio' },
  { type: 'hiit', label: 'HIIT' },
  { type: 'resistance', label: 'Strength' },
  { type: 'yoga', label: 'Mobility' },
  { type: 'symptom', label: 'Symptoms' },
  { type: 'life', label: 'Life context' },
];

export interface Route { pathname: string; params?: Record<string, string> }

// where a tile goes for a date (the app's own forms; today's photo is Morning Prime's)
export function quickLogRoute(type: string, date: string, today: string): Route {
  if (type === 'nutrition') return { pathname: '/nutrition', params: { date } };
  if (type === 'weight') return { pathname: '/weigh-in', params: { date } };
  if (type === 'steps') return { pathname: '/steps', params: { date } };
  if (type === 'photo') return date === today ? { pathname: '/body-photo' } : { pathname: '/body-photo', params: { date } };
  if (type === 'symptom') return { pathname: '/symptom', params: { date } };
  if (type === 'life') return { pathname: '/life-context', params: { date } };
  return { pathname: '/training', params: { type, date } };
}
