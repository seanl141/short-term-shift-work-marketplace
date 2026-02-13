# Firebase Cloud Functions

All Firebase Cloud Functions using the Firebase SDK use `onCall()`.

## onCall Functions

- Always receive a JSON payload
- Wrap the input in `{ data: ... }`
- Return `{ result: ... }`

Under the hood, Firebase treats them as POST-only RPC calls.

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

## Functions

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
    "startTime": 1100,
    "endTime": 1700,
    "requiredSkills": "Programming, Problem Solving, Collaboration"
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

- Accepts a shift from Firestore.
- Adds `workerId`, `acceptedAt`, and changes status to `accepted`.

Endpoint: **POST** `http://localhost:5001/shiftmarketplace-7a085/europe-west2/acceptShift`

Example input:
```
{
  "data": {
    "shiftId": "cpHHrZsEXV2xJcdAJ1N6",
    "workerId": "worker-123"
  }
}
```

Example response:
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



## Stripe (Payments & Settlement)

### Environment Setup

Functions require a local env file for Stripe.

1. Create a local env file from the template:

   ```bash
   cd functions
   cp .env.example .env
    ```

2. Set your Stripe test secret key in `functions/.env`:

   ```env
   STRIPE_SECRET_KEY=sk_test_replace_me
   STRIPE_PAYOUTS_ENABLED=false
   ```

Notes:

* Keep `STRIPE_PAYOUTS_ENABLED=false` for stable demos (mock settlement mode).
* Setting `STRIPE_PAYOUTS_ENABLED=true` enables the future Stripe transfer path (may require additional Stripe Connect configuration).

---

### Create Payment Intent (Employer Payment)

* Creates a Stripe PaymentIntent and returns `clientSecret` for the mobile PaymentSheet.

Callable function: `createPaymentIntent`

Example input:

```json
{
  "data": {
    "amount": 500,
    "currency": "eur"
  }
}
```

Example response:

```json
{
  "result": {
    "clientSecret": "pi_..._secret_..."
  }
}
```

---

### Create Payout Record (Worker Settlement - MVP)

* Creates a payout record in Firestore with status `pending`.

Callable function: `createPayoutRecord`

Example input:

```json
{
  "data": {
    "shiftId": "demo-shift-001",
    "employerUid": "employer-uid",
    "workerUid": "worker-uid",
    "amount": 1200,
    "currency": "eur"
  }
}
```

Example response:

```json
{
  "result": {
    "payoutId": "abc123",
    "record": {
      "shiftId": "demo-shift-001",
      "employerUid": "employer-uid",
      "workerUid": "worker-uid",
      "amount": 1200,
      "currency": "eur",
      "status": "pending",
      "mode": "mock",
      "stripeTransferId": null
    }
  }
}
```

---

### Issue Payout to Worker (Future-Ready Issuing Method)

* Issues a payout using a feature flag:

  * Default: `mock` mode (updates Firestore payout status to `paid`)
  * Future: Stripe transfer mode when `STRIPE_PAYOUTS_ENABLED=true`

Callable function: `issuePayoutToWorker`

Example input:

```json
{
  "data": {
    "payoutId": "abc123"
  }
}
```

Example response (mock mode):

```json
{
  "result": {
    "payoutId": "abc123",
    "status": "paid",
    "mode": "mock",
    "stripeTransferId": null
  }
}
```

Example response (stripe mode):

```json
{
  "result": {
    "payoutId": "abc123",
    "status": "paid",
    "mode": "stripe",
    "stripeTransferId": "tr_..."
  }
}
```

Notes:

* Stripe transfer mode requires the worker to have a connected account id stored at `users/{uid}.stripeAccountId`.
* Transfer behavior depends on Stripe account configuration and available balance.



