// Handing over to Ledger for what this app doesn't do. A universal link on
// ledger.sgj.luxe opens the Ledger app when it's installed, else the web app.
import { Linking } from 'react-native';

export const LEDGER_HOME = 'https://ledger.sgj.luxe/';

export function openInLedger(params: Record<string, string> = {}): void {
  const q = Object.keys(params).map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&');
  Linking.openURL(LEDGER_HOME + (q ? '?' + q : '')).catch(() => {});
}

// a Morning Prime step done in Ledger: the sweep has its own link; the rest open Prime
export function openPrimeStepInLedger(key: string | null): void {
  openInLedger({ open: key === 'sweep' ? 'sweep' : 'prime' });
}
