import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider } from '../data/store';
import { HomeProvider } from '../data/homeStore';
import { MeProvider } from '../data/meStore';
import { C, SCHEME } from '../ui/theme';

// The tabs (Plan, Today, Me, Comms, S&J, Home) are the screens; everything else is a sheet over them, as in the web app
export default function Layout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <HomeProvider>
        <MeProvider>
          <StatusBar style={SCHEME === 'light' ? 'dark' : 'light'} />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="action/[id]" options={{ presentation: 'formSheet', sheetGrabberVisible: false, sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="add" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="prime" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="minimum" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="keys" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="focus-block" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="backlog" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="event" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.5, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="meals" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="body-photo" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="weigh-in" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="sweep" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="training" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="plan-day" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="outcome" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="meal-idea" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="next-step" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="conversation" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="matter" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="comms-new" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="capture" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="person" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-request" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-new" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-list" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-recipe" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-list-notify" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="prime-later" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.5, 0.8], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-daily" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-meals" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-ongoing" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-people" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-member" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-notify" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-recurring" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-template" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-ongoing-form" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-list-new" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-daily-setup" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-bulk" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="home-day" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="sj-record" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="sj-form" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="goal" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="goal-edit" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="focus-area" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="target-weight" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.5, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="stat-detail" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="word-kept" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="training-target" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="life-context" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="steps" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="review" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="quarter-review" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="catch-up" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="nutrition" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="symptom" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="challenge" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="challenge-form" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="challenge-task" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="ask" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="day-notes" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="quick-log" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="share-day" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="focus-timer" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="sprint" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="wind-down" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="reminders" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="calendars" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="comms-connect" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="routine-edit" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="appearance" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="settings" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.92], contentStyle: { backgroundColor: C.surface } }} />
            <Stack.Screen name="focus" options={{ presentation: 'fullScreenModal', contentStyle: { backgroundColor: C.bg } }} />
            {/* signing Morning Prime: full screen and not swipeable, so a stroke is never taken by a sheet */}
            <Stack.Screen name="sign" options={{ presentation: 'fullScreenModal', gestureEnabled: false, contentStyle: { backgroundColor: C.bg } }} />
          </Stack>
        </MeProvider>
        </HomeProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
