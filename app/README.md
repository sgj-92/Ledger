# Ledger Native

The Expo prototype of Ledger's Today: a second iPhone app on the same account and data.
Read `docs/NATIVE_EXPO.md` first: what it does, what it hands to Ledger, the data contract,
and how to get it onto the phone.

```
npm install
npm test            # the core's unit tests (src/core)
npm run typecheck
npm run preview     # the screens in a browser, with made-up data (dist/)
npx expo run:ios --device   # on a Mac, with GoogleService-Info.plist beside app.config.ts
```

- `src/core/`: Ledger's Today rules, ported from `index.html`. Pure and tested.
- `src/data/`: Firebase (the native SDKs), the live store, and notifications.
- `src/app/`: the screens (Expo Router). `src/ui/`: theme and shared parts.
