#!/bin/bash
# setup.sh — One-command project setup
# Usage: chmod +x setup.sh && ./setup.sh

set -e

echo "============================================"
echo "  ShiftMarketplace — Project Setup"
echo "============================================"
echo ""

# Determine repo root (where this script lives)
REPO_ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$REPO_ROOT"

# ── Step 1: Environment file ──────────────────────────────
echo "📋 Step 1/4 — Checking environment file..."

if [ ! -f app/mobile/.env ]; then
  if [ -f app/mobile/.env.example ]; then
    cp app/mobile/.env.example app/mobile/.env
    echo "   ✅ Created app/mobile/.env from .env.example"
  else
    echo "   ❌ No .env.example found at app/mobile/.env.example"
    echo "   Please create app/mobile/.env manually. See README.md."
    exit 1
  fi
else
  echo "   ℹ️  app/mobile/.env already exists, skipping."
fi

echo ""

# ── Step 2: Install dependencies ──────────────────────────
echo "📦 Step 2/4 — Installing dependencies..."

echo "   → shared/"
cd "$REPO_ROOT/shared"
npm ci --silent

echo "   → functions/"
cd "$REPO_ROOT/functions"
npm ci --silent

echo "   → app/mobile/"
cd "$REPO_ROOT/app/mobile"
npm ci --silent

echo "   ✅ All dependencies installed."
echo ""

# ── Step 3: Build shared types & cloud functions ──────────
echo "🔨 Step 3/4 — Building shared types & cloud functions..."

cd "$REPO_ROOT"
npm run shared:build
echo "   ✅ Shared types built."

npm run functions:build
echo "   ✅ Cloud functions built."
echo ""

# ── Step 4: Summary ──────────────────────────────────────
echo "============================================"
echo "  ✅ Setup complete!"
echo "============================================"
echo ""
echo "  To run the app on Android emulator:"
echo ""
echo "    cd app/mobile"
echo "    npx expo run:android"
echo "    npx expo start --dev-client"
echo ""
echo "  Or install the pre-built APK directly:"
echo ""
echo "    adb install <path-to-apk>"
echo ""
echo "============================================"