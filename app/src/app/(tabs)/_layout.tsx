// The tabs, in Ledger's order: Plan, Today, Me, Comms, S&J, Home (with six, iOS puts the fifth
// and sixth behind its own More tab, as Shaun chose, 2026-12-15). iOS's own tab bar (expo-router's NativeTabs,
// react-native-screens' native tabs, already in the app). Until the owner is confirmed, the
// sign-in gate stands in for the tabs, so no tab and no owner data shows before the role check.
// Morning Prime's daily reminder runs here too, behind the gate (ui/PrimeReminder.tsx).
import React from 'react';
import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { useStore } from '../../data/store';
import { Loading, NotOwner, SignIn } from '../../ui/Gate';
import { PrimeReminder } from '../../ui/PrimeReminder';
import { C } from '../../ui/theme';

export default function TabsLayout() {
  const { gate } = useStore();
  if (gate === 'loading' || gate === 'checking') return <Loading />;
  if (gate === 'signedOut') return <SignIn />;
  if (gate === 'notOwner') return <NotOwner />;
  return (
    <>
      <PrimeReminder />
      <NativeTabs tintColor={C.gold} iconColor={C.text3} backgroundColor={C.bg}>
        <NativeTabs.Trigger name="plan">
          <NativeTabs.Trigger.Label>Plan</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'list.bullet.rectangle', selected: 'list.bullet.rectangle.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'sun.max', selected: 'sun.max.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="me">
          <NativeTabs.Trigger.Label>Me</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="comms">
          <NativeTabs.Trigger.Label>Comms</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left.and.bubble.right', selected: 'bubble.left.and.bubble.right.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="sj">
          <NativeTabs.Trigger.Label>S&amp;J</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'briefcase', selected: 'briefcase.fill' }} />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="home">
          <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
        </NativeTabs.Trigger>
      </NativeTabs>
    </>
  );
}
