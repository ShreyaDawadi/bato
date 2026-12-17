# Contributing to Bato

## Branches
- `main` is always working and tested.
- New work goes on a branch: `feat/stop-autocomplete`, `fix/transfer-direction`, `docs/api`.

## Commit messages (Conventional Commits)
```
feat: add direction-aware route search
fix: exclude inactive transfer stops
test: add one-transfer routing tests
docs: document route_stops table
chore: update dependencies
```

## Before opening a pull request
From the repository root:
```bash
npm run typecheck
npm run lint
npm test
```

## Data rules
- Never add real-world routes, fares, coordinates or durations without a
  source and verification date.
- Demonstration data lives in `database/seeds/development/` and must be
  labeled `verification_status = 'demo'`.

## Secrets
Never commit `.env` files. Add new variables to the matching `.env.example`
with a placeholder value.
