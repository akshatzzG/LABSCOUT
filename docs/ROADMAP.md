# LabScout — Development Roadmap

Nine milestones, each ending in a verifiable gate. No milestone is "done" because code compiles — the gate must pass.

Effort figures are indicative engineer-days for a single experienced developer and include tests and documentation.

---

## Milestone map

| M | Milestone | Depends on | Indicative effort | Gate |
|---|---|---|---|---|
| M0 | Foundation & toolchain | — | 2–3 | CI green on empty app; local Supabase up |
| M1 | Schema, RLS, pgTAP | M0 | 4–6 | All policy tests pass; types generated |
| M2 | Authentication & identity | M1 | 3–4 | Signup→verify→login→profile E2E |
| M3 | Lab onboarding & verification | M2 | 4–5 | Lab submits, admin approves, lab goes public |
| M4 | Catalog, pricing, packages | M3 | 4–5 | Owner updates 50 prices atomically |
| M5 | Public discovery & comparison | M4 | 5–6 | Compare same test across 3 labs with filters |
| M6 | Booking engine | M5 | 6–8 | Full lifecycle + concurrency + idempotency tests |
| M7 | Dashboards, notifications, reviews, complaints | M6 | 5–6 | All three portals operational |
| M8 | Hardening & QA | M7 | 5–7 | A11y audit, perf budget, security suite green |
| M9 | Production launch | M8 | 3–4 | Staging→prod migration, smoke tests, runbooks |

**Critical path:** M0 → M1 → M2 → M3 → M4 → M5 → M6. M7 can partly parallelise with M6 once the booking schema is stable.

---

## M0 — Foundation & toolchain

**Build**
- Vite 7 + React 19 + TypeScript (strict) + Tailwind 4 + React Router 7.
- ESLint (typescript-eslint, react-hooks, jsx-a11y), Prettier, EditorConfig.
- Vitest + React Testing Library + jsdom; Playwright skeleton.
- Supabase CLI project (`supabase init`), config.toml, local stack.
- Design tokens in `src/styles/index.css` (`@theme`): colour, spacing, radius, shadow, typography.
- `components/ui` primitives: Button, Input, Select, Textarea, Checkbox, Dialog, Table, Badge, Tabs, Toast, Skeleton, EmptyState, ErrorState.
- `lib/env.ts` (Zod-validated), `lib/supabase.ts`, `lib/query-client.ts`, `lib/errors.ts`, `lib/format.ts`.
- GitHub Actions `ci.yml`: install → lint → typecheck → unit tests → build.

**Gate:** `npm run verify` (lint + typecheck + test + build) passes in CI; `supabase start` healthy; Storybook-free component demo page renders tokens and primitives at 360px and 1440px.

**Risks:** Tailwind 4 + Vite 7 plugin churn; pinned versions and a smoke test on the design system page.

---

## M1 — Database schema, RLS, pgTAP

**Delivered (identity slice)**
- `20261118090000_init`: extensions (`pgcrypto`, `citext`, `pg_trgm`), `private` schema, every enum, `set_updated_at`, public `health_check()`.
- `20261118090100_identity`: `profiles` (1:1 with `auth.users`), `user_roles`, definer helpers, signup and email-sync triggers, RLS policies, explicit grants.
- pgTAP `identity_rls.test.sql`: 17 assertions covering allow **and** deny.
- Type generation script: `supabase gen types typescript --local > src/shared/types/database.ts`; until it can run, `src/shared/types/database.ts` is a hand-written mirror.
- Deferred to the milestones that own them: laboratory and catalog tables (M3/M4) and their seed data.

**Gate:** `supabase test db` green (allow + deny assertions per table/role); anonymous user cannot see non-verified labs through any view; types compile.

**Status:** migrations written and reviewed; **the gate has not been executed** because Docker is not installed on the development machine. See the root README for the exact commands.

**Risks:** RLS recursion; definer-view mistakes; enum migration friction. Mitigated by helpers and a checklist review of every policy.

---

## M2 — Authentication & identity

**Built**
- Signup (patient / lab owner) with consent capture, email verification, login, logout, password reset, session refresh (provider-side).
- `AuthProvider` + `useAuth`; `RequireAuth`, `RequireRole`; return-to-intent with an open-redirect guard.
- Profile page (name, phone, city, avatar), read-only email and consent evidence, role badges.
- Account erasure through `delete_my_account()` (ADR-014). No Edge Function: SQL performs the whole erasure atomically.
- Auth UI states: loading skeletons, unverified banner with resend cooldown, expired/invalid link, rate-limited, provider error messages mapped to safe copy.
- Private `avatars` bucket with per-user folder policies.

