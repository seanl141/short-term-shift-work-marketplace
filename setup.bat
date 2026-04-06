@echo off
REM setup.bat — One-command project setup (Windows)
REM Usage: Double-click or run "setup.bat" from repo root

echo ============================================
echo   ShiftMarketplace — Project Setup
echo ============================================
echo.

REM ── Step 1: Environment file ──────────────────────────────
echo [1/4] Checking environment file...

if not exist "app\mobile\.env" (
    if exist "app\mobile\.env.example" (
        copy "app\mobile\.env.example" "app\mobile\.env" >nul
        echo    Created app\mobile\.env from .env.example
    ) else (
        echo    ERROR: No .env.example found at app\mobile\.env.example
        echo    Please create app\mobile\.env manually. See README.md.
        exit /b 1
    )
) else (
    echo    .env already exists, skipping.
)

echo.

REM ── Step 2: Install dependencies ──────────────────────────
echo [2/4] Installing dependencies...

echo    Installing shared...
cd shared
call npm ci --silent
if errorlevel 1 goto :error

echo    Installing functions...
cd ..\functions
call npm ci --silent
if errorlevel 1 goto :error

echo    Installing mobile...
cd ..\app\mobile
call npm ci --silent
if errorlevel 1 goto :error

cd ..\..
echo    All dependencies installed.
echo.

REM ── Step 3: Build shared types & cloud functions ──────────
echo [3/4] Building shared types and cloud functions...

call npm run shared:build
if errorlevel 1 goto :error
echo    Shared types built.

call npm run functions:build
if errorlevel 1 goto :error
echo    Cloud functions built.

echo.

REM ── Step 4: Summary ──────────────────────────────────────
echo ============================================
echo   Setup complete!
echo ============================================
echo.
echo   To run the app on Android emulator:
echo.
echo     cd app\mobile
echo     npx expo run:android
echo     npx expo start --dev-client
echo.
echo ============================================
exit /b 0

:error
echo.
echo ERROR: A step failed. Check the output above.
exit /b 1