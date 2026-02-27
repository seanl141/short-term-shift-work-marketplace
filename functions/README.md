# Firebase Cloud Functions

Most Firebase Cloud Functions in this project use `onCall()`.
One function (`geocode`) is HTTP-triggered with `onRequest()`.

## onCall Functions

- Always receive a JSON payload
- Wrap the input in `{ data: ... }`
- Return `{ result: ... }`

Under the hood, Firebase treats them as POST-only RPC calls.

## Environment Variables (`functions/.env`)

Current format:

```env
STRIPE_SECRET_KEY=sk_test_replace_me
STRIPE_PAYOUTS_ENABLED=true

# Stripe Connect (worker payouts): URLs Stripe redirects to after onboarding
CONNECT_RETURN_URL=https://your-domain.com/connect-return
CONNECT_REFRESH_URL=https://your-domain.com/connect-refresh

# Optional legacy webhook setting (only if using HTTP webhook flows):
STRIPE_WEBHOOK_SECRET=whsec_...

# Optional geocoding settings:
NOMINATIM_USER_AGENT=short-term-shift-work-marketplace (you@example.com)
NOMINATIM_EMAIL=you@example.com
```

Notes:

- `STRIPE_SECRET_KEY` is required for Stripe callables.
- `STRIPE_PAYOUTS_ENABLED=true` enables real transfers to workers when a shift is completed (via `completeShift`); workers must complete Connect onboarding first.
- `CONNECT_RETURN_URL` / `CONNECT_REFRESH_URL` are used by `createConnectOnboardingLink` for Stripe Account Links.
- `STRIPE_WEBHOOK_SECRET` is optional and only needed for legacy webhook handlers.
- Keep `functions/.env` out of source control.

## Firebase CLI & Emulator Setup (Local Development)

1. Install Firebase CLI globally
   ```
   npm install -g firebase-tools
   ```

2. Log in to Firebase
   ```
   firebase login
   ```

3. Install dependencies
   ```
   cd functions
   npm install
   ```

4. Build Cloud Functions (TypeScript -> JS)
   ```
   npm run build
   ```

5. Start Firebase emulators (from project root)
   ```
   cd ..
   npm run emulators:start
   ```

6. Test callable functions locally
   ```
   Firebase Emulator UI: http://localhost:4000
   Postman / CURL using POST + { "data": { ... } }
   ```

## Functions Overview

Callables (region `europe-west2`) used by the app:

- **Shifts**: `createShift`, `getShifts`, `getCalendarShifts`
- **Applications** (worker applies, business accepts/rejects): `createApplication`, `getApplicationsForBusiness`, `getMyApplications`, `acceptApplication`, `rejectApplication`
- **Completion & payment**: `completeShift` (captures PaymentIntent, creates payout, optionally transfers to worker)
- **Connect & payouts**: `createConnectOnboardingLink`, `getConnectAccountStatus`, `getPayoutsForWorker`
- **Legacy**: `acceptShift` (direct worker accept without application flow)
- **Other**: `geocode`, `createPaymentIntent`

The main business flow is: business sees applications on open shifts → **acceptApplication** (assigns worker, creates PaymentIntent with `capture_method: manual`, returns `clientSecret`) → app confirms payment → later **completeShift** (captures payment, pays worker via Connect if enabled).

---

## Functions (Detail)

### Create Shift

- Creates a shift with input (body) and adds it to Firestore.

Endpoint: **POST** `http://localhost:5001/shiftmarketplace-7a085/europe-west2/createShift`

Example input:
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

Example response:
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

### Application Flow (Primary Path)

Workers **apply** for shifts; businesses **accept** or **reject** applications. Accept creates a Stripe PaymentIntent (manual capture) and returns `clientSecret` for the app to confirm payment.