**Deferred**
- `RequireMfa` and TOTP enrolment move to M7: a guard without an enrolment flow is a dead end, and admin routes do not exist yet. Admin RPCs will assert `aal2` in Postgres when they land.
- DB-level rate limiting (M8); the provider's own limits apply for now.

**Gate:** Playwright: register → verify (via local mailbox) → login → update profile → delete account. pgTAP: unverified user cannot create a booking (forward-looking test). No auth token in any log.

**Status:** 37 unit assertions cover forms, guards, deletion confirmation and error mapping. The Playwright flow exists in `e2e/auth.spec.ts` but **has not been executed** (Docker and Playwright browsers are absent).

**Risks:** Email deliverability in local dev (Inbucket on port 54324); redirect URL allowlist misconfiguration.

---

## M3 — Laboratory onboarding & verification

**Built**
- `laboratories`, `laboratory_members`, `laboratory_addresses`, `lab_operating_hours`, `laboratory_verifications`, `laboratory_documents`, `audit_logs` with RLS for public, member and admin reads.
- Status is RPC-only: `create_laboratory`, `submit_laboratory_for_verification`, `review_laboratory_verification`, `admin_set_laboratory_status`. Column grants exclude `status`, so a manager cannot forge verification.
- Completeness gate in SQL: a primary address, at least one open day, Clinical Establishment registration, owner identity, and a GST certificate when a GSTIN is claimed. Gaps are returned per item, not as one opaque failure.
- Versioned verification: each submission creates `vN`; a rejection or change request allows a resubmission as the next version, and earlier versions and their evidence stay on record.
- Private `lab-documents` bucket (PDF/JPEG/PNG, 5 MB) scoped by the first path segment; the submission RPC re-reads stored object metadata rather than trusting the client, and referenced objects cannot be deleted.
- Owner console: dashboard, profile, address & hours, verification checklist, per-document upload, decision history with verbatim reviewer notes.
- Admin console: verification queue, evidence viewer via five-minute signed URLs, approve / reject / request changes with a mandatory 20-character note, and laboratory suspend / reinstate / archive with audit entries.
- Public directory and profile pages that read only verified, non-archived laboratories; suspension removes the listing and its address/schedule immediately.

**Deferred**
- PostGIS geography column and distance sort: M5, with the discovery queries that need them.
- Member invitations and staff management: M7. `laboratory_members` already models roles so the RPC can land later.
- Admin `aal2` assertion: M7, alongside TOTP enrolment (same reason as M2).
- Lab logo upload to the `avatars` pattern: M7; the profile accepts the field but no UI ships.

**Gate:** Lab submits with a missing document → blocked with per-document errors. Admin rejects → owner sees reason and can resubmit as v2. Verified lab appears in public directory; suspended lab disappears and cannot receive bookings. All decisions appear in `audit_logs`.

**Status:** database, UI and 131 unit assertions (including new lab-schema, status-badge and RPC error-mapping coverage) are written. `supabase/tests/laboratory_onboarding.test.sql` (44 assertions) and `e2e/labs.spec.ts` exist but **have not been executed**: Docker and Playwright browsers are absent. The seed now creates local-only owner and admin accounts so the E2E gate is one command once the tooling exists.

**Risks:** Document leakage through storage paths (covered by allow/deny policy tests); a reviewer approving evidence for the wrong legal entity (mitigated by showing legal name, registration number and GSTIN beside the files); public visibility regressions if a future read model bypasses RLS.

---

## M4 — Catalog, pricing, packages

**Built**
- `test_categories` and `diagnostic_tests`: generated `tsvector` + trigram indexes, admin-only writes through RLS and column grants, server-generated slugs, and an audit row for every catalog change. Deactivate instead of deleting.
- `laboratory_tests` (one offer per lab and canonical test), `test_packages` and `package_tests`. Composite foreign keys make a cross-lab package item or a test the lab does not sell impossible at the storage layer.
- Price-book and package writes are RPC-only: `bulk_upsert_lab_tests` (two-pass validation, max 500 rows, whole batch rejected on one bad row), `delete_lab_test` (refuses rows used by a package), `save_test_package` (replaces the item set atomically), `merge_diagnostic_tests` (admin dedupe, repoints offers and package items).
- Price changes are audited by a trigger rather than by the RPC, so every insert, update and merge records the old and new amounts even if a future definer path forgets to call `write_audit`.
- `search_diagnostic_tests`: trigram-assisted search over name, short name and aliases, invoker rights so RLS still applies.
- Public read models `v_public_lab_tests` and `v_public_laboratory_cards`, both `security_invoker`, hiding unverified, suspended, archived and unavailable rows.
- Owner console: tests & prices page with canonical search, editable grid, CSV-like paste and one atomic save; package builder with per-test prices, itemised total and saving.
- Admin console: category CRUD, canonical test CRUD and a merge panel.
- Seed catalogue (10 common tests in five categories) so a fresh `db reset` has something to price.

