// The restart a new look needs (Settings › Appearance; ui/theme.ts reads the look at launch).
import { AppState, DevSettings } from 'react-native';
import * as Updates from 'expo-updates';

// every screen builds its styles from the theme when it loads, so a new look is a restart
export function restartApp(): void {
  if (Updates.isEnabled) Updates.reloadAsync().catch(() => DevSettings.reload());
  else DevSettings.reload();
}

// while the look follows the device, coming back to the app after the device changed restarts it
export function followDevice(current: string, read: () => string | null | undefined): void {
  AppState.addEventListener('change', (s) => {
    if (s !== 'active') return;
    const now = read() === 'light' ? 'light' : 'dark';
    if (now !== current) restartApp();
  });
}
