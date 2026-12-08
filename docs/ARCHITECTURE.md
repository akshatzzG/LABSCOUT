# LabScout — System Architecture

Companion documents: `PRD.md`, `DATABASE_SCHEMA.md`, `SECURITY.md`, `ADR.md`, `ROADMAP.md`.

---

## 1. Architectural principles

1. **The database is the security boundary.** Every access path — PostgREST, RPC, Edge Function, future admin tooling — is constrained by RLS and constraints. The UI is never a control.
2. **Business invariants live in Postgres.** Price computation, booking transitions, tenancy checks, and verification rules are enforced by constraints, triggers, and `SECURITY DEFINER` RPCs. Client code orchestrates; it does not decide.
3. **Money and identity are immutable once recorded.** Bookings snapshot prices and contact details. Audit logs are append-only.
4. **No privileged key in the browser.** Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` ship to the client. Service-role access exists solely inside Edge Functions.
5. **Explicit is better than clever.** Named constraints, typed enums, documented policies, tests per policy.
6. **Single deployable frontend, single managed backend.** No microservices until a measured need exists.

## 2. System context

```mermaid
flowchart LR
  subgraph Users
    P[Patient]
    LO[Lab owner / staff]
    AD[Platform admin]
  end

  subgraph "LabScout SPA (Vite + React 19)"
    WEB[Public site]
    PP[Patient portal]
    LP[Lab console]
    AP[Admin console]
    DS[Design system]
  end

  subgraph "Supabase (managed)"
    AUTH[GoTrue Auth<br/>email + TOTP MFA]
    API[PostgREST<br/>tables, views, RPC]
    RT[Realtime<br/>notifications]
    ST[Storage<br/>private lab documents]
    EF[Edge Functions<br/>privileged + outbox drain]
    DB[(PostgreSQL 15+<br/>RLS, triggers, pgTAP)]
  end

  MAIL[Transactional email<br/>Resend / SES]
  SENTRY[Sentry]
  GH[GitHub Actions]

  P & LO & AD --> WEB & PP & LP & AP
  WEB & PP & LP & AP --> AUTH
  WEB & PP & LP & AP --> API
  PP & LP & AP --> RT
  LO --> ST
  API --> DB
  EF --> DB
  EF --> MAIL
  ST --> DB
  WEB & PP & LP & AP --> SENTRY
  GH -->|migrations, deploy| API
