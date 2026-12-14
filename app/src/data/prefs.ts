// This phone's own small preferences (the native app's localStorage): a JSON file in the
// app's documents. Never owner data: only UI state, such as the day Prime last opened itself.
import { File, Paths } from 'expo-file-system';

const file = () => new File(Paths.document, 'ledger-native-prefs.json');
function all(): Record<string, unknown> {
  try { const f = file(); return f.exists ? JSON.parse(f.textSync()) || {} : {}; } catch { return {}; }
}
export function getPref<T>(key: string): T | null {
  const v = all()[key];
  return v === undefined ? null : (v as T);
}
export function setPref(key: string, value: unknown): void {
  try {
    const f = file();
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify({ ...all(), [key]: value }));
  } catch { /* a preference, nothing more */ }
}
