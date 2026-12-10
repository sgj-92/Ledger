import { ExpoConfig } from 'expo/config';

// Ledger Native (docs/NATIVE_EXPO.md): a separate app, installed next to Ledger, on the same
// account and data. Its own bundle ID, so the two never replace each other on the phone.
//
// GoogleService-Info.plist is configuration (like the web config in index.html), kept out of
// git like native/'s copy: on a Mac it sits beside this file; on EAS cloud builds it comes from
// the project's file environment variable GOOGLE_SERVICES_PLIST (docs/NATIVE_EXPO.md §5).
const config: ExpoConfig = {
  name: 'Ledger Native',
  slug: 'ledger-native',
  scheme: 'ledgernative',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0e0b08',
  ios: {
    bundleIdentifier: 'luxe.sgj.ledger.native',
    buildNumber: '1',
    supportsTablet: false,
    googleServicesFile: process.env.GOOGLE_SERVICES_PLIST ?? './GoogleService-Info.plist',
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 120, backgroundColor: '#0e0b08' }],
    '@react-native-firebase/app',
    '@react-native-firebase/auth',
    // Firebase's Apple SDK is Swift Package Manager only: dynamic frameworks (RN Firebase)
    ['expo-build-properties', { ios: { useFrameworks: 'dynamic' } }],
    // the focus timer's end, as a notification scheduled on the phone. Local only: no push,
    // so no Push Notifications capability (aps-environment) is asked of the App ID
    ['expo-notifications', { enableRemoteNotifications: false }],
  ],
  experiments: { typedRoutes: false },
  owner: 'sgj-92',
  extra: {
    // the EAS project (expo.dev/accounts/sgj-92/projects/ledger-native); not a secret
    eas: { projectId: 'd2d2a88d-6712-4410-b7f7-e4297bbc5ee1' },
  },
};

export default config;
