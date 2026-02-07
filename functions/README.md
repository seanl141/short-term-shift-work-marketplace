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
