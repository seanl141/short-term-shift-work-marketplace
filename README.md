## Firebase Cloud Functions

All firebase cloud functions utilising the Firebase SDK will use the `onCall()` function for requests.

### onCall functions

- Always receive a JSON payload
- Wrap the input in { data: ... }
- Return { result: ... }

Under the hood, Firebase treats them as POST-only RPC calls.

### Firebase CLI & Emulator Setup (Local Development)

1. Install Firebase CLI globally

   ```
   npm install -g firebase-tools
   ```

2. Log in to Firebase

   ```
   firebase login
   ```

3. Install project dependencies

   ```
   cd functions
   npm install
   ```

4. Build Cloud Functions (TypeScript → JS)

   ```
   npm run build
   ```

5. Start Firebase emulators (from project root)

   ```
   cd ..
   firebase emulators:start
   ```

6. Test callable functions locally
   ```
   Firebase Emulator UI: http://localhost:4000
   Postman / CURL using POST + { "data": { ... } }
   ```

## Functions

### Create Shift

- Creates a shift with input (body) and adds it to the firestore database.

Endpoint: **POST** `http://localhost:5001/shiftmarketplace-7a085/europe-west2/createShift`

### Example

Input (Body):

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