- **createApplication** – Worker applies for a shift. Input: `{ shiftId }`. Uses worker profile (name, skills, experienceSummary). Writes to `shiftApplications`.
- **getApplicationsForBusiness** – Returns all applications for the current user’s (business) shifts.
- **getMyApplications** – Returns the current user’s (worker) applications.
- **acceptApplication** – Business accepts one application: assigns worker to shift, rejects other pending applications for that shift, creates PaymentIntent (`capture_method: manual`, amount = duration × hourly rate), stores `paymentIntentId` and `paymentAmountCents` on the shift, returns `clientSecret` (and `paymentIntentId`, `amountCents`). App then presents Stripe Payment Sheet to confirm.
- **rejectApplication** – Business rejects an application. Input: `{ applicationId }`.
- **completeShift** – Business marks shift completed: captures the PaymentIntent, sets shift status to `completed`, creates a payout record, and (if `STRIPE_PAYOUTS_ENABLED=true` and worker has `stripeAccountId`) transfers to the worker’s Connect account. Input: `{ shiftId }`.

### Connect & Payouts

- **createConnectOnboardingLink** – Creates or reuses a Stripe Connect Express account for the current user, saves `stripeAccountId` on the user doc, returns an Account Link URL for onboarding.
- **getConnectAccountStatus** – Returns `{ hasAccount, detailsSubmitted }` by retrieving the Connect account from Stripe. Only `details_submitted === true` means the account can receive transfers.
- **getPayoutsForWorker** – Returns payout records for the current user (worker).

### Accept Shift (Legacy)

- Direct accept without application flow: sets `assignedWorkerId`, `assignedWorkerName`, `acceptedAt`, status `accepted`. Still available. Input: `{ shiftId }`.

### Get Shifts

- Retrieves shifts from Firestore.
- Supports basic queries (limit, status).

Endpoint: **POST** `http://localhost:5001/shiftmarketplace-7a085/europe-west2/getShifts`

Example input:
```
{
  "data": {
    "status": "posted",
    "limit": 5
  }
}
```

Example response:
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



## Stripe (Payments & Settlement)

Stripe keys and Connect URLs are loaded from `functions/.env`.

### In-app payment flow (accept → complete)

1. **Accept**: When a business accepts a worker’s application, `acceptApplication` creates a Stripe PaymentIntent with `capture_method: manual` (amount = shift duration × hourly rate). If `STRIPE_PAYOUTS_ENABLED=true` and the worker has completed Connect onboarding (`stripeAccountId`), the PaymentIntent is created with **destination charge** (`transfer_data.destination` = worker’s Connect account) so that on capture the funds go directly to the worker—no platform balance needed. The shift stores `paymentIntentId`, `paymentAmountCents`, and `payoutViaDestination` (true when destination was set).
2. **Complete**: When the business marks the shift as completed, `completeShift` captures the PaymentIntent, creates a payout document in `payouts`, and (if `payoutViaDestination` was set) marks the payout as paid with mode `stripe_destination` (Stripe already moved funds at capture). Otherwise, if the worker has `stripeAccountId` but the PI had no destination, it performs a Stripe Transfer from the platform balance (requires available balance). Workers must complete Connect onboarding (via `createConnectOnboardingLink`) and have `details_submitted === true` to receive real payouts.

### Other Stripe-related callables

- **createPaymentIntent** – Generic: creates a PaymentIntent and returns `clientSecret`. Input: `{ amount }` (cents), `{ currency }`. Used for standalone payment flows if needed.
- **createPayoutRecord** – Creates a payout record in Firestore (e.g. for manual or alternate flows).
- **issuePayoutToWorker** – Processes a payout by ID: in mock mode marks it paid; when `STRIPE_PAYOUTS_ENABLED=true` and the worker has `stripeAccountId`, performs a Stripe Transfer. The main app flow creates and pays out in `completeShift`; this callable remains for other use cases.

### Connect

- Workers set up payouts via **createConnectOnboardingLink** (returns Stripe Account Link URL). The app opens this in a browser; after onboarding, **getConnectAccountStatus** is used to show “Payment account connected” only when Stripe reports `details_submitted === true`.



