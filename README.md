# Short-Term Shift Work Marketplace

A Mobile Application for Short-Term Shift Work:

- Workers browse and apply for shifts - filtering, location-based approximation, in-app chat messaging, google calendar integration.
- Businesses post shifts, review applications, accept or reject workers, and pay on job completion via Stripe Connect.
- Rating system: Businesses can rate workers (1–5 stars, optional comment) after a shift is completed.

## Demo of Live Mobile App (Video)

- [YouTube Video - Release 1](https://youtu.be/UamyJbFtAfk?si=nfhupIkN9Cn9uMx7) demonstrating the main features of our mobile app.
- YouTube Video - Release 2 demonstrating the main features of our mobile app.

## Table of Contents

| Section                  | Link                          |
| ------------------------ | ----------------------------- |
| Prerequisites            | [Go](#prerequisites)          |
| Use of Scrum (Agile)     | [Go](#use-of-scrum-framework) |
| Setup & Installation     | [Go](#setup-and-installation) |
| Manual Setup (No script) | [Go](#manual-setup)           |
| Environment Variables    | [Go](#environment-variables)  |
| App Flows                | [Go](#app-flows)              |
| Shared Types             | [Go](#shared-types)           |
| Cloud Functions          | [Go](#cloud-functions)        |
| More Docs                | [Go](#more-docs)              |

## Use of Scrum Framework

- Our adoption of the Scrum framework is documented through our [**Team Kanban Board**](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/boards) within this GitLab project.
- User stories are broken down into product backlog items, which are then split into individual tasks and moved across the board as they progress through development.
- Each [**issue**](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/issues?sort=created_date&state=closed&first_page_size=20) includes acceptance criteria to clearly define when a task is considered complete. We also use GitLab [**labels**](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/labels), issue weights, time tracking, and health status indicators to monitor progress and ensure tasks are delivered on schedule.
- The project is organised into four sprints, each represented as a [**Milestone**](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/milestones) in GitLab.
- Meeting notes and standup outcomes are recorded throughout each sprint. Full details of our Agile process including sprint planning, retrospectives, product backlog refinement, and sprint reviews can be found in our [**Wiki**](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/wikis/home).

| GitLab Agile Feature               | Link                                                                                                                                   |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Issue Board (Team Kanban Board)    | [Open](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/boards)                                                   |
| Issues (Open/Closed)               | [Open](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/issues?sort=created_date&state=closed&first_page_size=20) |
| Wiki (Documents our agile process) | [Open](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/wikis/home)                                               |
| Sprints (Milestones)               | [Open](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/milestones?sort=due_date_desc&state=all)                  |
| Labels (Categorised)               | [Open](https://gitlab.scss.tcd.ie/jzhao5/short-term-shift-work-marketplace/-/labels)                                                   |

## Project Structure

- `app/mobile`: React Native + Expo App (Frontend)
- `functions`: Firebase Cloud Functions (Backend - Deployed to Firebase)
- `shared`: Shared TypeScript types
- `firebase`: Firestore rules and indexes

## Prerequisites

Make sure you have the following installed, before building the app from source:

- [Node.js](https://nodejs.org/en) (LTS recommended)
- [Java 17+](https://www.java.com/en/download/manual.jsp)
- [Android Studio](https://developer.android.com/studio) installed (Android 15 & Android SDK 35)
- [Android Emulator](https://docs.expo.dev/get-started/set-up-your-environment/?platform=android&device=simulated&mode=development-build&buildEnv=local) created & running (Pixel 9 recommended)
- Gradle (comes with Android)

## Setup and Installation

- Our cloud functions are all deployed to Firebase, so no extra setup has to be completed for the backend to work.
- The app connects to the live Firebase backend automatically, when launched in an emulator.

## Quick Start (Recommended)

### Option A: Install pre-built APK

If you want to run the app without building from source:

1. Download the latest APK from `app/mobile/apk/app-debug.apk`.
2. Install on an Android emulator or device:

   ```
   adb install app-release.apk
   ```

   Or, simply drag and drop the APK file onto your emulator.

App should now open and load successfully.

### Option B: Build from source

1. Run the setup script:

   **Windows:**

   ```
   ./setup.bat # If using Powershell
   setup.bat # If using Command Prompt
   ```

   **MacOS/Linux:**

   ```
   chmod +x setup.sh
   ./setup.sh
   ```

   This installs all dependencies, creates & populates the `.env` file, and builds shared types & cloud functions.

2. Build and run local development client on Android emulator:

   ```
   cd app/mobile
   npx expo run:android
   ```

   The app should launch automatically if the emulator is running before executing `npx expo run:android`.
   If the app does not launch, proceed to Step 3.

3. Start the Metro bundler:

   ```
   npx expo start --dev-client
   ```

4. Press on key `a` to select option: `Open Android`.

App should now open and load successfully on your emulator.

## Manual Setup

1. Populate `app/mobile/.env` by copying the environment variables from the `.env.example` template:

   **Windows:**

   ```
   copy app\mobile\.env.example app\mobile\.env
   ```

   **MacOS/Linux:**

   ```
   cp app/mobile/.env.example app/mobile/.env
   ```

2. Install dependencies:

   ```
   cd shared
   npm install
   cd ../functions
   npm install
   cd ../app/mobile
   npm install
   ```

3. Build shared types & cloud functions (from repo root):

   ```
   cd ../..
   npm run shared:build
   npm run functions:build
   ```

4. Build local development client

   ```
   cd app/mobile
   npx expo run:android
   ```

5. Install APK on emulator/device (should occur automatically if the emulator is running before executing `npx expo run:android`)

   ```
    adb install <downloaded-apk>
   ```

   If the app does not launch automatically, proceed to Step 6.

6. Start the Metro bundler:

   ```
    npx expo start --dev-client
   ```

7. Press on key `a` to select option: `Open Android`.

App should now open and load successfully on your emulator.

## Environment Variables

### `app/mobile/.env`

```env
EXPO_PUBLIC_FIREBASE_API_KEY=REMOVED_FIREBASE_KEY
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=shiftmarketplace-7a085.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=shiftmarketplace-7a085
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=shiftmarketplace-7a085.firebasestorage.app
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=1099072336156
EXPO_PUBLIC_FIREBASE_APP_ID=1:1099072336156:web:545a5a58874a0c61860ad9

EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=REMOVED_STRIPE_PUBLISHABLE_KEY

EXPO_PUBLIC_USE_EMULATORS=false
EXPO_PUBLIC_EMULATOR_HOST=10.0.2.2

EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=REMOVED_GOOGLE_MAPS_KEY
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
#NOMINATIM_USER_AGENT=short-term-shift-work-marketplace (sebastianbury00@gmail.com)
#NOMINATIM_EMAIL=sebastianbury00@gmail.com

# Google Calendar credentials for calendar integration:
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=https://

# Google Maps API key for geocoding and map features:
GOOGLE_GEOCODING_API_KEY=...

# Digital identity verification service credentials:
DIDIT_API_KEY=...
DIDIT_WEBHOOK_SECRET=...
DIDIT_WORKFLOW_ID=...
DIDIT_BASE_URL=https://verification.didit.me
DIDIT_CALLBACK_URL=https://example.com/verification-complete
```

**Note:** You are not required to create a `functions/.env file` as the backend is fully deployed on Firebase.

Legacy Notes:

- `STRIPE_SECRET_KEY` is required for Stripe callables.
- `STRIPE_PAYOUTS_ENABLED=true` enables real Stripe Connect transfers to workers when a shift is completed; workers must complete Connect onboarding in the app first.
- `CONNECT_RETURN_URL` / `CONNECT_REFRESH_URL`: URLs Stripe redirects to after Connect onboarding; use a page that tells the user to return to the app, or a deep link.
- `STRIPE_WEBHOOK_SECRET` is optional and only needed for legacy webhook flows.
- For geocoding, set `NOMINATIM_USER_AGENT` or `NOMINATIM_EMAIL`.

## App Flows

### Worker CV And Skill Suggestions

- Workers are now strongly prompted to upload a CV during onboarding and can replace it later from the worker profile screen.
- The worker UI no longer uses comma-separated skill text. Skills are selected through searchable chips, and custom skills can only be added when they are not already in the predefined list.
- After upload, the app calls `processWorkerCv`, stores CV metadata on the worker profile, parses PDFs for text, and preselects any detected skills so the worker can review them before saving.
- PDF CVs are the primary supported parsing path. Image CV uploads are accepted and stored, but OCR is not implemented yet.

### Worker

- **Onboarding**: Choose role “worker”, optionally add **experience summary** and **skills** (comma-separated). Used when applying for shifts.
- **Browse shifts**: Open shifts list; **Apply for shift** creates an application (no direct “take”); already-applied shifts show “Applied”.
- **Calendar**: Shows only _your_ accepted shifts per day; card shows title, business, location, start–end time, rate.
- **Receive payouts**: **Set up payment account** opens Stripe Connect onboarding. Status is only “Payment account connected” after Stripe reports `details_submitted`; the setup card is hidden once verified.
- **Recent earnings**: Home shows payouts (shift title, amount, Paid/Pending) from completed shifts.

### Business

- **Onboarding**: Choose role “business”, enter business name, description, address.
- **Your Shifts** (filter tabs: **All** | **Open** | **In-Progress** | **Completed**):
  - **Open Shifts**: Posted shifts with a list of **applications** per shift (worker name, experience, skills). **Accept** or **Reject** each application.
  - **Accept**: Accepts the application, assigns the worker to the shift, rejects other pending applications, creates a Stripe **PaymentIntent** (`capture_method: manual`). If the worker has completed Stripe Connect onboarding, the PaymentIntent is created as a **destination charge** (`transfer_data.destination` = worker’s Connect account), so on capture funds go directly to the worker and no platform balance is required. Returns `clientSecret`; app shows Payment Sheet for the business to confirm. Amount = duration × hourly rate. After confirm, payment is in `requires_capture`.
  - **Shifts In-Progress**: Accepted shifts with start and end time; **Mark as completed** captures the PaymentIntent, marks shift completed, creates a payout record, and (when destination charge was used) marks payout as paid automatically; otherwise (if enabled) transfers from platform to the worker’s Connect account.
  - **Completed Shifts**: List of completed shifts (start–end time, worker name). For each completed shift, the business can **Rate worker** (1–5 stars + optional comment) if not yet rated; already-rated shifts show “Rated X/5” and the comment.
- Shifts are shown with **start and end time** everywhere (Your Shifts, Home recent shifts, shift list).

### Stripe Payment Flow

1. **Accept shift**: `acceptApplication` creates a PaymentIntent (manual capture). If `STRIPE_PAYOUTS_ENABLED=true` and the worker has `stripeAccountId`, the PaymentIntent is created with **destination charge** (`transfer_data.destination`), so funds go directly to the worker on capture and the platform does not need available balance. The shift stores `paymentIntentId`, `paymentAmountCents`, and `payoutViaDestination` (true when destination was set). Frontend confirms payment → status `requires_capture`.
2. **Complete shift**: Business taps “Mark as completed” → `completeShift` captures the PaymentIntent, sets shift to completed, creates a payout record. If `payoutViaDestination` was set, the payout is marked paid (Stripe already moved funds at capture). Otherwise, if `STRIPE_PAYOUTS_ENABLED=true` and worker has `stripeAccountId`, a Stripe Transfer is created from the platform balance. The handler is idempotent: if the shift is already completed, it returns success without re-capturing.
3. **Cancel / no-show**: Not implemented (would cancel the PaymentIntent to release the hold).

## Shared Types

Additional worker profile fields now include:

- `parsedSkills`: skills detected from the uploaded CV before final user review
- `cvFileName`, `cvContentType`, `cvSizeBytes`: stored file metadata
- `cvPath`, `cvUrl`: Firebase Storage location details for the uploaded CV
- `cvUploadedAt`, `cvProcessedAt`: upload and parse timestamps
- `cvParsingStatus`, `cvParsingError`: parsing lifecycle state and any parse failure details

Source of truth: `shared/src/types/user.ts`, `shared/src/types/shift.ts`, and `shared/src/types/rating.ts`.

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
  skills?: string[] | null; // worker: for applications
  experienceSummary?: string | null; // worker: for applications
  stripeAccountId?: string | null; // worker: Stripe Connect account for payouts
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
  startTime: string; // ISO
  endTime: string; // ISO
  requiredSkills: string[];
  status: ShiftStatus; // "posted" | "accepted" | "in_progress" | "completed" | "cancelled"
  createdAt: string;
  acceptedAt?: string;
  assignedWorkerId?: string;
  assignedWorkerName?: string | null;
  paymentIntentId?: string | null; // set when business accepts (manual capture)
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

Rating types (business rates worker after completed shift):

```ts
interface ShiftRating {
  id: string;
  shiftId: string;
  businessId: string;
  workerId: string;
  rating: number; // 1–5
  comment?: string | null;
  createdAt: string;
}

interface RateWorkerForShiftInput {
  shiftId: string;
  rating: number; // 1–5
  comment?: string | null;
}
```

Firestore collections: `users`, `shifts`, `shiftApplications`, `payouts`, `ratings`.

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

### Cloud Functions

| Function                      | Purpose                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------- |
| `createShift`                 | Business posts a new shift                                                       |
| `getShifts`                   | List shifts (optional filter: status, limit)                                     |
| `createApplication`           | Worker applies for a shift                                                       |
| `getApplicationsForBusiness`  | Business gets applications for their shifts                                      |
| `getMyApplications`           | Worker gets their own applications                                               |
| `acceptApplication`           | Business accepts one application (+ creates PaymentIntent, returns clientSecret) |
| `rejectApplication`           | Business rejects an application                                                  |
| `completeShift`               | Business marks shift completed (capture payment, payout to worker)               |
| `rateWorkerForShift`          | Business rates a worker for a completed shift (1–5 stars, optional comment)      |
| `getRatingsForShifts`         | Business gets ratings for given shift IDs (to show “already rated” in dashboard) |
| `createConnectOnboardingLink` | Worker gets Stripe Connect onboarding URL                                        |
| `getConnectAccountStatus`     | Worker gets Connect account status (details_submitted)                           |
| `getPayoutsForWorker`         | Worker gets their payout history                                                 |
| `acceptShift`                 | (Legacy) Worker directly accepts a shift without application flow                |
| `geocode`                     | Geocoding helper                                                                 |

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

## CV Upload Implementation Notes

- Mobile dependency added: `expo-document-picker`
- Functions dependency added: `pdf-parse`
- CV files are stored at `worker-cvs/{uid}/latest-cv` in Firebase Storage.
- Storage rules only allow the authenticated worker to read or replace their own CV file and restrict uploads to supported formats up to 8 MB.
- Skill extraction uses keyword matching against the shared worker skill catalog in `shared/src/workerSkills.ts`.
- Limitation: image CV files are saved successfully, but automatic OCR for images is not implemented yet, so PDF parsing provides the best results today.

### Get Shifts (Callable)

- **getShifts**: Retrieves shifts (optional `status`, `limit`). Used for open shifts, business’s shifts, calendar, etc.

### Application & Accept Flow (Callable)

- **createApplication** (worker): Submits an application for a shift; uses worker profile (name, skills, experienceSummary). Callable: `createApplication({ shiftId })`.
- **getApplicationsForBusiness**: Returns all applications for the current user’s (business) shifts. Callable: `getApplicationsForBusiness()`.
- **getMyApplications** (worker): Returns current user’s applications. Callable: `getMyApplications()`.
- **acceptApplication** (business): Accepts one application (assigns worker to shift, rejects other pending applications), creates a Stripe PaymentIntent (`capture_method: manual`). If `STRIPE_PAYOUTS_ENABLED=true` and the worker has `stripeAccountId`, the PaymentIntent is created with **destination charge** (`transfer_data.destination`) so funds go to the worker on capture. Stores `paymentIntentId`, `paymentAmountCents`, and `payoutViaDestination` on the shift; returns `clientSecret` for the app to confirm payment. Callable: `acceptApplication({ applicationId })`.
- **rejectApplication** (business): Sets application status to `rejected`. Callable: `rejectApplication({ applicationId })`.
- **completeShift** (business): Captures the shift’s PaymentIntent, sets shift status to `completed`, creates a payout record. If `payoutViaDestination` was set, marks payout as paid (destination charge); otherwise (if `STRIPE_PAYOUTS_ENABLED` and worker has `stripeAccountId`) creates a Stripe Transfer to the worker. Idempotent when shift is already completed. Callable: `completeShift({ shiftId })`.

### Rating System (Callable)

- **rateWorkerForShift** (business): Rates the worker for a completed shift. Caller must own the shift; shift must be `completed` with an assigned worker. One rating per shift (duplicate ratings rejected). Input: `{ shiftId, rating, comment? }` where `rating` is 1–5; `comment` is optional (trimmed, max 500 chars). Writes to Firestore collection `ratings`. Callable: `rateWorkerForShift({ shiftId, rating, comment? })`.
- **getRatingsForShifts** (business): Returns ratings for the given shift IDs that belong to the current user’s business. Used by the Business Dashboard to show “Rated X/5” or “Rate worker” per completed shift. Callable: `getRatingsForShifts({ shiftIds: string[] })`.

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
