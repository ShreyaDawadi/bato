#!/usr/bin/env bash
# Builds Bato, starts all four parts with an empty database of their own, runs
# the browser tests and removes everything again. Development servers and the
# development database are not touched.
#   npm run test:e2e                            all tests
#   npm run test:e2e -- tests/routes.spec.ts    one file
set -euo pipefail
cd "$(dirname "$0")"

[ -d node_modules ] || npm ci
trap 'npm run --silent stack:down' EXIT
npm run --silent stack:up
npx playwright test "$@"
