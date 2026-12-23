# AGENTS.md

Single-package Express 5 + TypeScript API (Bechedaw marketplace): MongoDB (native driver), Stripe, Gemini. Not a monorepo. Entry: `src/server.ts` → `src/app.ts`; every route lives in `src/modules/<name>/` and is mounted under `/api/v1/*` in `src/app.ts`.

## Commands

- `npm.cmd run typecheck` — the only automated check that covers `src/`. Run it after any change.
- `npm run dev` — `nodemon src/server.ts`. **nodemon is not a dependency**; it only works because it is installed globally on this machine. Portable alternative: `npm.cmd exec tsx -- src/server.ts`.
- `npm.cmd run build` → `dist/`, then `npm.cmd start` (`node dist/server.js`).
- On this Windows box plain `npm`/`npx` fail (PowerShell execution policy blocks `npm.ps1`). Use `npm.cmd` / `npx.cmd`.
- `GET /api/v1/health` reports API + DB status — the quickest way to verify a running server.

## Linting (do not trust it for `src/`)

- ESLint 9 flat config (`eslint.config.js`) declares `files: ["**/*.js"]`, so **TypeScript under `src/` is never linted**. There is no `lint` script in `package.json`.
- `npx eslint .` therefore only lints the root `.js`/`.cjs` scratch scripts and currently fails on them (`no-undef` for `require`/`process` in `.cjs`). Don't treat that as a `src/` problem, and don't expect lint to catch mistakes in your TS.

## Testing

- No test framework, no test script, no CI (`.github/` absent).
- Root `*-test.ps1` and `*.cjs` files are ad-hoc manual probes against a server on `http://localhost:5000`. They need JWTs in `%TEMP%\p3_*.jwt` / `%TEMP%\p4_session.txt` and hard-coded Mongo ObjectIds from a pre-seeded database — **not reproducible from a fresh clone**. Don't run them as a suite; write a focused curl/PowerShell probe instead.

## Environment

- `.env` is mandatory: `src/config/env.ts` calls `dotenv/config` and **throws at import time if `MONGODB_URI` is missing**, so any script that touches `env` or `getDb()` fails without it. Copy `.env.example`.
- `env.ts` is the only file that reads `process.env`; import `env` everywhere else.
- CORS origin is pinned to `CLIENT_URL`, so local calls from another origin get rejected.

## Architecture (not obvious from filenames)

- **No auth endpoints here.** Login/registration belong to the client app (Better Auth). This server verifies Bearer tokens with `jose` against `${CLIENT_URL}/api/auth/jwks` (issuer = audience = `CLIENT_URL`), then re-loads the user from Mongo on every request so bans and seller approvals apply immediately. Roles: `user` | `seller` | `admin`; sellers additionally need `sellerStatus: "approved"` (`requireApprovedSeller`).
- Module layout: `<name>.route.ts` → `<name>.controller.ts` → `<name>.service.ts` → `<name>.validation.ts`. Controllers never touch the DB directly; services do via `getDb()`.
- Route ordering matters: fixed paths (`/mine`, `/admin`, `/my`, `/featured`) are declared **before** `/:id` routes in every `*.route.ts`.
- Response contract: success goes through `sendResponse(res, status, message, data, meta?)` → `{ success, message, data, meta? }`; failures are thrown as `AppError` and converted by `src/middlewares/errorHandler.ts` → `{ success: false, message, data: null }`. Never hand-roll error JSON.
- Validation: zod schemas in `*.validation.ts`. Bodies use `validateBody(schema)` middleware; **query strings must be parsed inside the controller** with `parse(schema, req.query, "Invalid query")` because Express 5 keeps `req.query` read-only. Use `parseId()` for `:id` params.
- The Stripe webhook `POST /api/v1/payments/webhook` is registered in `app.ts` **before** `express.json()` with `express.raw()` so signature verification gets the raw body. Keep that ordering.
- Mongo: one lazy connection in `src/config/db.ts`; `ensureIndexes()` runs on first connect (idempotent). Unique indexes: `payments.transactionId`, `reviews.orderId`.
- Listings are soft-deleted (`isDeleted: false`) and carry a `status` (`pending` / `approved` / `sold` / …); public visibility rules live in `visibilityFilter()` in `listing.service.ts` — extend that instead of adding ad-hoc filters.
- One-off migrations live in `src/scripts/` and run with `npm.cmd exec tsx src/scripts/<file>.ts` (see the header comment of `migrate-buyer-to-user.ts`).

## Conventions

- ESM with `moduleResolution: NodeNext`: relative imports must carry the `.js` extension (`import { app } from "./app.js"`) even though sources are `.ts`.
- Commits use conventional commits scoped by module: `feat(payment): …`, `feat(stats): …`.
- Comments explain *why* and cite spec sections ("section 2.5"); follow that style when adding code.
