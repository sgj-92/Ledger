// Signing in to Microsoft 365 or Google (Comms' Outlook & Teams, connected calendars). The
// server's start link opens in an in-app browser (Safari's own, which Google and Microsoft
// allow). Their servers finish on the Ledger website, never back in this app, so the sheet
// watches the connection arrive (ledger_meta/connections) and closes the browser itself.
import { useEffect, useRef } from 'react';
import * as WebBrowser from 'expo-web-browser';

export function useSignIn(connected: boolean): (url: string) => Promise<boolean> {
  const open = useRef(false);
  const was = useRef(connected);
  useEffect(() => {
    if (connected && !was.current && open.current) {
      open.current = false;
      try { WebBrowser.dismissBrowser(); } catch { /* already closed */ }
    }
    was.current = connected;
  }, [connected]);
  return async (url: string) => {
    try {
      open.current = true;
      await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET, dismissButtonStyle: 'done' });
      return true;
    } catch {
      return false;
    } finally {
      open.current = false;
    }
  };
}
