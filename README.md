# LabScout

Diagnostic laboratory discovery and booking marketplace. Initial market: Indore, Madhya Pradesh, India.

LabScout is an **intermediary**: patients discover laboratories, compare standardized test prices, and request bookings. Tests are performed and reports issued by the laboratories.

## Status

Milestones **M0 (foundation)**, the identity half of **M1 (schema + RLS)**, **M2 (authentication & identity)**, **M3 (laboratory onboarding & verification)**, **M4 (catalog, pricing & packages)**, **M5 (public discovery & price comparison)** and **M6 (booking engine)** are implemented. The database migrations, pgTAP suites and full-stack Playwright flows are written but have **not been executed** on the current development machine because Docker and Playwright browsers are not installed — see [Verification status](#verification-status).

| Area | State |
|---|---|
| Documentation set | Complete (PRD, architecture, schema, security, ADRs, roadmap) |
| Frontend foundation | Implemented — Vite 7, React 19, Router 7, Tailwind 4 tokens, UI primitives |
| Identity schema + RLS | Implemented in migrations, **pgTAP unexecuted** |
| Auth UI (signup, verification, login, reset, account, deletion) | Implemented — **end-to-end flow unexecuted** |
| Laboratory onboarding, verification queue, public laboratory pages | Implemented — **pgTAP and E2E unexecuted** |
| Catalog, per-lab price book, packages, admin catalog | Implemented — UI and unit tests pass; **pgTAP and E2E unexecuted** |
| Public discovery: unified search, test directory, price comparison, lab profiles, SEO | Implemented — real data only; **pgTAP, E2E and Lighthouse unexecuted** |
| Booking engine, status history, transactional notification outbox | Implemented — **pgTAP and E2E unexecuted**; payment collection is out of scope |
| Dashboards, notification centre, reviews, complaints, staff management | Not started — milestone M7 |
| Payments, reports, multi-city | Out of MVP scope |

## Documentation

| Document | Contents |
|---|---|
| [`docs/PRD.md`](docs/PRD.md) | Problem, personas, journeys, scoped requirements (FR-*), NFRs, missing business decisions, risks |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System context, layers, data flows, API strategy, folder structure, ADR index |
| [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) | ER diagram, DDL, enums, indexes, RLS matrix, booking state machine, RPC contracts, retention |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Authn/authz design, STRIDE threat model, upload security, rate limits, DPDP posture, security test plan |
| [`docs/ADR.md`](docs/ADR.md) | Architecture decision records with rejected alternatives |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Milestones M0–M9 with gates, effort, risks, definition of done |

## Stack

- **Frontend:** React 19, Vite 7, TypeScript (strict), React Router 7 (library mode), Tailwind CSS 4, TanStack Query, Zod, Lucide.
- **Backend:** Supabase — Postgres 15+, RLS, GoTrue auth, Storage, Realtime, Edge Functions, pg_cron.
- **Quality:** Vitest + React Testing Library, Playwright, pgTAP, ESLint (type-aware), Prettier, GitHub Actions.

Documented deviations from the suggested stack: no Axios (ADR-007), no custom Node API (ADR-001).

## Prerequisites

| Tool | Version | Needed for |
|---|---|---|
| Node.js | ≥ 20.19 (`.nvmrc` pins 22) | app, tests, build |
| npm | ≥ 10 | dependencies |
| Docker Desktop | current | local Supabase stack (`npm run db:*`) |
| Supabase CLI | 2.122.1 (dev dependency) | migrations, types, pgTAP |

## Getting started

```bash
npm install
cp .env.example .env.local          # then paste the local anon key from `supabase status`
npm run dev                         # http://localhost:5173
# Set VITE_SUPPORT_EMAIL before launch so /contact publishes a working address.
```

Database (requires Docker to be running):

```bash
npm run db:start                    # boots Postgres, Auth, PostgREST, Studio, Storage
npm run db:reset                    # applies every migration in supabase/migrations
npm run db:test                     # pgTAP: identity, lifecycle, labs, catalog, storage, search, bookings
npm run db:types                    # regenerate src/shared/types/database.ts
```

Local URLs:

| Service | URL |
|---|---|
| App | http://localhost:5173 |
| API | http://127.0.0.1:54321 |
| Studio | http://127.0.0.1:54323 |
| Mail catcher (confirmation emails) | http://127.0.0.1:54324 |

`.env.local` ships with the well-known Supabase CLI demo anon key so the app boots before the stack is started. That key is **public** and only works against a local stack.

The seed creates three throwaway local accounts: `owner@labscout.test` / `labscout-owner-2026`, `admin@labscout.test` / `labscout-admin-2026`, and `patient@labscout.test` / `labscout-patient-2026`. The draft laboratory's ₹100 CBC offer is deliberately present in the seed and must never appear in public search, prices, packages or bookings.

## Quality gates

```bash
npm run format:check     # Prettier
npm run lint             # ESLint, zero warnings tolerated
npm run typecheck        # app + node/config projects
npm run test             # Vitest (177 tests)
npm run build            # typecheck + production bundle
npm run verify           # lint + test + build
npm run sitemap:generate # add active test and verified lab URLs (anon key only)
npm run e2e              # Playwright (requires `npx playwright install chromium`)
E2E_SUPABASE=1 npm run e2e   # adds auth + catalog + discovery + booking flows; needs `npm run db:start`
```

CI runs the same gates plus a Supabase job that starts the stack and runs `supabase test db` on Ubuntu runners.

## Verification status

| Check | Result |
|---|---|
| Prettier | Pass on tracked source/config files (unrelated untracked workspace files are excluded) |
| ESLint (type-aware, `--max-warnings=0`) | Pass |
| TypeScript (app + config projects) | Pass |
| Vitest | 177/177 passing across 24 files |
| Production build | Pass — 225.6 KB gzip initial JS (react 100.7, supabase 59.2, data 35.2, app 30.4; CSS 10.3), under the 250 KB budget; M3–M6 routes are lazy chunks |
| Vite dev pipeline (HTML, Tailwind tokens, module transforms) | Verified over HTTP |
| Playwright E2E | **Not run** — browsers not installed on this machine |
| pgTAP / RLS suite | **Not run** — Docker not installed |
| Lighthouse (M5 gate: ≥90 perf/a11y on search and profiles, mobile) | **Not run** — needs a running app and browser |

The outstanding checks are blocked by local tooling, not by known defects. Run them before M7:

```bash
npx playwright install chromium && npm run e2e
# install Docker Desktop, then:
npm run db:start && npm run db:reset && npm run db:test
E2E_SUPABASE=1 npm run e2e
```

## Repository layout

```
src/
  app/          router, providers, guards, layouts, error boundaries
  features/     auth, labs, catalog, discovery, bookings, home, legal, design-system (dev-only)
  components/ui design system primitives
  lib/          supabase client, env validation, errors, formatting, money, SEO, query client
  shared/       database types (hand-written until `db:types` can run), constants, schemas
supabase/
  migrations/   forward-only SQL migrations
  functions/    service-role Edge Functions (notification-outbox-drain)
  tests/        pgTAP suites
e2e/            Playwright specs
docs/           architecture and product documentation
```

## Security posture (implemented so far)

- No privileged key ships to the browser; only `VITE_SUPABASE_URL` and the anon key.
- `profiles` and `user_roles` have RLS enabled with explicit per-role policies.
- `user_roles` has **no** INSERT/UPDATE/DELETE grants for API roles — role escalation is impossible from the client.
- Email is not a client-writable column (column-level grants).
- Profile creation happens in a `SECURITY DEFINER` trigger with `search_path = ''`, not in client code.
- Admin role can only be granted by a superuser/admin, never through signup metadata.
- Account deletion is a single `SECURITY DEFINER` RPC that anonymises the profile, releases the email address, revokes every session and bans the auth user — no service-role key enters the request path (ADR-014).
- Email links use PKCE with `detectSessionInUrl` disabled, so only `/auth/callback` and `/reset-password` exchange them.
- Avatars live in a private bucket with per-user folder policies; reads use short-lived signed URLs.
- Laboratory status is not a writable column: managers can edit profile columns only, and verification, suspension and archiving happen through admin `SECURITY DEFINER` RPCs with audit rows.
- Verification evidence lives in a private `lab-documents` bucket scoped by laboratory id. Submission re-reads the stored object's real MIME type and size, and evidence cannot be deleted once submitted.
- The canonical catalogue is admin-only through RLS plus column grants; `slug` and `search_vector` are not client-writable, and slugs are generated by trigger.
- The per-lab price book and packages have `SELECT`-only grants. `bulk_upsert_lab_tests`, `delete_lab_test` and `save_test_package` are manager-checked definer RPCs; the bulk path validates every row before writing any, so one bad row rolls back the batch (ADR-016).
- Composite foreign keys make a package containing another lab's test, or a test the lab does not offer, impossible at the storage layer.
- Price-book and canonical-catalogue changes are audited by triggers with old → new values, so a future write path cannot change a price silently.
- Public price and directory read models are `security_invoker` views, so RLS remains the only filter. The three public search RPCs are invoker-rights too: a crafted payload cannot reach a draft or suspended laboratory's prices (ADR-017).
- Role checks in the router are navigation affordances only — every read and write is authorised again in Postgres.

## Contributing

Every schema change is a migration plus a pgTAP test. Every architectural change is an ADR. See `docs/ROADMAP.md` for the definition of done — a feature is not complete because it compiles.
