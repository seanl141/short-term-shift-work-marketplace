# Short-Term Shift Work Marketplace

## Project Structure

- `app/mobile`: React Native + Expo App
- `functions`: Firebase Cloud Functions
- `shared`: Shared TypeScript types/utils
- `firebase`: Firebase rules and indexes

## Prerequisites

Make sure you have:

- Node.js (LTS recommended)
- Android Studio installed (Android 15 & Android SDK 35)
- Android Emulator created & running (Pixel 9 recommended)
- Expo account
- Access to the Expo organisation (group10-tcd-gdp)

## Setup & Installation

1. Install required CLIs (run from anywhere)

   These are **global tools**, so you can install them from **any directory**.

   Install Firebase CLI

   ```
   npm install -g firebase-tools
   ```

   Install EAS CLI

   ```
   npm install -g eas-cli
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

4. Start Firebase emulators (required for backend)

   ```
   npm run emulators:start
   ```

5. Login to Expo

   ```
   cd app/mobile
   eas login
   ```

6. Build development client

   ```
   eas build --platform android --profile development
   ```

7. Install APK on emulator/device

   ```
   adb install <downloaded-apk>
   ```

8. Start Metro bundler
   ```
   npx expo start --dev-client
   ```

App should now load successfully.

## Environment File Formats (Current)

### `app/mobile/.env`

```env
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

### `functions/.env`

```env
STRIPE_SECRET_KEY=sk_test_replace_me
STRIPE_PAYOUTS_ENABLED=true

# Connect onboarding (workers receive real payouts):
CONNECT_RETURN_URL=https://your-domain.com/connect-return
CONNECT_REFRESH_URL=https://your-domain.com/connect-refresh

# Optional legacy webhook setting:
STRIPE_WEBHOOK_SECRET=whsec_...

# Optional geocoding configuration (for `geocode`):
NOMINATIM_USER_AGENT=short-term-shift-work-marketplace (you@example.com)
NOMINATIM_EMAIL=you@example.com
```

Notes:

- `STRIPE_SECRET_KEY` is required for Stripe callables.
- `STRIPE_PAYOUTS_ENABLED=true` enables real Stripe Connect transfers to workers when a shift is completed; workers must complete Connect onboarding in the app first.
- `CONNECT_RETURN_URL` / `CONNECT_REFRESH_URL`: URLs Stripe redirects to after Connect onboarding; use a page that tells the user to return to the app, or a deep link.
- `STRIPE_WEBHOOK_SECRET` is optional and only needed for legacy webhook flows.
- For geocoding, set `NOMINATIM_USER_AGENT` or `NOMINATIM_EMAIL`.

## Shared Type Format Updates

Source of truth: `shared/src/types/user.ts` and `shared/src/types/shift.ts`.

Current user profile shape:

```ts
type UserRole = "worker" | "business";

interface UserLocation {
  latitude: number;
  longitude: number;
}

interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
  role?: UserRole | null;
  location?: UserLocation | null;
  businessName?: string | null;
  businessDescription?: string | null;
  businessAddress?: string | null;
}
```

Current shift shape additions:

```ts
interface Shift {
  // ...
  assignedWorkerId?: string;
  assignedWorkerName?: string | null;
}
```

Current create shift payload:

```ts
interface CreateShiftInput {
  title: string;
  description: string;
  location: string;
  hourlyRate: number;
  startTime: string; // ISO string
  endTime: string; // ISO string
  requiredSkills: string[];
}
```

## Daily Development Flow

Once the development build is installed:

1. Start Firebase emulators (repo root)

   ```
   npm run emulators:start
   ```

2. Start mobile app (repo root)
   ```
   npm run mobile:start
   ```
   Or manually:
   ```
   cd app/mobile
   npx expo start --dev-client
   ```

- Hot reload enabled
- No rebuild required for normal code changes

## When to Rebuild

Rebuild required if:

- Adding/removing a native dependency (e.g. Stripe, Camera, Location, Maps)
- Changing `app.json` plugins
- Expo SDK upgrade
- Android native configuration changes

To rebuild use:

```
cd app/mobile
eas build --platform android --profile development
```

Do not use the following commands, as they will alter the `projectId` and cause synchronisation errors:

```
eas init
eas configure
```

## More Docs


```
{
    "data": {
        "title": "Software Engineer",
        "description": "Position",
        "location": "Dublin, IRL",
        "hourlyRate": 25,
        "startTime": "2026-02-20T11:00:00.000Z",
        "endTime": "2026-02-20T17:00:00.000Z",
        "requiredSkills": ["Programming", "Problem Solving", "Collaboration"]
    }
}
```

Output (Response):

```
{
    "result": {
        "shift": {
            "id": "NFE30fqGB67D8ghAPyED",
            "businessId": "test-123",
            "businessName": "Test Business",
            "title": "Software Engineer",
            "description": "Position",
            "location": "Dublin, IRL",
            "hourlyRate": 25,
            "startTime": "2026-02-20T11:00:00.000Z",
            "endTime": "2026-02-20T17:00:00.000Z",
            "requiredSkills": ["Programming", "Problem Solving", "Collaboration"],
            "status": "posted",
            "createdAt": "2026-02-03T15:39:34.375Z"
        },
        "success": true
    }
}
```

### Accept Shift

- User can accept a chosen shift from the firestore database collection.
- Adds `assignedWorkerId`, `assignedWorkerName`, an `acceptedAt` timestamp, and changes status of shift to 'accepted'.
- Uses a simple lock mechanism to ensure the action is atomic (no two shifts can be accepted at same time).

Endpoint: **POST** `http://localhost:5001/shiftmarketplace-7a085/europe-west2/acceptShift`

### Example

Input (Body):

