# Testing

| Tests | Where | Run |
|---|---|---|
| Backend: API and database | `backend/tests` | `npm --prefix backend test` (needs `npm run db:up`) |
| AI service | `ai-service/tests` | `npm test` runs these after the backend tests |
| End to end: the website in a real browser | `e2e/tests` | `npm run test:e2e` |

GitHub Actions runs all of them (`.github/workflows/ci.yml`).

## End-to-end tests

`npm run test:e2e` builds the four Docker images, starts them, runs the tests in
[Playwright](https://playwright.dev) and removes the containers again. It needs
Docker and two browsers: Chromium, and WebKit, the engine of Safari. Download them
once:

```bash
cd e2e && npm ci && npx playwright install chromium webkit
```

`E2E_CHANNEL=msedge` (or `chrome`) uses an installed browser instead of Chromium.
To skip WebKit: `npm run test:e2e -- --project=chromium`.

The tests never touch your development data. They use their own containers
(`bato-e2e`), website port 3100, database port 5434 and a mailbox
at <http://localhost:8026>, and the database is
deleted afterwards.

To run tests many times while writing them, keep the stack running:

```bash
cd e2e
npm run stack:up                             # again after changing the app
npx playwright test --ui                     # or: npx playwright test tests/routes.spec.ts
npm run stack:down
```

## Writing one

- Start from `ui`, `page` and `signIn` in `e2e/tests/fixtures.ts`. `signIn()`
  creates an account without the login form; `signIn("admin")` makes an admin.
- Every test also fails when the browser console shows an error or warning.
  A test that expects a message names it with `test.use({ expectedConsole: /…/ })`.
- Service workers are blocked, because requests they answer cannot be intercepted with
  `page.route()`. Only `tests/offline.spec.ts` allows them.
- Files run at the same time, so give your stops and routes their own names
  starting with `E2E`, and do not count data that other tests may add.
- Map pictures are replaced by empty ones, so tests never use OpenStreetMap's servers.
- Check what people see. Look in the database only for what a page cannot show.
