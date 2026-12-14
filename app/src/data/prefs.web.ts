// DESIGN PREVIEW ONLY: the browser's localStorage stands in for the phone's prefs file.
export function getPref<T>(key: string): T | null {
  try { const v = localStorage.getItem('ledger-native:' + key); return v == null ? null : (JSON.parse(v) as T); } catch { return null; }
}
export function setPref(key: string, value: unknown): void {
  try { localStorage.setItem('ledger-native:' + key, JSON.stringify(value)); } catch { /* fine */ }
}