```
{
  "data": {
    "shiftId": "cpHHrZsEXV2xJcdAJ1N6"
  }
}
```

Output (Response):

```
{
    "result": {
        "success": true,
        "message": "Shift accepted",
        "shiftId": "cpHHrZsEXV2xJcdAJ1N6"
    }
}
```

### Get Shifts

- Retrieves shifts from the firestore database.
- Simple queries for now (limit, status).

Endpoint: **POST** `http://localhost:5001/shiftmarketplace-7a085/europe-west2/getShifts`

### Example

Input (Body):

```
{
  "data": {
    "status": "posted",
    "limit": 5
  }
}
```

Output (Response):

```
{
    "result": {
        "shifts": [
            {
                "id": "irrZdFiRnbPyG5mNmThS",
                "businessId": "test-123",
                "businessName": "Test Business",
                "title": "Product Manager",
                "description": "Exciting opportunity",
                "location": "Cork, IRL",
                "hourlyRate": 20,
                "startTime": "2026-02-20T12:00:00.000Z",
                "endTime": "2026-02-20T17:00:00.000Z",
                "requiredSkills": ["Problem Solving", "Collaboration", "Creativity", "Design Experience"],
                "status": "posted",
                "createdAt": "2026-02-03T16:21:15.139Z"
            },
            {
                "id": "cpHHrZsEXV2xJcdAJ1N6",
                "businessId": "test-123",
                "businessName": "Test Business",
                "title": "Software Engineer",
                "description": "Position",
                "location": "Dublin, IRL",
                "hourlyRate": 25,
                "startTime": "2026-02-20T11:00:00.000Z",
                "endTime": "2026-02-20T17:00:00.000Z",
                "requiredSkills": ["Programming", "Problem Solving", "Collaboration"],
                "status": "posted",
                "createdAt": "2026-02-03T16:20:15.433Z"
            }
        ]
    }
}
```

---

## Stripe Payments (HTTP API via Express)

> Note: This project currently supports **two styles** of Cloud Functions:
>
> - **Callable functions** (`onCall`) - used for most core app functions (e.g., shifts).
> - **HTTP API (Express)** - used for Stripe integration, because Stripe webhooks require access to the **raw request body** for signature verification.

### Endpoints (Local Emulator)

Base URL (from Functions emulator output):

- `http://127.0.0.1:5001/<projectId>/us-central1/api`

Stripe routes:

- **POST** `/payments/create-intent`
  Creates a Stripe `PaymentIntent` and returns a `clientSecret`.
- **POST** `/webhooks/stripe`
  Stripe webhook endpoint (signature verified). Updates `payments/{paymentIntentId}` status in Firestore.

---

## Local Setup (Stripe + Emulators)

### 1) Install dependencies

From the `functions` folder:

```bash
cd functions
npm install
```

### 2) Environment variables

Create a local env file:

`functions/.env`

```env
STRIPE_SECRET_KEY=sk_test_replace_me
STRIPE_PAYOUTS_ENABLED=false

# Optional legacy webhook setting:
STRIPE_WEBHOOK_SECRET=whsec_...

# Optional geocoding configuration:
NOMINATIM_USER_AGENT=short-term-shift-work-marketplace (you@example.com)
NOMINATIM_EMAIL=you@example.com
```

- `STRIPE_SECRET_KEY`: Stripe test secret key
- `STRIPE_PAYOUTS_ENABLED`: `false` for mock payouts, `true` for Stripe transfer path
- `STRIPE_WEBHOOK_SECRET`: optional, only for legacy webhook flows
- `NOMINATIM_USER_AGENT` / `NOMINATIM_EMAIL`: optional settings for `geocode`

> Warning: Do not commit `.env`.

---

## Run Emulators (with persistent data)

From the project root:

```bash
firebase emulators:start --only functions,firestore --import=./emulator-data --export-on-exit=./emulator-data
```

Emulator UI:

- `http://127.0.0.1:4000/`

This keeps Firestore data between restarts (recommended for testing webhook flows).

---

## Testing Payments Locally

### A) Health check

```bash
curl "http://127.0.0.1:5001/<projectId>/us-central1/api/health"
```

Expected:

```json
{ "status": "ok" }
```

### B) Create a PaymentIntent

```bash
curl -X POST \
  "http://127.0.0.1:5001/<projectId>/us-central1/api/payments/create-intent" \
  -H "Content-Type: application/json" \
  -d '{"amountCents":500,"shiftId":"testShift001"}'
```

Expected response contains:

- `clientSecret`
- `paymentIntentId` (`pi_...`)

You should also see a Firestore document created:

- Collection: `payments`
- Doc ID: `pi_...`
- Fields include: `amountCents`, `shiftId`, `status`, `createdAt`, `updatedAt`

---

## Testing Webhooks Locally (Stripe CLI)

### 1) Start forwarding Stripe events to the emulator

In a new terminal:

```bash
stripe login
stripe listen --forward-to "http://127.0.0.1:5001/<projectId>/us-central1/api/webhooks/stripe"
```

The CLI will print a webhook secret like:

- `whsec_...`

Copy it into:
`functions/.env` -> `STRIPE_WEBHOOK_SECRET=whsec_...`

Then **restart the emulators** so `.env` is reloaded.

### 2) Trigger a test event

```bash
stripe trigger payment_intent.succeeded
```

Success indicators:

- Functions emulator logs show the webhook was hit and event type was received
- Firestore `payments` documents are created/updated with `status` and `updatedAt`

> Note: `stripe trigger` usually creates a new `PaymentIntent`, so you will often see a **new** `pi_...` document in Firestore.

---

### Replace `<projectId>`

You can find the project ID in `.firebaserc` (e.g., `shiftmarketplace-7a085`).

