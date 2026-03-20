# Mobile App (Expo)

React Native (Expo) app for the short-term shift marketplace. Two roles: **worker** and **business**.

## App overview

- **Worker**: Register → onboarding (role + experience summary and skills) → browse shifts and **apply** (no direct “take”); calendar shows only their accepted shifts with start/end time and rate; “Set up payment account” opens Stripe Connect onboarding (status shown as connected only after Stripe reports onboarding complete); home shows “Recent earnings” (payouts for completed shifts).
- **Business**: Register → onboarding (role + business details) → post shifts; **Your Shifts** page has filter tabs (All | Open | In-Progress | Completed). Open shifts list **applications** per shift (worker name, experience, skills) with Accept/Reject. Accept creates a payment hold (Stripe Payment Sheet); when the shift is done, “Mark as completed” captures payment and pays the worker (if Connect is set up). All shift views show start and end time.

Auth and Firestore are used for users, shifts, applications, and payouts; Stripe is used for payment authorisation (manual capture) and Connect for worker payouts.

### Worker onboarding updates

- Workers are now strongly prompted to upload a CV during onboarding and can replace it later from the worker profile screen.
- Skills are selected through searchable chips instead of comma-separated text, and detected PDF CV skills are preselected for review before save.
- Image CV uploads are stored successfully, but automatic OCR is not implemented yet, so PDF uploads currently provide the best skill suggestions.

## Prerequisites

Make sure you have:

- [Node.js](https://nodejs.org/en) (LTS recommended)
- [Java 17+](https://www.java.com/en/download/manual.jsp)
- Gradle (comes with Android)
- [Android Studio](https://developer.android.com/studio) installed (Android 15 & Android SDK 35)
- [Android Emulator](https://docs.expo.dev/get-started/set-up-your-environment/?platform=android&device=simulated&mode=development-build&buildEnv=local) created & running (Pixel 9 recommended)

### Frontend Setup

1. Populate `app/mobile/.env` with the following:

   ```
   EXPO_PUBLIC_FIREBASE_API_KEY=REMOVED_FIREBASE_KEY
   EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=shiftmarketplace-7a085.firebaseapp.com
   EXPO_PUBLIC_FIREBASE_PROJECT_ID=shiftmarketplace-7a085
   EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=shiftmarketplace-7a085.firebasestorage.app
   EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=1099072336156
   EXPO_PUBLIC_FIREBASE_APP_ID=1:1099072336156:web:545a5a58874a0c61860ad9

   EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=REMOVED_STRIPE_PUBLISHABLE_KEY

   EXPO_PUBLIC_USE_EMULATORS=false
   EXPO_PUBLIC_EMULATOR_HOST=10.0.2.2
   ```

2. Install dependencies

   ```
   cd shared
   npm install
   cd ../functions
   npm install
   cd ../app/mobile
   npm install
   ```

3. Build shared types & cloud functions (from repo root)

   ```
   cd ..
   npm run shared:build
   npm run functions:build
   ```

4. Build local development client

   ```
   cd app/mobile
   npx expo run:android
   ```

5. Install APK on emulator/device (should occur automatically if Emulator is running before executing npx expo run:android)

   ```
   adb install <downloaded-apk>
   ```

6. Start Metro bundler
   ```
   npx expo start --dev-client
   ```

App should now load successfully.
