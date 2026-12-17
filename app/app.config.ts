import { ExpoConfig } from 'expo/config';

// Ledger Native (docs/NATIVE_EXPO.md): a separate app, installed next to Ledger, on the same
// account and data. Its own bundle ID, so the two never replace each other on the phone.
//
// GoogleService-Info.plist is configuration (like the web config in index.html), kept out of
// git like native/'s copy: on a Mac it sits beside this file; on EAS cloud builds the
// eas-build-pre-install script copies it from the file variable GOOGLE_SERVICES_PLIST.
const config: ExpoConfig = {
  name: 'Ledger Native',
  slug: 'ledger-native',
  scheme: 'ledgernative',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  // Settings › Appearance chooses (ui/theme.ts); 'automatic' lets System follow the device
  userInterfaceStyle: 'automatic',
  backgroundColor: '#0e0b08',
  ios: {
    bundleIdentifier: 'luxe.sgj.ledger.native',
    buildNumber: '1',
    supportsTablet: false,
    // always this path: on EAS the eas-build-pre-install script copies the file variable here,
    // so the config (and its fingerprint) is the same on the Mac, on EAS and in GitHub Actions
    googleServicesFile: './GoogleService-Info.plist',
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
    // the body photo and photos on an Action (docs/NATIVE_EXPO.md §2); no video, so no microphone
    ['expo-image-picker', {
      cameraPermission: 'Ledger Native uses the camera for your body photo and for photos on an Action.',
      photosPermission: 'Ledger Native adds the photos you choose to your body photo and to Actions.',
      microphonePermission: false,
    }],
    // the Lock Screen and the Home Screen (docs/NATIVE_EXPO.md §7): a widget extension with the
    // day's intention, Today, Flow and Focus, and the focus as a Live Activity. The extension's signing and App Group are made once, by an
    // interactive EAS build from the Mac; after that GitHub's builds and updates carry on
    ['expo-widgets', {
      bundleIdentifier: 'luxe.sgj.ledger.native.widgets',
      groupIdentifier: 'group.luxe.sgj.ledger.native',
      widgets: [{
        name: 'Intention',
        displayName: 'Intention',
        description: 'Today’s one-line intention, from Morning Prime.',
        ios: { supportedFamilies: ['accessoryRectangular', 'accessoryInline'], initialLayout: 'src/widgets/lockscreen.ios.tsx' },
      }, {
        // the Home Screen (docs/NATIVE_EXPO.md §7): the day as Today shows it, with circles to tick
        name: 'LedgerToday',
        displayName: 'Today',
        description: 'How the day is going, and what’s still to do. Tick things off here.',
        ios: { supportedFamilies: ['systemSmall', 'systemMedium', 'systemLarge'], initialLayout: 'src/widgets/home.ios.tsx' },
      }, {
        name: 'LedgerFlow',
        displayName: 'Flow',
        description: 'The day in order, with times and where now is. Tick things off here.',
        ios: { supportedFamilies: ['systemMedium', 'systemLarge'], initialLayout: 'src/widgets/home.ios.tsx' },
      }, {
        name: 'LedgerFocus',
        displayName: 'Focus',
        description: 'Your focus now, with its timer.',
        ios: { supportedFamilies: ['systemSmall', 'systemMedium'], initialLayout: 'src/widgets/home.ios.tsx' },
      }],
    }],
  ],
  experiments: { typedRoutes: false },
  owner: 'sgj-92',
  // over-the-air updates (docs/NATIVE_EXPO.md §6): an update reaches only the builds whose
  // native code it matches (the fingerprint), so JavaScript changes need no new build
  runtimeVersion: { policy: 'fingerprint' },
  updates: { url: 'https://u.expo.dev/d2d2a88d-6712-4410-b7f7-e4297bbc5ee1' },
  extra: {
    // the EAS project (expo.dev/accounts/sgj-92/projects/ledger-native); not a secret
    eas: { projectId: 'd2d2a88d-6712-4410-b7f7-e4297bbc5ee1' },
  },
};

export default config;
