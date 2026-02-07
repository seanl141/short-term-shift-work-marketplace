# Short-Term Shift Work Marketplace

## Project Structure

- `app/mobile`: Expo app
- `functions`: Firebase Cloud Functions
- `shared`: Shared TypeScript types/utils
- `firebase`: Firebase rules and indexes

## Setup

1. Install Firebase CLI
   ```
   npm install -g firebase-tools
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

3. Build shared types
   ```
   cd ..
   npm --prefix shared run build
   ```

## Run Locally

- Start Firebase emulators (from repo root):
  ```
  npm run emulators:start
  ```

- Start the mobile app (from repo root):
  ```
  npm run mobile:start
  ```

## Build

- Build everything:
  ```
  npm run build
  ```

- Individual builds:
  ```
  npm run shared:build
  npm run functions:build
  npm run mobile:build
  ```

## More Docs

<<<<<<< README.md
```
{
    "data": {
        "title": "Software Engineer",
        "description": "Position",
        "location": "Dublin, IRL",
        "hourlyRate": 25,
        "startTime": 1100,
        "endTime": 1700,
        "requiredSkills": "Programming, Problem Solving, Collaboration"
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
            "startTime": 1100,
            "endTime": 1700,
            "requiredSkills": "Programming, Problem Solving, Collaboration",
            "status": "posted",
            "createdAt": "2026-02-03T15:39:34.375Z"
        },
        "success": true
    }
}
```

### Accept Shift

- User can accept a chosen shift from the firestore database collection.
- Adds `workerId`, an `acceptedAt` timestamp, and changes status of shift to 'accepted'.
- Uses a simple lock mechanism to ensure the action is atomic (no two shifts can be accepted at same time).

Endpoint: **POST** `http://localhost:5001/shiftmarketplace-7a085/europe-west2/acceptShift`

### Example

Input (Body):

```
{
  "data": {
    "shiftId": "cpHHrZsEXV2xJcdAJ1N6",
    "workerId": "worker-123"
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
                "startTime": 1200,
                "endTime": 1700,
                "requiredSkills": "Problem Solving, Collaboration, Creativity, Design Experience",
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
                "startTime": 1100,
                "endTime": 1700,
                "requiredSkills": "Programming, Problem Solving, Collaboration",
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
> * **Callable functions** (`onCall`) — used for most core app functions (e.g., shifts).
> * **HTTP API (Express)** — used for Stripe integration, because Stripe webhooks require access to the **raw request body** for signature verification.

### Endpoints (Local Emulator)

Base URL (from Functions emulator output):

* `http://127.0.0.1:5001/<projectId>/us-central1/api`

Stripe routes:

* **POST** `/payments/create-intent`
  Creates a Stripe `PaymentIntent` and returns a `clientSecret`.
* **POST** `/webhooks/stripe`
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
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

* `STRIPE_SECRET_KEY`: Stripe test secret key
* `STRIPE_WEBHOOK_SECRET`: Provided by Stripe CLI `listen` (see below)

> ⚠️ Do not commit `.env`.

---

## Run Emulators (with persistent data)

From the project root:

```bash
firebase emulators:start --only functions,firestore --import=./emulator-data --export-on-exit=./emulator-data
```

Emulator UI:

* `http://127.0.0.1:4000/`

This keeps Firestore data between restarts (recommended for testing webhook flows).

---

## Testing Payments Locally

### A) Health check

```bash
curl "http://127.0.0.1:5001/<projectId>/us-central1/api/health"
```

Expected:

```json
{"status":"ok"}
```

### B) Create a PaymentIntent

```bash
curl -X POST \
  "http://127.0.0.1:5001/<projectId>/us-central1/api/payments/create-intent" \
  -H "Content-Type: application/json" \
  -d '{"amountCents":500,"shiftId":"testShift001"}'
```

Expected response contains:

* `clientSecret`
* `paymentIntentId` (`pi_...`)

You should also see a Firestore document created:

* Collection: `payments`
* Doc ID: `pi_...`
* Fields include: `amountCents`, `shiftId`, `status`, `createdAt`, `updatedAt`

---

## Testing Webhooks Locally (Stripe CLI)

### 1) Start forwarding Stripe events to the emulator

In a new terminal:

```bash
stripe login
stripe listen --forward-to "http://127.0.0.1:5001/<projectId>/us-central1/api/webhooks/stripe"
```

The CLI will print a webhook secret like:

* `whsec_...`

Copy it into:
`functions/.env` → `STRIPE_WEBHOOK_SECRET=whsec_...`

Then **restart the emulators** so `.env` is reloaded.

### 2) Trigger a test event

```bash
stripe trigger payment_intent.succeeded
```

Success indicators:

* Functions emulator logs show the webhook was hit and event type was received
* Firestore `payments` documents are created/updated with `status` and `updatedAt`

> Note: `stripe trigger` usually creates a new `PaymentIntent`, so you will often see a **new** `pi_...` document in Firestore.

---

### Replace `<projectId>`

You can find the project ID in `.firebaserc` (e.g., `shiftmarketplace-7a085`).
