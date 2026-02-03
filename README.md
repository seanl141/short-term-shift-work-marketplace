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