```

**Trust boundaries:** browser (untrusted) → Supabase (trusted, authenticated) → Postgres (authoritative). Edge Functions are trusted but *not* exempt from validation: they run with service role, so they must re-verify authorization themselves.

## 3. Layered model

| Layer | Location | Rule |
|---|---|---|
| Presentation | `src/features/*/components`, `src/components/ui` | Renders props, no data fetching, no business rules |
| Application | `src/features/*/hooks`, `src/features/*/api` | TanStack Query hooks, mutation orchestration, cache invalidation, user-facing error mapping |
| Domain contracts | `src/features/*/schemas`, `src/shared/schemas` | Zod schemas shared by forms *and* RPC payload validation |
| Data access | `src/lib/supabase.ts` + `features/*/api/*.ts` | The only place that talks to Supabase |
| Persistence & policy | `supabase/migrations` | Schema, constraints, indexes, RLS, RPCs, triggers |
| Privileged integration | `supabase/functions` | `notification-outbox-drain` (service-role-only email delivery); admin bulk jobs remain unbuilt |

Dependency direction is strictly downward. A component importing from `api/` is a code smell; a hook importing from `components/` is a bug.

## 4. Request data flow

### 4.1 Read (search)

```mermaid
sequenceDiagram
  participant U as Browser
  participant Q as TanStack Query
  participant P as PostgREST
  participant V as v_public_lab_tests (security_invoker)
  participant R as RLS policies
  U->>Q: useTestSearch(filters)
  Q->>P: GET /rest/v1/rpc/search_test_offers
  P->>R: SET LOCAL role authenticated
  R->>V: row filter (verified + active only)
  V->>P: rows
  P-->>Q: JSON
  Q-->>U: cached, keyed by filter set
```

The view is `security_invoker`, so RLS on base tables applies. A `security definer` view here would silently bypass tenancy — explicitly forbidden (ADR-004).

M5 adds two sibling RPCs (`search_test_summaries`, `search_laboratories`) with the same contract. Each returns the page plus `total_count`, so a page section makes one call and "show more" reuses the same query key with a larger offset — no fetch inside a card loop. The client never re-sorts or re-filters a result set it was given: the SQL `ORDER BY` is the order the user sees, which is what makes the paise-exact price gate testable. Filter objects live in `features/discovery/searchParams.ts` and round-trip through the URL so a comparison can be shared. Location is an explicit user action; without coordinates the RPC returns null distances and uses its stable price/name fallback (ADR-017).

### 4.2 Write (booking creation)

```mermaid
sequenceDiagram
  participant U as Patient
  participant F as Booking form
  participant RPC as create_booking() SECURITY DEFINER
  participant DB as Postgres
  U->>F: submit
  F->>F: Zod validate (UX only)
  F->>RPC: payload + client_request_id
  RPC->>RPC: auth.uid() present? email verified?
  RPC->>DB: SELECT lab, lab_tests FOR SHARE
  Note over RPC,DB: lab verified+active, tests available,<br/>home-collection radius, slot valid
  RPC->>DB: compute total from DB prices
  RPC->>DB: INSERT booking + items + history + outbox (one tx)
  DB-->>RPC: booking_number
  RPC-->>F: {booking_id, booking_number, total}
  F-->>U: confirmation screen
```

Idempotency: `unique (patient_id, client_request_id)`. A retry returns the existing booking rather than erroring.

### 4.3 Status transition

`transition_booking()` locks the booking row (`FOR UPDATE`), resolves the actor's relationship to the lab, checks a static transition matrix, writes `booking_status_history`, sets timestamps, enqueues notifications — one transaction. Direct `UPDATE bookings SET status` is **not granted** to `authenticated` (ADR-003).

### 4.4 Engagement and dashboards

```mermaid
sequenceDiagram
  participant U as Patient / lab member / admin
  participant Q as TanStack Query
  participant RPC as Postgres RPC
  participant R as RLS + memberships
  participant N as notifications

  U->>Q: dashboard / review / complaint action
  Q->>RPC: get_*_dashboard, submit_*, moderate_*, triage_*
  RPC->>R: auth.uid(), lab membership or admin+aal2
  R-->>RPC: allow / FORBIDDEN / MFA_REQUIRED
  RPC->>RPC: atomic write + audit + notification enqueue
  RPC-->>Q: live aggregates or id
  N-->>Q: Realtime row change (optional)
  Q->>Q: invalidate dashboard, reviews, complaints, labs
```

Reviews and complaints are written only by definer RPCs; direct tables are `SELECT`-only for client roles. BEFORE INSERT triggers apply the shared daily rate limit to those tables, and AFTER triggers audit role changes and account erasure, so a future write path cannot skip either control (ADR-021). Dashboard functions are `security invoker`, so tenancy is checked by RLS and an explicit membership/admin guard before any aggregate runs. Realtime is an optimisation: an RLS-filtered channel invalidates the same query keys that a normal refetch uses, so a disconnected socket does not lie to the user (ADR-020). The 30-day chart is a hand-rolled SVG derived from the RPC's daily series; no chart library ships in the initial bundle.

## 5. API surface strategy

We deliberately avoid a custom Node API server for MVP.

| Need | Mechanism | Rationale |
|---|---|---|
| Public catalog reads | PostgREST on `security_invoker` views | RLS is the filter; no duplicated authorization code |
| Public search / comparison | `security invoker` RPCs over those views, one call per page section | RLS stays authoritative; no N+1, no client-side re-sorting (ADR-017) |
| Own-data reads (bookings, notifications) | PostgREST on tables | RLS covers it; fewer moving parts |
| Price-book and package writes | `SECURITY DEFINER` RPC (`bulk_upsert_lab_tests`, `save_test_package`, `delete_lab_test`) | Manager check, two-pass validation, whole-batch rollback, trigger audit (ADR-016) |
| Multi-step / invariant-critical writes | Postgres RPC (`SECURITY DEFINER`) | Atomic, testable with pgTAP, no network round-trip races |
| Admin operations | `SECURITY DEFINER` RPCs behind `private.require_admin()`; direct catalogue/app-settings writes gated by an AAL2 RLS policy | The AAL2 check lives in Postgres, not in a route guard; read-only admin views stay available at `aal1` (ADR-019) |
| Admin bulk operations | RPC + Edge Function for long jobs | RPC for transactional core, function for orchestration/exports |
| Email delivery | `notification-outbox-drain` Edge Function claiming `notification_outbox` via service-role RPCs | Retries, secrets, provider isolation; `verify_jwt` plus an explicit role check |
| Account deletion | `delete_my_account()` RPC | Requires a fresh password-created session, then anonymises, bans and revokes sessions inside Postgres; no service-role secret in the request path (ADR-014, ADR-022) |
| Engagement writes | `submit_review`, `moderate_review`, `submit_complaint`, `assign_complaint`, `set_complaint_status`, staff RPCs | One atomic transaction per trust-affecting action, with audit rows and notifications |
| Dashboards / public reviews | `get_patient_dashboard`, `get_lab_dashboard`, `get_admin_dashboard`, `get_lab_reviews` (`security invoker`) | Live SQL aggregates and visible-only public data; no mock metrics (ADR-020) |
| Notification updates | Realtime channel + TanStack Query invalidation | RLS-scoped push is faster, but the cached query is the source of truth |

**Why not Axios?** `supabase-js` already provides typed transport, auth header management, and Realtime. Adding Axios would mean re-implementing token refresh and error shapes for no benefit. Documented deviation from the suggested stack (ADR-007). Axios may return only if we add a third-party REST integration.

**Why not a Node BFF?** It would move authorization out of RLS into application code — the exact failure mode we are designing against. Revisit only when a non-Postgres integration dominates.

## 6. Frontend architecture

- **Router:** React Router 7 in *library mode* (`createBrowserRouter`), lazy route modules, route-level error boundaries.
- **Server state:** TanStack Query only. No `useEffect` fetching. Query keys centralised in `features/*/api/keys.ts`.
- **Session state:** one `AuthProvider` exposing `{user, profile, roles, labMemberships, status}`; roles are a **UI hint**, re-verified server-side.
- **Forms:** controlled React forms with Zod parsing before RPC calls; the same schema family describes the payload the database revalidates.
- **Styling:** Tailwind 4 with `@theme` tokens; no ad-hoc hex values in components.
- **Accessibility:** Radix-based primitives behind our own `components/ui` wrappers (focus management, ARIA done once).
- **Motion:** Framer Motion limited to route transitions and feedback; respects `prefers-reduced-motion`.
- **SEO:** `usePageMeta` owns title, description, robots, canonical, Open Graph/Twitter tags and per-page JSON-LD. Canonical defaults to the pathname, never the query string; filtered result pages are `noindex`. `robots.txt` and `sitemap.xml` are static, with `npm run sitemap:generate` adding canonical test and verified laboratory URLs from anon-only reads (ADR-006, ADR-017).

### Route map

```
/                          public home
/about /how-it-works /contact /privacy /terms
/laboratories              directory (server-side filters in the URL)
/laboratories/:slug        lab profile: prices, packages, hours, contact
/tests                     canonical test directory (query + category)
/tests/:slug               test detail + price comparison (query, area, price, home, sort)
/search?q=                 unified test + laboratory search
/signin /signup /verify-email /forgot-password /reset-password /auth/callback
/book/:labId               booking wizard (auth required; items → details → review)
/dashboard                 patient dashboard (auth required, live aggregates)
/notifications             notification centre (Realtime + cached query)
/complaints                patient complaint submit and tracking
/bookings                  patient booking requests (auth required)
/bookings/:bookingId       booking detail, price snapshot, status timeline, cancel, review after completion
/lab                       laboratory dashboard (guarded: signed in; membership per lab)
/lab/new                   create a draft
/lab/:labId/*              console (guarded: active lab membership)
  overview, analytics, profile, operations, verification, tests (prices), packages
/lab/:labId/bookings       lab inbox: confirm, reject, complete, cancel
/lab/:labId/reviews        lab review inbox
/lab/:labId/complaints     complaints about this lab
/lab/:labId/staff          owner-only roster management
/admin/*                   admin console (nav guard: admin role; writes require aal2 in Postgres)
  dashboard, verifications, verifications/:id, labs, catalog, complaints, reviews, security (TOTP)
```

Guard components are UX only; every route's data is protected by RLS/RPC independently.

## 7. Error handling contract

All RPCs raise errors with a stable `SQLSTATE`-adjacent code in `MESSAGE` and a machine-readable `DETAIL`:

The canonical mapping is `src/lib/errors.ts`; this table is the design summary.

| Code | Meaning | UI behaviour |
|---|---|---|
| `AUTH_REQUIRED` | No session | Redirect to login, preserve intent |
| `EMAIL_UNVERIFIED` | Session but unverified | Banner + resend |
| `INVALID_CREDENTIALS` | Bad email/password | Generic sign-in error, no account enumeration |
| `LINK_EXPIRED` | Invalid, used or expired email link | Offer a fresh link |
| `FORBIDDEN` | Actor lacks permission | 403 page, no data leak |
| `NOT_FOUND` | Missing or invisible row | Generic 404 (never distinguish) |
| `INVALID_INPUT` | Validation failed | Field-level errors from `DETAIL` JSON |
| `VALIDATION_FAILED` | Multi-field validation failed | Highlight every reported item |
| `CONFLICT` | Illegal transition / duplicate | Inline explanation + refresh |
| `RATE_LIMITED` | Throttled | Retry-after message |
| `MFA_REQUIRED` | Admin write without `aal2` | Link to `/admin/security` |
| `REAUTH_REQUIRED` | Erasure without a fresh password session | Ask for the password again |
| `INTERNAL` | Unexpected | Generic message; raw detail stays in logs |

No raw Postgres messages reach the UI (information disclosure). The client maps codes; unknown codes become `INTERNAL`.

## 8. Configuration and environments

| Env | Frontend | Backend | Data |
|---|---|---|---|
| local | `http://localhost:5173` | `supabase start` (Docker) | seeded fixtures |
| staging | `staging.labscout.in` | Supabase project `labscout-staging` | synthetic |
| production | `labscout.in` | Supabase project `labscout-prod` | real |

`src/lib/env.ts` parses `import.meta.env` with Zod at boot and throws on missing/invalid values — fail fast, never `undefined` URLs. Only `VITE_*` public values exist client-side. Server secrets (`RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) live only in Edge Function secrets.

## 9. Observability

- **Frontend:** Sentry (errors + performance traces, PII scrubbing on), Web Vitals via `web-vitals`.
- **Backend:** Supabase logs + `pg_stat_statements`; slow query review weekly; `pg_cron` job alerts on outbox backlog and stuck pending bookings.
- **Audit:** `audit_logs` is the business-level observability layer.
- **Health:** uptime probe on `/` and on a lightweight `select 1` RPC.

## 10. Scaling path (designed, not built)

| Trigger | Action |
|---|---|
| Search p95 > 400ms | Add covering indexes → materialised `lab_offer_stats` → read replica for search |
| >100k lab_tests | Keyset pagination everywhere, partial indexes per city |
| >3 cities | `city_id` partitioning of discovery views, per-city sitemaps |
| Email volume | Batch outbox drain, provider webhooks for bounces |
| Geo routing | PostGIS `ST_DWithin` already in place; add `geography` GiST index at launch |

## 11. Folder structure

```
labscout/
├─ src/
│  ├─ app/
│  │  ├─ router.tsx
│  │  ├─ providers.tsx
│  │  ├─ guards/            RequireAuth, RequireRole (MFA enforced in Postgres, not here)
│  │  ├─ layouts/           PublicLayout, LabConsoleLayout, AppLoading
│  │  └─ error/             RouteError, NotFound, Forbidden
│  ├─ features/
│  │  ├─ auth/              api, components, hooks, schemas, pages
│  │  ├─ labs/              schemas, api, hooks, components, pages (+ pages/admin)
│  │  ├─ home/              landing page
│  │  ├─ legal/             privacy notice
│  │  ├─ design-system/     dev-only surface, excluded from production builds
│  │  ├─ catalog/           canonical search, price grid, packages, admin catalogue CRUD
│  │  ├─ search/            unified search (pages live under discovery/)
│  │  ├─ bookings/          schemas, api, hooks, status badge, patient + lab pages
│  │  └─ engagement/        dashboards, reviews, complaints, notifications, staff, MFA (api, hooks, pages)
│  ├─ components/
│  │  ├─ ui/                button, input, textarea, select, dialog, badge, toast…
│  │  └─ feedback/          EmptyState, ErrorState, Skeleton live under ui/ for now
│  ├─ lib/                  supabase.ts, query-client.ts, env.ts, format.ts, errors.ts, forms.ts, cn.ts
│  ├─ shared/               hand-written types until `db:types` can run, constants, schemas
│  ├─ styles/               index.css (@theme tokens)
│  ├─ test/                 Vitest setup
│  └─ main.tsx
├─ supabase/
│  ├─ migrations/           _init, _identity, _account_lifecycle, _avatars_storage, _laboratories, _lab_documents_storage, _catalog, _search, _bookings, _engagement
│  ├─ functions/            notification-outbox-drain (service role + Resend)
│  ├─ tests/                pgTAP: identity_rls, account_lifecycle, laboratory_onboarding, catalog_pricing, discovery_search, bookings, engagement
│  ├─ seed.sql              local only (demo owner, patient, isolated E2E admins, canonical catalogue)
│  └─ config.toml
├─ e2e/                     Playwright specs + fixtures
├─ docs/                    this documentation set
├─ .github/workflows/       ci.yml
└─ public/
```

**Rule:** a feature folder owns its API calls, hooks, schemas and pages. Cross-feature reuse moves code to `components/ui` or `lib`, never into another feature.

## 12. Architectural decisions

Full ADRs in `ADR.md`. Summary:

| ADR | Decision |
|---|---|
| 001 | Supabase as backend platform; no custom API server for MVP |
| 002 | Canonical `diagnostic_tests` separate from `laboratory_tests` pricing |
| 003 | Booking state changes only via `SECURITY DEFINER` RPC, never direct UPDATE |
| 004 | Public read models are `security_invoker` views, never `security_definer` |
| 005 | Money stored as integer paise (`bigint`), never float |
| 006 | SPA now, prerender/SSR for public routes before SEO investment |
| 007 | No Axios; `supabase-js` is the transport |
| 008 | Roles = global capability; authority = per-lab membership row |
| 009 | Verification is a versioned submission with documents, not a boolean flag |
| 010 | Notifications use a transactional outbox, not inline email calls |
| 011 | Account deletion anonymises and retains bookings; it never cascades |
| 012 | Zod schemas are shared between forms and RPC payloads |
| 013 | Initial JS budget is 250 KB gzip |
| 014 | Account erasure is a `SECURITY DEFINER` RPC, not an Edge Function |
| 015 | Uploads are evidence; the submission RPC trusts storage metadata, not the client |
| 016 | Price-book and package writes are RPC-only; price audit is trigger-backed |
| 017 | Public search lives in invoker-rights RPCs, one call per page section |
| 018 | Booking slots come from lab hours in Asia/Kolkata; SLA/cutoff live in public app settings |
| 019 | Admin MFA is enforced by an AAL2 assertion in Postgres; enrolment UI is only the onboarding path |
| 020 | Engagement dashboards are live invoker-rights aggregates; Realtime is an optimisation and charts are hand-rolled SVG |
| 021 | Rate limits and the last audit rows are enforced by table triggers in Postgres, not by RPC discipline |
| 022 | Erasure requires a fresh password-created session checked in Postgres, not an email nonce or a client assertion |
