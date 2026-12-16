// DESIGN PREVIEW ONLY: a page reload stands in for the restart.
export function restartApp(): void { try { window.location.reload(); } catch { /* preview */ } }
export function followDevice(current: string, read: () => string | null | undefined): void {
  try {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      const now = read() === 'light' ? 'light' : 'dark';
      if (now !== current) restartApp();
    });
  } catch { /* preview */ }
}
