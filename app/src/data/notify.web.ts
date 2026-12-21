// DESIGN PREVIEW ONLY (see firebase.web.ts): no notifications in the browser preview.
import { FocusDoc } from '../core/types';

export const PRIME_YES = 'prime-yes';
export const PRIME_LATER = 'prime-later';
export type PrimeResponse = { key: string; action: 'open' | 'yes' | 'later' };
export async function askNotifyPermission(): Promise<void> {}
export async function syncFocusAlert(_f: FocusDoc | null): Promise<void> {}
export async function setPrimeCategory(_m: number): Promise<void> {}
export async function syncPrimeAlerts(_t: Date[]): Promise<void> {}
export async function schedulePrimeSnooze(_at: Date): Promise<boolean> { return true; }
export async function cancelPrimeSnooze(): Promise<void> {}
export function usePrimeResponse(): PrimeResponse | null { return null; }
