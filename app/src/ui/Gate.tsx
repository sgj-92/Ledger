// Before Today: signing in, and the role check. Only an owner sees owner data; anyone else is
// told so and can sign out — nothing private is read before the role is confirmed.
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../data/store';
import { Button } from './parts';
import { C, R, S, T } from './theme';

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={C.gold} />
    </View>
  );
}

function authMessage(code: string): string {
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return 'That email and password don’t match a Ledger account.';
  if (/too-many-requests/.test(code)) return 'Too many tries. Wait a minute and try again.';
  if (/network/.test(code)) return 'No connection. Check it and try again.';
  return 'Couldn’t sign in. Try again.';
}

export function SignIn() {
  const { signIn } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go() {
    if (!email.trim() || !password) return;
    setBusy(true); setErr('');
    try { await signIn(email, password); }
    catch (e) { setErr(authMessage(String((e as { code?: string }).code || (e as Error).message || ''))); }
    finally { setBusy(false); }
  }
  return (
    <SafeAreaView style={s.fill}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.center}>
        <Text style={T.title}>Ledger</Text>
        <Text style={[T.sub, { marginTop: S[2], marginBottom: S[7] }]}>Sign in with your Ledger account.</Text>
        <TextInput
          style={s.input} value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={C.text3}
          autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" returnKeyType="next"
          accessibilityLabel="Email"
        />
        <TextInput
          style={[s.input, { marginTop: S[3] }]} value={password} onChangeText={setPassword} placeholder="Password"
          placeholderTextColor={C.text3} secureTextEntry textContentType="password" autoComplete="current-password"
          returnKeyType="go" onSubmitEditing={go} accessibilityLabel="Password"
        />
        {err ? <Text style={[T.sub, { color: C.danger, marginTop: S[3] }]} accessibilityLiveRegion="polite">{err}</Text> : null}
        <Button title={busy ? 'Signing in…' : 'Sign in'} onPress={go} disabled={busy || !email.trim() || !password} style={{ marginTop: S[5] }} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function NotOwner() {
  const { signOut, user } = useStore();
  return (
    <SafeAreaView style={s.fill}>
      <View style={s.center}>
        <Text style={T.h2}>Ledger Native is the owner’s Today</Text>
        <Text style={[T.sub, { marginTop: S[3] }]}>
          {(user && user.email ? user.email + ' is' : 'This account is') + ' signed in. Home and shared requests are in Ledger.'}
        </Text>
        <Button title="Sign out" kind="quiet" onPress={signOut} style={{ marginTop: S[6] }} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: S[6] },
  input: {
    minHeight: 50, borderRadius: R.md, backgroundColor: C.surface2, color: C.text, fontSize: 16, paddingHorizontal: S[4],
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2,
  },
});
