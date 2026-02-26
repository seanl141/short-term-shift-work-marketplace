# Short-Term Shift Work Marketplace

A mobile app (React Native + Expo) for short-term shift work: **workers** browse and apply for shifts; **businesses** post shifts, review applications, accept or reject workers, and pay on completion via Stripe (manual capture + Connect transfers).

## Project Structure

- `app/mobile`: React Native + Expo App
- `functions`: Firebase Cloud Functions (callables + Express for webhooks)
- `shared`: Shared TypeScript types
- `firebase`: Firestore rules and indexes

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

## App Flows (Overview)

### Worker

- **Onboarding**: Choose role “worker”, optionally add **experience summary** and **skills** (comma-separated). Used when applying for shifts.
- **Browse shifts**: Open shifts list; **Apply for shift** creates an application (no direct “take”); already-applied shifts show “Applied”.
- **Calendar**: Shows only *your* accepted shifts per day; card shows title, business, location, start–end time, rate.
- **Receive payouts**: **Set up payment account** opens Stripe Connect onboarding. Status is only “Payment account connected” after Stripe reports `details_submitted`; the setup card is hidden once verified.
- **Recent earnings**: Home shows payouts (shift title, amount, Paid/Pending) from completed shifts.

### Business

- **Onboarding**: Choose role “business”, enter business name, description, address.
- **Your Shifts** (filter tabs: **All** | **Open** | **In-Progress** | **Completed**):
  - **Open Shifts**: Posted shifts with a list of **applications** per shift (worker name, experience, skills). **Accept** or **Reject** each application.
  - **Accept**: Accepts the application, assigns the worker to the shift, rejects other pending applications, creates a Stripe **PaymentIntent** (`capture_method: manual`). If the worker has completed Stripe Connect onboarding, the PaymentIntent is created as a **destination charge** (`transfer_data.destination` = worker’s Connect account), so on capture funds go directly to the worker and no platform balance is required. Returns `clientSecret`; app shows Payment Sheet for the business to confirm. Amount = duration × hourly rate. After confirm, payment is in `requires_capture`.
  - **Shifts In-Progress**: Accepted shifts with start and end time; **Mark as completed** captures the PaymentIntent, marks shift completed, creates a payout record, and (when destination charge was used) marks payout as paid automatically; otherwise (if enabled) transfers from platform to the worker’s Connect account.
  - **Completed Shifts**: List of completed shifts (start–end time, worker name).
- Shifts are shown with **start and end time** everywhere (Your Shifts, Home recent shifts, shift list).

### Stripe Payment Flow

1. **Accept shift**: `acceptApplication` creates a PaymentIntent (manual capture). If `STRIPE_PAYOUTS_ENABLED=true` and the worker has `stripeAccountId`, the PaymentIntent is created with **destination charge** (`transfer_data.destination`), so funds go directly to the worker on capture and the platform does not need available balance. The shift stores `paymentIntentId`, `paymentAmountCents`, and `payoutViaDestination` (true when destination was set). Frontend confirms payment → status `requires_capture`.
2. **Complete shift**: Business taps “Mark as completed” → `completeShift` captures the PaymentIntent, sets shift to completed, creates a payout record. If `payoutViaDestination` was set, the payout is marked paid (Stripe already moved funds at capture). Otherwise, if `STRIPE_PAYOUTS_ENABLED=true` and worker has `stripeAccountId`, a Stripe Transfer is created from the platform balance. The handler is idempotent: if the shift is already completed, it returns success without re-capturing.
3. **Cancel / no-show**: Not implemented (would cancel the PaymentIntent to release the hold).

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
  skills?: string[] | null;           // worker: for applications
  experienceSummary?: string | null; // worker: for applications
  stripeAccountId?: string | null;   // worker: Stripe Connect account for payouts
}
```

Shift and application types:

```ts
interface Shift {
  id: string;
  businessId: string;
  businessName: string;
  title: string;
  description: string;
  location: string;
  hourlyRate: number;
  startTime: string;  // ISO
  endTime: string;    // ISO
  requiredSkills: string[];
  status: ShiftStatus; // "posted" | "accepted" | "in_progress" | "completed" | "cancelled"
  createdAt: string;
  acceptedAt?: string;
  assignedWorkerId?: string;
  assignedWorkerName?: string | null;
  paymentIntentId?: string | null;   // set when business accepts (manual capture)
  paymentAmountCents?: number | null; // duration × hourlyRate for capture/payout
  payoutViaDestination?: boolean | null; // true when PI was created with transfer_data.destination (funds go to worker on capture)
}

type ShiftApplicationStatus = "pending" | "accepted" | "rejected";

