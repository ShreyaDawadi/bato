# Bato frontend

Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4.

From `frontend/`:

```bash
cp .env.example .env.local   # first time only
npm install
npm run dev                  # http://localhost:3000
npm run lint
npm run typecheck
npm run build
```

`/api/*` requests are forwarded to the Express backend (`BACKEND_INTERNAL_URL`,
default `http://localhost:4000`). See `next.config.ts`.
