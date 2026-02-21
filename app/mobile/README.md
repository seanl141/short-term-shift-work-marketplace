# Mobile App (Expo)

React Native (Expo) app for the short-term shift marketplace. Two roles: **worker** and **business**.

## App overview

- **Worker**: Register → onboarding (role + experience summary and skills) → browse shifts and **apply** (no direct “take”); calendar shows only their accepted shifts with start/end time and rate; “Set up payment account” opens Stripe Connect onboarding (status shown as connected only after Stripe reports onboarding complete); home shows “Recent earnings” (payouts for completed shifts).
- **Business**: Register → onboarding (role + business details) → post shifts; **Your Shifts** page has filter tabs (All | Open | In-Progress | Completed). Open shifts list **applications** per shift (worker name, experience, skills) with Accept/Reject. Accept creates a payment hold (Stripe Payment Sheet); when the shift is done, “Mark as completed” captures payment and pays the worker (if Connect is set up). All shift views show start and end time.

Auth and Firestore are used for users, shifts, applications, and payouts; Stripe is used for payment authorisation (manual capture) and Connect for worker payouts.

## Prerequisites

- Node.js 18+
- Android Studio + Android SDK (for Android emulator)
- EAS CLI if you plan to build a dev client: `npm install -g eas-cli`

## Setup

1. Install dependencies
   ```
   cd app/mobile
   npm install
   ```

2. Create `app/mobile/.env`
   ```
   EXPO_PUBLIC_FIREBASE_API_KEY=
   EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
   EXPO_PUBLIC_FIREBASE_PROJECT_ID=
   EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=
   EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
   EXPO_PUBLIC_FIREBASE_APP_ID=
   EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=

   EXPO_PUBLIC_USE_EMULATORS=true
   EXPO_PUBLIC_EMULATOR_HOST=10.0.2.2
   ```

## Environment Variables

- `EXPO_PUBLIC_FIREBASE_*` keys are required for app startup.
- `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` is required by `StripeProvider` in `app/_layout.tsx`.
- `EXPO_PUBLIC_USE_EMULATORS=true` routes Auth/Firestore to local emulators.
- `EXPO_PUBLIC_EMULATOR_HOST` should be:
  - `10.0.2.2` for Android emulator
  - `127.0.0.1` for iOS simulator
  - your LAN IP for a physical device

Restart Metro after changes: `npx expo start -c`.

## Run

- Start Metro:
  ```
  npm run start
  ```

- Android (builds a dev client and runs it):
  ```
  npm run android
  ```

- iOS (macOS only):
  ```
  npm run ios
  ```

- Web:
  ```
  npm run web
  ```

## Emulators

Make sure the Firebase emulators are running from the repo root:
```
npm run emulators:start
```

## EAS Builds

`eas build` runs `npm ci`, which requires `app/mobile/package.json` and
`app/mobile/package-lock.json` to be in sync and committed.

Typical command:
```
eas build --profile development --platform android
```