interface ShiftApplication {
  id: string;
  shiftId: string;
  businessId: string;
  workerId: string;
  workerName: string;
  skills: string[];
  experienceSummary: string;
  status: ShiftApplicationStatus;
  createdAt: string;
  reviewedAt?: string | null;
}
```

Firestore collections: `users`, `shifts`, `shiftApplications`, `payouts`.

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

### Main Cloud Functions (Callable, region europe-west2)

| Function | Purpose |
|----------|---------|
| `createShift` | Business posts a new shift |
| `getShifts` | List shifts (optional filter: status, limit) |
| `createApplication` | Worker applies for a shift |
| `getApplicationsForBusiness` | Business gets applications for their shifts |
| `getMyApplications` | Worker gets their own applications |
| `acceptApplication` | Business accepts one application (+ creates PaymentIntent, returns clientSecret) |
| `rejectApplication` | Business rejects an application |
| `completeShift` | Business marks shift completed (capture payment, payout to worker; idempotent when already completed) |
| `createConnectOnboardingLink` | Worker gets Stripe Connect onboarding URL |
| `getConnectAccountStatus` | Worker gets Connect account status (details_submitted) |
| `getPayoutsForWorker` | Worker gets their payout history |
| `acceptShift` | (Legacy) Worker directly accepts a shift without application flow |
| `geocode` | Geocoding helper |

### Deploying Cloud Functions

From the **project root** (where `firebase.json` lives):

- Deploy **all** functions (after building shared and functions):
  ```bash
  npm run shared:build && npm run functions:build && firebase deploy --only functions
  ```
- Deploy **only** `acceptApplication` and `completeShift` (e.g. after payment-flow changes):
  ```bash
  npm run shared:build && npm run functions:build && firebase deploy --only functions:acceptApplication,functions:completeShift
  ```

`shared` must be built first because `functions` depend on it.

### Testing the payment flow (Accept → Complete)

1. **Worker**: Log in as a worker, complete **Stripe Connect onboarding** (Set up payment account) so the worker has a Connect account.
2. **Worker**: Apply for a shift posted by a business.
3. **Business**: In **Your Shifts** → Open, select the shift, **Accept** the worker’s application and complete payment in the Payment Sheet (e.g. test card `4242 4242 4242 4242`).
4. **Business**: In **Your Shifts** → In-Progress, tap **Mark as completed** for that shift.
5. **Expected**: Success message; shift moves to Completed. If the worker had Connect and `STRIPE_PAYOUTS_ENABLED=true`, the payout used a destination charge (no platform balance required). Check Stripe Dashboard (Payments and Connect → Transfers) to confirm.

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

## Full build (shared + functions + mobile)

From the project root:

```bash
npm run build
```

This runs `shared:build`, `functions:build`, and `mobile:build` (Expo export for Android, iOS, and web). The **web** build uses a stub for `@stripe/stripe-react-native` (see `app/mobile/stripe-web-stub.js` and `metro.config.js`), so the app can export for web; payment flows require the native app.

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

### Create Shift (Callable)

Input (Body):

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

### Get Shifts (Callable)

- **getShifts**: Retrieves shifts (optional `status`, `limit`). Used for open shifts, business’s shifts, calendar, etc.

### Application & Accept Flow (Callable)

- **createApplication** (worker): Submits an application for a shift; uses worker profile (name, skills, experienceSummary). Callable: `createApplication({ shiftId })`.
- **getApplicationsForBusiness**: Returns all applications for the current user’s (business) shifts. Callable: `getApplicationsForBusiness()`.
- **getMyApplications** (worker): Returns current user’s applications. Callable: `getMyApplications()`.
- **acceptApplication** (business): Accepts one application (assigns worker to shift, rejects other pending applications), creates a Stripe PaymentIntent (`capture_method: manual`). If `STRIPE_PAYOUTS_ENABLED=true` and the worker has `stripeAccountId`, the PaymentIntent is created with **destination charge** (`transfer_data.destination`) so funds go to the worker on capture. Stores `paymentIntentId`, `paymentAmountCents`, and `payoutViaDestination` on the shift; returns `clientSecret` for the app to confirm payment. Callable: `acceptApplication({ applicationId })`.
- **rejectApplication** (business): Sets application status to `rejected`. Callable: `rejectApplication({ applicationId })`.
- **completeShift** (business): Captures the shift’s PaymentIntent, sets shift status to `completed`, creates a payout record. If `payoutViaDestination` was set, marks payout as paid (destination charge); otherwise (if `STRIPE_PAYOUTS_ENABLED` and worker has `stripeAccountId`) creates a Stripe Transfer to the worker. Idempotent when shift is already completed. Callable: `completeShift({ shiftId })`.

### Connect & Payouts (Callable)

- **createConnectOnboardingLink** (worker): Creates or reuses a Stripe Connect Express account, saves `stripeAccountId` on the user, returns an Account Link URL for onboarding. Uses `CONNECT_RETURN_URL` and `CONNECT_REFRESH_URL` from env.
- **getConnectAccountStatus** (worker): Returns `{ hasAccount, detailsSubmitted }` by retrieving the Connect account from Stripe; only `details_submitted === true` means the worker can receive transfers.
- **getPayoutsForWorker** (worker): Returns payout records for the current user (shift title, amount, status, etc.).

### Accept Shift (Legacy / Direct)

- **acceptShift**: Direct accept without application flow (worker takes shift immediately). Still available for compatibility. Callable: `acceptShift({ shiftId })`.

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

