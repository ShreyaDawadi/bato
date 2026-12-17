#!/usr/bin/env bash
# Phase 0 — checks that your Mac has the tools Bato needs.
# Run from the repository root:   bash scripts/check-environment.sh

ok()   { printf "  \033[32m✔\033[0m %-16s %s\n" "$1" "$2"; }
bad()  { printf "  \033[31m✘\033[0m %-16s %s\n" "$1" "$2"; MISSING=1; }
warn() { printf "  \033[33m!\033[0m %-16s %s\n" "$1" "$2"; }
MISSING=0

echo "Bato environment check"
echo "System: $(sw_vers -productName 2>/dev/null || uname -s) $(sw_vers -productVersion 2>/dev/null) ($(uname -m))"
echo

if command -v git >/dev/null; then ok git "$(git --version | awk '{print $3}')"; else bad git "install Xcode Command Line Tools: xcode-select --install"; fi

if command -v node >/dev/null; then
  NODE_MAJOR=$(node -v | sed 's/v//' | cut -d. -f1)
  if [ "$NODE_MAJOR" -ge 22 ]; then ok node "$(node -v)"; else bad node "$(node -v) — need 22 or newer (brew install node@22)"; fi
else bad node "not found — brew install node@22"; fi

if command -v npm >/dev/null; then ok npm "$(npm -v)"; else bad npm "comes with Node.js"; fi

if command -v python3 >/dev/null; then
  PY_MINOR=$(python3 -c 'import sys; print(sys.version_info.minor)')
  if [ "$PY_MINOR" -ge 11 ]; then ok python3 "$(python3 --version | awk '{print $2}')"; else bad python3 "$(python3 --version) — need 3.11+ (brew install python@3.13)"; fi
else bad python3 "not found — brew install python@3.13"; fi

if command -v docker >/dev/null; then
  if docker info >/dev/null 2>&1; then ok docker "$(docker --version | awk '{print $3}' | tr -d ,) (running)"
  else warn docker "installed but not running — open Docker Desktop"; fi
else warn docker "not found — needed for the easiest PostGIS setup (Docker Desktop for Mac)"; fi

if command -v psql >/dev/null; then ok psql "$(psql --version | awk '{print $3}')"; else warn psql "optional — brew install libpq (database command-line client)"; fi
if command -v brew >/dev/null; then ok brew "$(brew --version | head -1 | awk '{print $2}')"; else warn brew "optional but recommended — https://brew.sh"; fi
if command -v code >/dev/null; then ok "VS Code CLI" "available"; else warn "VS Code CLI" "optional — in VS Code: Cmd+Shift+P → 'Shell Command: Install code command'"; fi

echo
if [ "$MISSING" -eq 0 ]; then echo "All required tools are present."; else echo "Install the items marked ✘, then run this script again."; fi
exit $MISSING
