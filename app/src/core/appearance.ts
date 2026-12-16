// Ledger's appearance (index.html "Theme": THEME_KEY, PALETTE_KEY, PALETTES and the token
// blocks for html[data-theme] and html[data-palette]). Per device, as on the web: Dark (the
// default), Light or System, and a colour, Ledger, Ocean or Plum, each with a dark and a light
// version. Only the page, surfaces, text and accent change; category, status and day colours
// keep their meaning in every colour.

export type ThemePref = 'dark' | 'light' | 'system';
export type Scheme = 'dark' | 'light';
export type PaletteKey = 'ledger' | 'ocean' | 'plum';

export interface Tokens {
  bg: string; surface: string; surface2: string; surface3: string;
  line: string; line2: string;
  text: string; text2: string; text3: string;
  gold: string; gold2: string; goldSoft: string; ink: string;
  danger: string; good: string; backdrop: string;
}

export const THEME_PREFS: { key: ThemePref; label: string }[] = [
  { key: 'dark', label: 'Dark' }, { key: 'light', label: 'Light' }, { key: 'system', label: 'System' },
];

export const PALETTES: Record<PaletteKey, { dark: string; light: string; note: string; dot: Record<Scheme, string> }> = {
  ledger: { dark: 'Ledger', light: 'Parchment', note: 'Warm gold — Ledger’s own.', dot: { dark: '#dcb878', light: '#866325' } },
  ocean: { dark: 'Ocean', light: 'Sky', note: 'Navy and teal at night, sky blue by day.', dot: { dark: '#5ec8dc', light: '#2a68aa' } },
  plum: { dark: 'Plum', light: 'Coral', note: 'Plum and rose at night, warm coral by day.', dot: { dark: '#f2a7c8', light: '#b5462a' } },
};
export const PALETTE_KEYS = Object.keys(PALETTES) as PaletteKey[];

export const themePrefOf = (v: unknown): ThemePref => (v === 'light' || v === 'system' ? v : 'dark');   // default stays dark
export const paletteOf = (v: unknown): PaletteKey => (typeof v === 'string' && v in PALETTES ? (v as PaletteKey) : 'ledger');
// only while the preference is System does the device get a vote
export const resolveScheme = (pref: ThemePref, device: string | null | undefined): Scheme =>
  pref !== 'system' ? pref : device === 'light' ? 'light' : 'dark';

export function themeNote(pref: ThemePref, device: Scheme): string {
  if (pref === 'system') return 'Following your device — currently ' + device + '.';
  return pref === 'light' ? 'Warm paper. Stays light whatever your device does.' : 'The default. Stays dark whatever your device does.';
}

const soft = (rgb: string) => 'rgba(' + rgb + ',0.12)';

const BASE: Record<Scheme, Tokens> = {
  dark: {
    bg: '#0e0b08', surface: '#16120d', surface2: '#1c1712', surface3: '#241d16',
    line: 'rgba(234,223,204,0.07)', line2: 'rgba(234,223,204,0.13)',
    text: '#f0e9dd', text2: '#a89b88', text3: '#766a5b',
    gold: '#dcb878', gold2: '#c9a468', goldSoft: soft('220,184,120'), ink: '#1a1409',
    danger: '#c66a54', good: '#7aa561', backdrop: 'rgba(0,0,0,0.62)',
  },
  light: {
    bg: '#f2eadd', surface: '#fdfaf4', surface2: '#ece3d4', surface3: '#e2d7c4',
    line: 'rgba(74,56,36,0.12)', line2: 'rgba(74,56,36,0.23)',
    text: '#261d16', text2: '#5a4d3e', text3: '#73624d',
    gold: '#866325', gold2: '#6b5019', goldSoft: soft('134,99,37'), ink: '#fffbf3',
    danger: '#a4452e', good: '#4f7a39', backdrop: 'rgba(58,44,28,0.34)',
  },
};

const OVER: Record<Exclude<PaletteKey, 'ledger'>, Record<Scheme, Partial<Tokens>>> = {
  ocean: {
    dark: {
      bg: '#0a121b', surface: '#111d2a', surface2: '#172636', surface3: '#1f3044',
      line: 'rgba(190,215,240,0.09)', line2: 'rgba(190,215,240,0.17)',
      text: '#eaf1f8', text2: '#a3b6ca', text3: '#7f97ae',
      gold: '#5ec8dc', gold2: '#47b1c6', goldSoft: soft('94,200,220'), ink: '#04161c',
    },
    light: {
      bg: '#e9eff6', surface: '#fbfdff', surface2: '#dce5ef', surface3: '#cfdbe8',
      line: 'rgba(30,55,85,0.12)', line2: 'rgba(30,55,85,0.24)',
      text: '#18263a', text2: '#45566b', text3: '#56687e',
      gold: '#2a68aa', gold2: '#215a96', goldSoft: soft('42,104,170'), ink: '#f6faff', backdrop: 'rgba(30,55,85,0.34)',
    },
  },
  plum: {
    dark: {
      bg: '#130d16', surface: '#1d1422', surface2: '#261b2d', surface3: '#302338',
      line: 'rgba(240,215,245,0.09)', line2: 'rgba(240,215,245,0.17)',
      text: '#f4ecf6', text2: '#bba8c2', text3: '#95819d',
      gold: '#f2a7c8', gold2: '#df90b4', goldSoft: soft('242,167,200'), ink: '#2a0d1c',
    },
    light: {
      bg: '#f6ece6', surface: '#fffaf7', surface2: '#efdfd5', surface3: '#e6d0c3',
      line: 'rgba(90,45,30,0.12)', line2: 'rgba(90,45,30,0.24)',
      text: '#2b1c17', text2: '#664c43', text3: '#7a6056',
      gold: '#b5462a', gold2: '#963719', goldSoft: soft('181,70,42'), ink: '#fff8f4', backdrop: 'rgba(90,45,30,0.34)',
    },
  },
};

export function tokensFor(palette: PaletteKey, scheme: Scheme): Tokens {
  return { ...BASE[scheme], ...(palette === 'ledger' ? {} : OVER[palette][scheme]) };
}
