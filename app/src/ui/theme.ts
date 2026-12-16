// Ledger's tokens (index.html :root and its theme and colour blocks), for the native app. The
// serif is iOS's own Iowan Old Style (the web's first fallback for Playfair Display); the sans
// is the system font.
//
// The look is this phone's own choice (Settings › Appearance, kept in prefs as the web keeps it
// in localStorage) and is read once, at launch: every screen builds its styles from these
// tokens when it loads, so a new choice restarts the app (core/appearance.ts, data/restart.ts).
import { Appearance, Platform, TextStyle } from 'react-native';

import { getPref } from '../data/prefs';
import { followDevice } from '../data/restart';
import { paletteOf, resolveScheme, Scheme, themePrefOf, ThemePref, tokensFor } from '../core/appearance';

export const THEME_PREF: ThemePref = themePrefOf(getPref('theme'));
export const PALETTE = paletteOf(getPref('palette'));
export const SCHEME: Scheme = resolveScheme(THEME_PREF, Appearance.getColorScheme());
// iOS's own parts (alerts, the keyboard, menus, the More list) follow the choice too
if (Platform.OS === 'ios' && THEME_PREF !== 'system') { try { Appearance.setColorScheme(SCHEME); } catch { /* older runtime */ } }
if (THEME_PREF === 'system') followDevice(SCHEME, () => Appearance.getColorScheme());

export const C = tokensFor(PALETTE, SCHEME);

export const R = { sm: 10, md: 14, lg: 20 };
export const S = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 32, 8: 40 };

export const serif = Platform.select({ ios: 'Iowan Old Style', default: 'serif' });

export const T: Record<string, TextStyle> = {
  title: { fontFamily: serif, fontSize: 34, color: C.text, letterSpacing: -0.3 },
  h2: { fontFamily: serif, fontSize: 22, color: C.text },
  label: { fontSize: 12, fontWeight: '600', color: C.text3, letterSpacing: 1.1, textTransform: 'uppercase' },
  body: { fontSize: 16, color: C.text, lineHeight: 22 },
  sub: { fontSize: 14, color: C.text2, lineHeight: 19 },
  meta: { fontSize: 13, color: C.text3 },
  why: { fontFamily: serif, fontStyle: 'italic', fontSize: 14, color: C.text2, lineHeight: 19 },
};
