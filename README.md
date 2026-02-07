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

- Mobile app: `app/mobile/README.md`
- Cloud Functions: `functions/README.md`
