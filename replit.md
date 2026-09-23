# BrainBridge Knowledge Continuity

BrainBridge helps teams capture, verify, protect, transfer, and reuse the knowledge their organization depends on.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/brainbridge/src/App.tsx` — the main BrainBridge web app and route-aware product shell
- `artifacts/brainbridge/src/index.css` — shared Signal Garden visual language and responsive styling
- `artifacts/api-server/src/routes/brainbridge.ts` — demo API data and product actions
- `lib/api-spec/openapi.yaml` — source of truth for dashboard, knowledge, risk, transfer, document, assistant, and interview contracts

## Architecture decisions

- The V1 frontend uses generated API hooks from the OpenAPI contract rather than ad hoc fetch calls.
- AI-generated knowledge is kept visually distinct from verified knowledge, and assistant answers show source references.
- The risk surface explains continuity risk through expertise concentration, documentation, freshness, and backup factors.
- The first slice uses a small server-backed demo dataset so the end-to-end product workflows are visible immediately.

## Product

BrainBridge is organized around the frozen product lifecycle: Knowledge Health → Capture → Verify → Risk → Transfer → Reuse. The current app includes the dashboard, knowledge repository/detail, review queue, adaptive interview flow, explainable risk dashboard, transfer plans, source documents, grounded assistant, and administration views.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
