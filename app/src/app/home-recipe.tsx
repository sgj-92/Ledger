// "Add a recipe" on a standing list (2026-12-28, Shaun; index.html's recipe form): a recipe's name
// and its ingredients, one per line or pasted. What's already on the list is marked for the
// recipe rather than added again; the rest are added for it, each under the shop the list
// remembers for it. Then the list shows that recipe.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useStore } from '../data/store';
import { useHome } from '../data/homeStore';
import * as hd from '../data/home';
import * as hs from '../data/homeShops';
import type { HomeItem } from '../core/home';
import { listLines, topOrder } from '../core/home';
import { cleanRecipe, mealDishes, recipeNames, recipePlan, recipeToast } from '../core/homeRecipes';
import { Button, SheetHead } from '../ui/parts';
import { setRecipeFilter, useShopMemory } from '../ui/HomeLists';
import { C, R, S, T } from '../ui/theme';

export default function HomeRecipe() {
  const { id, name: start } = useLocalSearchParams<{ id: string; name?: string }>();
  const rid = String(id);
  const { say } = useStore();
  const h = useHome();
  const r = h.find(rid);
  const [items, setItems] = useState<HomeItem[]>([]);
  useEffect(() => hd.watchItems(rid, setItems), [rid]);
  const memory = useShopMemory(rid, true);
  const [name, setName] = useState(String(start || ''));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const names = useMemo(() => recipeNames(items, mealDishes(h.meals)), [items, h.meals]);
  const n = cleanRecipe(name), lines = listLines(text).slice(0, 60);

  if (!r || r.deletedAt || r.kind !== 'list') {
    return (
      <ScrollView contentContainerStyle={s.wrap}>
        <SheetHead title="Add a recipe" onClose={() => router.back()} />
        <Text style={T.sub}>This list isn’t here any more.</Text>
      </ScrollView>
    );
  }
  async function add() {
    if (!n || !lines.length || busy) return;
    setBusy(true);
    const plan = recipePlan(lines, items.filter((x) => !x.done), n);
    try {
      await hs.addRecipe(rid, h.me, n, plan, topOrder(items), memory);
      setRecipeFilter(rid, n);
      say(recipeToast(n, plan.add.length, plan.tag.length));
      router.back();
    } catch {
      setBusy(false);
      say('Couldn’t add that — check your connection.');
    }
  }
  const picked = (x: string) => x.toLowerCase() === n.toLowerCase();
  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <SheetHead title="Add a recipe" sub={r.text} onClose={() => router.back()} closeLabel="Cancel" />
      <Text style={T.label}>Recipe</Text>
      <TextInput
        style={s.input} value={name} onChangeText={setName} maxLength={60} placeholder="Lasagne" placeholderTextColor={C.text3}
        autoFocus={!start} returnKeyType="next" accessibilityLabel="Recipe"
      />
      {names.length ? (
        <View style={s.chips}>
          {names.slice(0, 16).map((x) => (
            <Pressable key={x.toLowerCase()} onPress={() => setName(x)} accessibilityRole="radio" accessibilityState={{ selected: picked(x) }} style={[s.chip, picked(x) && s.chipOn]}>
              <Text style={[s.chipT, picked(x) && { color: C.ink }]} numberOfLines={1}>{x}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Text style={[T.label, { marginTop: S[5] }]}>Ingredients</Text>
      <TextInput
        style={[s.input, s.area]} value={text} onChangeText={setText} multiline textAlignVertical="top" autoFocus={!!start}
        placeholder={'One per line, or paste a list\nMince\nOnions\nLasagne sheets'} placeholderTextColor={C.text3} accessibilityLabel="Ingredients"
      />
      <Text style={[T.meta, { marginTop: S[2] }]}>Anything already on the list is marked for the recipe, not added twice. The rest go under the shop the list remembers for them.</Text>
      <Button title={lines.length ? 'Add ' + lines.length + (lines.length === 1 ? ' ingredient' : ' ingredients') : 'Add'} onPress={add} disabled={!n || !lines.length || busy} style={{ marginTop: S[4] }} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: S[5], paddingBottom: S[8] },
  input: { minHeight: 48, backgroundColor: C.surface2, borderRadius: R.md, color: C.text, fontSize: 16, paddingHorizontal: S[4], marginTop: S[2], borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  area: { minHeight: 160, paddingTop: S[3], paddingBottom: S[3] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S[2], marginTop: S[3] },
  chip: { minHeight: 36, maxWidth: 220, paddingHorizontal: S[3], borderRadius: 18, backgroundColor: C.surface3, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold },
  chipT: { color: C.text, fontSize: 14, fontWeight: '600' },
});