**Deferred**
- Patient-facing test detail and comparison pages: M5, where search and discovery live. The RPC and read model they will use are already in place.
- Distance sort and PostGIS geography: M5.
- Category icons and laboratory logo upload: M7, with the storage and image work.
- Telling patients that a price changed on a saved offer: M6, with notifications. Bookings snapshot their own price, so existing bookings are unaffected.

**Gate:** 50-row bulk update succeeds atomically; one invalid row rolls back everything. A package containing a non-offered test is rejected by the database. A price change is audited with old→new.

**Status:** database, UI and 148 unit tests are written (17 new for money conversion, price rows, CSV paste, packages and aliases). `supabase/tests/catalog_pricing.test.sql` (45 assertions) and `e2e/catalog.spec.ts` exist but **have not been executed**: Docker and Playwright browsers are absent. The seed now includes a canonical catalogue for the E2E flow.

**Risks:** The grid is dense for a non-technical owner; validate with three real owners before polishing. A 500-row save writes one audit row per changed offer, so the bulk path should be measured against a real price book before raising the cap. Package savings are derived from current prices, not frozen, so a later price change can make a package look better or worse until M6 snapshots offers at booking time.

---

## M5 — Public discovery & price comparison

**Built**
- `20261118090650_search`: `v_public_test_summaries`, `search_test_summaries`, `search_test_offers` and `search_laboratories`. All are `security_invoker`, return `total_count` with one page, and accept typed sort keys (no dynamic SQL). The M4 card view is replaced so its counts ignore deactivated tests and categories. ADR-017 records the design.
- Unified `/search` returning matching canonical tests and laboratories, with deep links to the filtered directories. `/tests` adds category filtering; `/laboratories` moves from client-side filtering to the server-side RPC with area, home collection, rating/name/distance sorts and "show more".
- Test detail (`/tests/:slug`): metadata, local price comparison table (desktop) and cards (mobile), paise-exact amounts, lowest-price badge, locality/price/home-collection filters, rating and opt-in distance sorts, pagination, honest booking notice and `MedicalTest` JSON-LD.
- Laboratory profile: verification and NABL badges, address with map link, hours, contact, offered tests with published prices, active packages with itemised totals, home-collection details, and `MedicalBusiness` JSON-LD.
- Home, how it works, about, contact, terms and privacy pages. The home page's illustrative price block is gone; its real search field opens the live directory. Filtered result pages are `noindex` and canonicalise to the bare path.
- `robots.txt`, a static `sitemap.xml`, and `npm run sitemap:generate` which adds active test and verified laboratory URLs using the anon key only.

**Deferred**
- Booking CTA and any checkout: M6. M5 states plainly that booking is not open and links to each laboratory's contact details.
- Patient reviews: M7. The `reviews` table does not exist yet, so the profile says reviews are not collected instead of showing an empty rating widget.
- PostGIS geography column and index-backed distance: later milestone; haversine is sufficient for a single city (ADR-017).
- Lighthouse measurement: requires a running app and browser, unavailable on this machine.

**Gate:** Typo query returns the right canonical test; comparison sorted by price is correct to the paise; unverified lab unreachable; Lighthouse ≥90 perf/a11y on search and profile at mobile emulation.

**Status:** migration, seed fixtures, UI, 18 new unit assertions (`searchParams`, SEO, `OfferTable`) plus an updated home suite, and `supabase/tests/discovery_search.test.sql` (46 assertions) plus `e2e/discovery.spec.ts` are written. `npm run verify` is green. **The pgTAP suite and E2E flows have not been executed** (no Docker, no Playwright browsers), and the Lighthouse gate has not been measured. The local seed deliberately includes a draft laboratory with a ₹100 CBC offer: it must never appear in any public result.

**Risks:** Search relevance tuning (alias list and threshold are the lever); distance sort without location (explicit opt-in and fallback); N+1 via per-card queries (banned — one RPC per page section). Money must stay in integer paise from SQL to display; a rounded rupee on the comparison page is a gate failure.

