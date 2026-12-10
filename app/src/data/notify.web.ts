// DESIGN PREVIEW ONLY (see firebase.web.ts): no notifications in the browser preview.
import { FocusDoc } from '../core/types';

export async function askNotifyPermission(): Promise<void> {}
export async function syncFocusAlert(_f: FocusDoc | null): Promise<void> {}
