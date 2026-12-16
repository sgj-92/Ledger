// Appearance (index.html Settings › Appearance): Dark, Light or System, and a colour, kept on
// this phone as Ledger keeps them in each browser. A preview shows the choice; Use it restarts
// the app, because every screen builds its look when it loads (ui/theme.ts).
import React, { useState } from 'react';
import { Appearance, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';

import { setPref } from '../data/prefs';
import { restartApp } from '../data/restart';
import { Button, SheetHead } from '../ui/parts';
import { C, PALETTE, R, S, SCHEME, T, THEME_PREF } from '../ui/theme';
import { PALETTE_KEYS, PALETTES, PaletteKey, resolveScheme, THEME_PREFS, ThemePref, themeNote, tokensFor } from '../core/appearance';

// iOS can follow the device only once the app itself isn't fixed to dark (app.config.ts)
const SYSTEM_OK = Platform.OS !== 'ios' || Constants.expoConfig?.userInterfaceStyle !== 'dark';

export default function AppearanceSheet() {
  const [pref, setPrefState] = useState<ThemePref>(THEME_PREF);
  const [pal, setPal] = useState<PaletteKey>(PALETTE);
  // the device's own mode (while a fixed look is set, iOS reports that look instead)
  const device = THEME_PREF === 'system' ? SCHEME : Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
  const scheme = resolveScheme(pref, device);
  const changed = pref !== THEME_PREF || pal !== PALETTE;
  const prefs = THEME_PREFS.filter((p) => p.key !== 'system' || SYSTEM_OK || THEME_PREF === 'system');

  function use() {
    setPref('theme', pref);
    setPref('palette', pal);
    restartApp();
  }

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <SheetHead title="Appearance" sub="How Ledger Native looks on this phone." onClose={() => router.back()} />

      <Text style={[T.label, { marginTop: S[2] }]}>Theme</Text>
      <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel="Theme">
        {prefs.map((p) => {
          const on = p.key === pref;
          return (
            <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setPrefState(p.key)} style={[s.segBtn, on && s.segOn]}>
              <Text style={[s.segT, on && s.segTOn]}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[T.meta, { marginTop: S[2] }]}>{themeNote(pref, device)}</Text>

      <Text style={[T.label, { marginTop: S[6] }]}>Colour</Text>
      <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel="Colour">
        {PALETTE_KEYS.map((k) => {
          const on = k === pal;
          return (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={PALETTES[k][scheme]} onPress={() => setPal(k)} style={[s.segBtn, s.palBtn, on && s.segOn]}>
              <View style={[s.dot, { backgroundColor: PALETTES[k].dot[scheme] }, on && { borderColor: C.text }]} />
              <Text style={[s.segT, on && s.segTOn]}>{PALETTES[k][scheme]}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[T.meta, { marginTop: S[2] }]}>{PALETTES[pal].note}</Text>

      <Preview pal={pal} scheme={scheme} />

      {changed ? (
        <>
          <Button title="Use it" onPress={use} style={{ marginTop: S[6] }} />
          <Text style={[T.meta, { marginTop: S[2], textAlign: 'center' }]}>Ledger Native restarts to change its look.</Text>
        </>
      ) : null}
      {!SYSTEM_OK && THEME_PREF !== 'system' ? (
        <Text style={[T.meta, { marginTop: S[5] }]}>Following the device (System) comes with the next app build from TestFlight.</Text>
      ) : null}
    </ScrollView>
  );
}

// a small card in the chosen look, so the choice can be seen before the restart
function Preview({ pal, scheme }: { pal: PaletteKey; scheme: 'dark' | 'light' }) {
  const k = tokensFor(pal, scheme);
  return (
    <View style={[s.preview, { backgroundColor: k.bg, borderColor: k.line2 }]} accessibilityLabel="Preview" accessible>
      <Text style={{ fontFamily: T.title.fontFamily, fontSize: 22, color: k.text }}>Today</Text>
      <View style={[s.pCard, { backgroundColor: k.surface, borderColor: k.line }]}>
        <View style={[s.pTick, { borderColor: k.gold }]} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: k.text, fontSize: 15 }}>Send Henderson the proposal</Text>
          <Text style={{ color: k.text3, fontSize: 12, marginTop: 2 }}>09:30 · S&amp;J</Text>
        </View>
      </View>
      <View style={[s.pBtn, { backgroundColor: k.gold }]}><Text style={{ color: k.ink, fontWeight: '600', fontSize: 14 }}>Done</Text></View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  seg: { flexDirection: 'row', gap: S[2], marginTop: S[2], flexWrap: 'wrap' },
  segBtn: { flex: 1, minHeight: 44, borderRadius: R.sm, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S[2] },
  palBtn: { flexDirection: 'row', gap: S[2] },
  segOn: { borderColor: C.gold, backgroundColor: C.goldSoft },
  segT: { color: C.text2, fontSize: 15 },
  segTOn: { color: C.text, fontWeight: '600' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: 'transparent' },
  preview: { marginTop: S[6], borderRadius: R.lg, borderWidth: 1, padding: S[4], gap: S[3] },
  pCard: { flexDirection: 'row', alignItems: 'center', gap: S[3], borderRadius: R.md, borderWidth: 1, padding: S[3] },
  pTick: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5 },
  pBtn: { alignSelf: 'flex-start', borderRadius: R.sm, paddingVertical: 8, paddingHorizontal: S[4] },
});
