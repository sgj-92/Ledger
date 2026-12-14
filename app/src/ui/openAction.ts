// Tapping an Action: a Morning Prime step sent to later opens its step, where this app has
// one (index.html openActionOrStep); anything else opens the Action sheet.
import { router } from 'expo-router';
import { Action, Presets } from '../core/types';
import { primeStepOf } from '../core/prime';

const STEP_ROUTE: Record<string, string> = {
  sweep: '/sweep', meals: '/meals', weighIn: '/weigh-in', keys: '/keys', focusBlock: '/focus-block', plan: '/plan-day', bodyPhoto: '/body-photo',
};

export function openAction(c: Action, presets: Presets | null): void {
  const it = c.status !== 'completed' ? primeStepOf(c, presets) : null;
  const route = it && it.key ? STEP_ROUTE[it.key] : null;
  if (route) router.push(route as never);
  else router.push({ pathname: '/action/[id]', params: { id: c.id } });
}

// the same, with Ledger's routines from the store
import { useStore } from '../data/store';
export function useOpenAction(): (c: Action) => void {
  const { presets } = useStore();
  return (c: Action) => openAction(c, presets);
}
