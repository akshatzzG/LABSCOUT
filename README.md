# LabScout

Diagnostic laboratory discovery and booking marketplace. Initial market: Indore, Madhya Pradesh, India.

LabScout is an **intermediary**: patients discover laboratories, compare standardized test prices, and request bookings. Tests are performed and reports issued by the laboratories.

## Status

Milestones **M0 (foundation)**, the identity half of **M1 (schema + RLS)**, **M2 (authentication & identity)**, **M3 (laboratory onboarding & verification)**, **M4 (catalog, pricing & packages)**, **M5 (public discovery & price comparison)**, **M6 (booking engine)** and **M7 (dashboards, notifications, reviews, complaints, staff management and admin MFA)** are implemented. The database migrations, pgTAP suites and full-stack Playwright flows are written but have **not been executed** on the current development machine because Docker and Playwright browsers are not installed — see [Verification status](#verification-status).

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
| Patient/lab/admin dashboards with live aggregates, notification centre, reviews, complaints, staff management, admin MFA | Implemented — **pgTAP and E2E unexecuted**; no mock dashboard data |
| Payments, reports, multi-city | Out of MVP scope |

## Documentation

| Document | Contents |
|---|---|
| [`docs/PRD.md`](docs/PRD.md) | Problem, personas, journeys, scoped requirements (FR-*), NFRs, missing business decisions, risks |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System context, layers, data flows, API strategy, folder structure, ADR index |
| [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) | ER diagram, DDL, enums, indexes, RLS matrix, booking state machine, RPC contracts, retention |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Authn/authz design, STRIDE threat model, upload security, rate limits, DPDP posture, security test plan |
| [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) | Browser/Supabase API surface, RPC groups, error codes, auth and internal function contract |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Production env, migrations, Edge Function secrets, security headers, smoke test and rollback runbook |
| [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) | Local setup, change workflow, mandatory gates and PR checklist |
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
npm run db:test                     # pgTAP: identity, lifecycle, labs, catalog, storage, search, bookings, engagement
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

The seed creates throwaway local accounts: `owner@labscout.test` / `labscout-owner-2026`, `patient@labscout.test` / `labscout-patient-2026`, and four admins sharing `labscout-admin-2026`: `admin@labscout.test` (MFA gate), `admin-labs@labscout.test`, `admin-catalog@labscout.test` and `admin-engagement@labscout.test`. The isolated admin accounts let parallel Playwright tests enrol separate TOTP factors. Run `npm run db:reset` before the E2E suite because an enrolled factor's secret cannot be displayed again. The draft laboratory's ₹100 CBC offer is deliberately present in the seed and must never appear in public search, prices, packages or bookings.

## Quality gates

```bash
npm run format:check     # Prettier
npm run lint             # ESLint, zero warnings tolerated
npm run typecheck        # app + node/config projects
npm run test             # Vitest
npm run build            # typecheck + production bundle
npm run verify           # lint + test + build
npm run sitemap:generate # add active test and verified lab URLs (anon key only)
npm run e2e              # Playwright (requires `npx playwright install chromium`)
E2E_SUPABASE=1 npm run e2e   # adds auth, catalog, discovery, booking and engagement flows; needs a reset local stack
```

CI runs the same gates, a pinned gitleaks scan over full git history, and a Supabase job that starts the stack and runs `supabase test db` on Ubuntu runners. Deployment configuration and the pre-launch checklist are in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Verification status

| Check | Result |
|---|---|
| Prettier | Pass on tracked source/config files; hand-authored docs/SQL and generated output are intentionally ignored |
| gitleaks (full committed history) | Pass locally with the pinned v8.30.1 binary; CI job added |
| Security header manifests | Written for Netlify/Cloudflare Pages and Vercel; not yet verified on a deployed origin |
| ESLint (type-aware, `--max-warnings=0`) | Pass |
| TypeScript (app + config projects) | Pass |
| Vitest | 186/186 passing across 27 files |
| Production build | Pass — 229.6 KB gzip initial JS (react 100.7, supabase 59.2, data 35.6, app 34.1; CSS 10.6), under the 250 KB budget; M3–M7 routes are lazy chunks |
| Vite dev pipeline (HTML, Tailwind tokens, module transforms) | Verified over HTTP |
| Playwright E2E | **Not run** — 33 tests written, including 11 accessibility checks; browsers not installed on this machine |
| pgTAP / RLS suite | **Not run** — Docker not installed |
| Lighthouse (≥90 perf/a11y on home, search and lab profile, mobile) | **Not run** — `lighthouserc.json` is configured; needs a running app and Chrome |
| Dependency audit | Production tree clean; 7 dev-only advisories (2 critical, 5 moderate) in the Vitest chain, queued for 8d triage |

The outstanding checks are blocked by local tooling, not by known defects. Run them before M8 / launch:

```bash
npx playwright install chromium && npm run e2e
# install Docker Desktop, then:
npm run db:start && npm run db:reset && npm run db:test
E2E_SUPABASE=1 npm run e2e
# with the local stack and the E2E VITE_* values available at build time:
npm run build && npm run lighthouse
```

## Repository layout

```
src/
  app/          router, providers, guards, layouts, error boundaries
  features/     auth, labs, catalog, discovery, bookings, engagement, home, legal, design-system (dev-only)
  components/ui design system primitives
  lib/          supabase client, env validation, errors, formatting, money, SEO, query client
  shared/       database types (hand-written until `db:types` can run), constants, schemas
supabase/
  migrations/   forward-only SQL migrations
  functions/    service-role Edge Functions (notification-outbox-drain)
  tests/        pgTAP suites (including engagement.test.sql)
e2e/            Playwright specs and helpers (axe audits, keyboard/reduced-motion checks, TOTP enrolment)
docs/           architecture and product documentation
```

## Security posture (implemented so far)

- No privileged key ships to the browser; only `VITE_SUPABASE_URL` and the anon key.
- `profiles` and `user_roles` have RLS enabled with explicit per-role policies.
- `user_roles` has **no** INSERT/UPDATE/DELETE grants for API roles — role escalation is impossible from the client.
- Email is not a client-writable column (column-level grants).
- Profile creation happens in a `SECURITY DEFINER` trigger with `search_path = ''`, not in client code.
- Admin role can only be granted by a superuser/admin, never through signup metadata.
- Account deletion is a single `SECURITY DEFINER` RPC that requires a fresh password sign-in, then anonymises the profile, releases the email address, revokes every session and bans the auth user — no service-role key enters the request path (ADR-014, ADR-022).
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
- Admin writes require `aal2`: `private.require_admin()` gates every privileged RPC, and the remaining direct admin write policies on the canonical catalogue and `app_settings` use the same helper. Admin read policies stay `aal1`; the TOTP enrolment page is at `/admin/security`.
- Reviews require a verified email and the patient's own `completed` booking (checked inside `submit_review`, not just in the UI). Moderation, complaint triage and staff mutations are definer RPCs with audit rows; a lab member's dashboard RPC refuses another lab's id.
- Public review feeds come from an invoker-rights `get_lab_reviews()` RPC with no PII. Notification Realtime uses a `user_id` filter and RLS; the ordinary TanStack Query cache remains authoritative if a channel drops.
- Reviews and complaints are rate-limited by BEFORE INSERT triggers over an atomic per-user counter (5/day and 3/day); role grants and account erasure are audit triggers, so a future write path cannot skip either control (ADR-021).

## Contributing

Every schema change is a migration plus a pgTAP test. Every architectural change is an ADR. See `docs/ROADMAP.md` for the definition of done — a feature is not complete because it compiles.
