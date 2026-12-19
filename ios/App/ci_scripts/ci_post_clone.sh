#!/bin/sh
set -eu

ROOT="${CI_PRIMARY_REPOSITORY_PATH:-}"
if [ -z "$ROOT" ]; then
  ROOT="$(CDPATH= cd -- "$(dirname "$0")/../../.." && pwd)"
fi
cd "$ROOT"

if ! command -v node >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    brew install node
  else
    echo "Node.js is required to build Real Food Verified." >&2
    exit 1
  fi
fi

npm ci
npm run build
npx cap sync ios

if [ -f ios/App/Podfile ]; then
  cd ios/App
  pod install
fi
