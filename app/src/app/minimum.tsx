// Today's minimum, as its own sheet from Today's switch and Minimum section (ui/MinimumStep.tsx;
// Morning Prime shows the same step in place).
import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { MinimumStep } from '../ui/MinimumStep';
import { SheetHead } from '../ui/parts';
import { S } from '../ui/theme';

export default function TodaysMinimum() {
  const { by } = useLocalSearchParams<{ by?: string }>();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
        <SheetHead title="What will you commit to today?" sub="Just the smallest version. One is enough." onClose={() => router.back()} closeLabel="Cancel" />
        <MinimumStep by={by === 'prime' ? 'prime' : 'today'} onDone={() => router.back()} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({ wrap: { padding: S[5], paddingBottom: S[8] } });