---

## M6 — Booking engine

**Build**
- Booking flow: select items → walk-in/home collection → date/slot → contact/address → review → submit.
- `create_booking` RPC with all validation, idempotency, price snapshot, capacity checks.
- Lab inbox: pending/confirmed tabs, confirm/reject/cancel/complete/no-show with reasons.
- Patient booking list + detail with timeline, cancel action gated by policy window.
- `transition_booking` with locking and matrix; `expire_stale_bookings` cron.
- Notification records + outbox drain Edge Function (email: created, confirmed, rejected, cancelled, completed).

**Gate:** pgTAP + Playwright: full happy path; illegal transition rejected; two concurrent confirms → one succeeds; duplicate submit → one booking; manipulated price ignored; home collection outside radius rejected; pending booking expires; cancel after cutoff blocked.

**Risks:** Slot semantics ambiguity (fixed slots vs windows) — resolved as lab-defined operating windows with hourly slots in MVP; timezone handling (Asia/Kolkata everywhere, `timestamptz` storage).

---

## M7 — Dashboards, notifications, reviews, complaints

**Build**
- Patient dashboard: upcoming/past bookings, quick rebook, notification centre (Realtime).
- Lab dashboard: today's bookings, pending queue, response-time metric, 30-day volume/revenue-estimate charts (from snapshots), price-staleness warning.
- Admin dashboard: labs by status, booking funnel, complaints SLA, verification queue depth.
- Reviews: post-completion prompt, one per booking, aggregate recomputation, moderation toggle.
- Complaints: patient submit, admin triage/assign/resolve, lab visibility of complaints about them.
- Staff management: invite existing user, role change, deactivate (last-owner protected).

**Gate:** Each dashboard renders real aggregates (no mock data) and has empty/loading/error states. Review cannot be submitted before `completed`. Staff member of Lab A cannot open Lab B's console (E2E + RLS test).

**Risks:** Aggregate query cost (materialise if p95 > 400ms), chart library bloat (use a light solution or hand-rolled SVG).

---

## M8 — Hardening & QA

**Build**
- Accessibility: axe-core in Playwright, keyboard-only pass on all critical flows, focus-visible audit, screen-reader spot check, reduced-motion.
- Performance: route-level code splitting verified, initial JS ≤ 250 KB gzip (measured baseline after M1: 212 KB; the budget rose from the original 200 KB and must not rise again without an ADR), image optimisation, query `EXPLAIN` review of top 10 queries.
- Security: full pgTAP deny-suite, ZAP baseline on staging, CSP verification, dependency triage, secret scan.
- Error/empty/loading state audit across every route.
- Documentation: README, ARCHITECTURE, DATABASE_SCHEMA, SECURITY, API_DOCUMENTATION, DEPLOYMENT, CONTRIBUTING finalised.

**Gate:** Security checklist signed off; zero high/critical findings; axe violations = 0 on primary flows; all DoD items from PRD §7 met.

---

## M9 — Production launch

**Build**
- Separate `labscout-staging` and `labscout-prod` Supabase projects; migration promotion via CI, never manual.
- Vercel/Netlify production deploy with env separation, HTTPS, HSTS, custom domain, preview deployments for PRs.
- Backups verified by an actual restore drill; PITR enabled if plan allows.
- Monitoring: Sentry, uptime checks, outbox backlog alert, stuck-pending alert, slow query review.
- Smoke test script run post-deploy (login, search, book, transition, notify).
- Launch runbook + rollback plan.

**Gate:** Staging smoke green; prod migration applied from CI; restore drill documented; on-call contacts published; first real lab onboarded end-to-end.

---

## Cross-cutting definition of done

A feature is complete only when all are true:

- [ ] Acceptance criteria from PRD met and demonstrated
- [ ] RLS policies written **and** tested for allow + deny
- [ ] Input validated at DB level, not just Zod
- [ ] Error, loading, empty, and success states implemented
- [ ] Responsive at 360 / 768 / 1024 / 1440
- [ ] Keyboard accessible, labelled, contrast-checked
- [ ] No `any`, no non-null assertion used to silence the compiler
- [ ] Unit/integration/E2E tests where the risk justifies it
- [ ] Audit entry for trust-affecting actions
- [ ] Documentation updated (schema doc if tables changed, ADR if a decision changed)
- [ ] No new console errors/warnings in the browser
- [ ] Reviewed against SECURITY.md threat table
