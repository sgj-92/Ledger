// Ledger's tokens (index.html :root), for the native app. The serif is iOS's own Iowan Old
// Style (the web's first fallback for Playfair Display); the sans is the system font.
import { Platform, TextStyle } from 'react-native';

export const C = {
  bg: '#0e0b08',
  surface: '#16120d',
  surface2: '#1c1712',
  surface3: '#241d16',
  line: 'rgba(234,223,204,0.07)',
  line2: 'rgba(234,223,204,0.13)',
  text: '#f0e9dd',
  text2: '#a89b88',
  text3: '#766a5b',
  gold: '#dcb878',
  gold2: '#c9a468',
  goldSoft: 'rgba(220,184,120,0.12)',
  ink: '#1a1409',
  danger: '#c66a54',
  good: '#7aa561',
  backdrop: 'rgba(0,0,0,0.62)',
};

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
