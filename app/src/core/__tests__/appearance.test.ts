import { paletteOf, resolveScheme, themeNote, themePrefOf, tokensFor } from '../appearance';

describe('Appearance', () => {
  it('reads the stored choices as the web does: dark and Ledger by default', () => {
    expect(themePrefOf(null)).toBe('dark');
    expect(themePrefOf('light')).toBe('light');
    expect(themePrefOf('system')).toBe('system');
    expect(themePrefOf('sepia')).toBe('dark');
    expect(paletteOf('ocean')).toBe('ocean');
    expect(paletteOf('neon')).toBe('ledger');
    expect(paletteOf(undefined)).toBe('ledger');
  });
  it('lets the device decide only while the choice is System', () => {
    expect(resolveScheme('dark', 'light')).toBe('dark');
    expect(resolveScheme('light', 'dark')).toBe('light');
    expect(resolveScheme('system', 'light')).toBe('light');
    expect(resolveScheme('system', null)).toBe('dark');
    expect(themeNote('system', 'light')).toBe('Following your device — currently light.');
    expect(themeNote('light', 'dark')).toBe('Warm paper. Stays light whatever your device does.');
  });
  it('builds the tokens: Ledger dark is the original look, a colour changes only page, text and accent', () => {
    const d = tokensFor('ledger', 'dark');
    expect(d.bg).toBe('#0e0b08');
    expect(d.gold).toBe('#dcb878');
    expect(d.goldSoft).toBe('rgba(220,184,120,0.12)');
    const l = tokensFor('ledger', 'light');
    expect(l.bg).toBe('#f2eadd');
    expect(l.ink).toBe('#fffbf3');
    const o = tokensFor('ocean', 'dark');
    expect(o.gold).toBe('#5ec8dc');
    expect(o.good).toBe(d.good);
    expect(o.danger).toBe(d.danger);
    expect(tokensFor('plum', 'light').backdrop).toBe('rgba(90,45,30,0.34)');
    expect(Object.keys(tokensFor('plum', 'dark')).sort()).toEqual(Object.keys(d).sort());
  });
});
