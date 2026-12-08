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
| M7 | Dashboards, notifications, reviews, complaints, admin MFA | M6 | 5–6 | Live aggregates, review gate, cross-lab denial and AAL2 enforced |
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
- No route-level `RequireMfa` guard: navigation is only a hint. M7 added TOTP enrolment at `/admin/security` and moved the real `aal2` assertion into `private.require_admin()` in Postgres, where every admin write goes through it.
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
- Member invitations and staff management shipped in M7 through owner-only definer RPCs; the M3 last-owner trigger still protects the ownership invariant.
- Admin `aal2` assertion shipped in M7: all privileged RPCs and direct admin write policies now use `private.has_admin_mfa()`.
- Lab logo upload to the `avatars` pattern: still deferred; the profile accepts the field but no UI ships.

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
- Category icons and laboratory logo upload: still deferred; M7 shipped no storage or image work for them.
- Telling patients that a price changed on a saved offer: still deferred. M7 shipped the notification centre and in-app review/complaint updates, but no price-change event is queued yet. Booking-status notifications shipped in M6, and bookings snapshot their own price, so existing bookings are unaffected.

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
- Patient reviews shipped in M7. The profile now reads published reviews from `get_lab_reviews()` and shows an honest empty state when none exist.
- PostGIS geography column and index-backed distance: later milestone; haversine is sufficient for a single city (ADR-017).
- Lighthouse measurement: requires a running app and browser, unavailable on this machine.

**Gate:** Typo query returns the right canonical test; comparison sorted by price is correct to the paise; unverified lab unreachable; Lighthouse ≥90 perf/a11y on search and profile at mobile emulation.

**Status:** migration, seed fixtures, UI, 18 new unit assertions (`searchParams`, SEO, `OfferTable`) plus an updated home suite, and `supabase/tests/discovery_search.test.sql` (46 assertions) plus `e2e/discovery.spec.ts` are written. `npm run verify` is green. **The pgTAP suite and E2E flows have not been executed** (no Docker, no Playwright browsers), and the Lighthouse gate has not been measured. The local seed deliberately includes a draft laboratory with a ₹100 CBC offer: it must never appear in any public result.

**Risks:** Search relevance tuning (alias list and threshold are the lever); distance sort without location (explicit opt-in and fallback); N+1 via per-card queries (banned — one RPC per page section). Money must stay in integer paise from SQL to display; a rounded rupee on the comparison page is a gate failure.

---

## M6 — Booking engine

**Built**
- `20261118090700_bookings`: `app_settings.booking` (`sla_hours=24`, `cutoff_hours=4`), `notifications`, `notification_outbox`, bookings/items/status history, guarded state transitions, service-role outbox RPCs, RLS and an optional `pg_cron` sweep. Reviews and complaints shipped in M7 once their tables existed.
- `create_booking(payload jsonb)`: verified email + lab, `(patient_id, client_request_id)` idempotency, prices recomputed from the database (client amounts ignored), hourly slots inside lab-defined operating windows, home-collection radius and daily capacity checks, immutable item snapshots, and an atomic notification/outbox enqueue.
- `transition_booking(uuid, status, reason)` with `SELECT … FOR UPDATE`, a static transition matrix, authorization from lab membership or patient ownership, and append-only history. Direct `UPDATE bookings SET status` is rejected by a trigger.
- Patient UI: `/book/:labId` three-step wizard (items → details → review), `/bookings`, and `/bookings/:bookingId` with localised status history and cutoff-gated cancellation.
- Lab console: `/lab/:labId/bookings` inbox with confirm/reject/complete/cancel; reject and lab cancel require a reason of at least 10 characters.
- Discovery CTAs: "Book this test" on the comparison table and test detail, "Book"/"Book package" on the laboratory profile. The M5 "booking is not open" notices are gone.
- `notification-outbox-drain` Edge Function: `verify_jwt = true`, explicit service-role Authorization check, `claim_notification_outbox()` + mark-sent/mark-failed RPCs, Resend delivery, retry with backoff and dead-lettering. No provider key is visible to the browser.
- Seed adds a throwaway patient identity (`patient@labscout.test` / `labscout-patient-2026`) alongside owner/admin. The draft lab's ₹100 CBC offer stays invisible to search, prices, packages and bookings.

**Deferred**
- Payment collection and monetisation (open decisions D1/D2). The UI says plainly that LabScout does not collect payment; `payment_mode` is `pay_at_lab`.
- The exact cancellation window wording (open decision D3) and catalogue ownership (D6). The configured 4-hour cutoff is enforced by the RPC.
- `expire_stale_bookings()` is scheduled by `pg_cron` where the extension is available; otherwise an external scheduler must call the same service-role RPC every 15 minutes.
- Reviews, complaints and the Realtime notification centre shipped in M7. Lighthouse measurement still needs a running app and browser.

**Gate:** pgTAP + Playwright: full happy path; illegal transition rejected; two concurrent confirms → one succeeds; duplicate submit → one booking; manipulated price ignored; home collection outside radius rejected; pending booking expires; cancel after cutoff blocked.

**Status:** migration, `supabase/tests/bookings.test.sql` (49 assertions), `e2e/bookings.spec.ts`, UI, 11 new unit assertions and seed fixtures are written. `npm run verify` is green: 177 tests across 24 files, ~225.6 KB gzip initial JS (≤250 KB budget). **The pgTAP suite and E2E flows have not been executed** (no Docker, no Playwright browsers); the SQL was checked structurally with a static block-balance pass only.

**Risks:** Slot semantics ambiguity (fixed slots vs windows) — resolved as lab-defined operating windows with hourly slots in MVP; timezone handling (Asia/Kolkata everywhere, `timestamptz` storage). Email delivery remains at-least-once, so payloads carry ids and never mutable state. A suspended laboratory cannot receive bookings because `create_booking` rechecks status inside the RPC.

---

## M7 — Dashboards, notifications, reviews, complaints, admin MFA

**Built**
- `20261118090800_engagement`: `reviews`, `complaints`, notification-centre support, Realtime publication, owner-only staff RPCs, admin MFA gate and invoker-rights dashboard aggregates. No materialised or mock metric rows.
- Admin MFA: TOTP enrolment/challenge page at `/admin/security`; `private.require_admin()` raises `MFA_REQUIRED` unless the JWT carries `aal2`. The same helper gates every admin write RPC and the direct catalogue/app-settings write policies; read-only admin policies still use `is_admin()`.
- Patient dashboard (`/dashboard`) shows live booking counts, reviewable count, unread notifications, open complaints and the next appointment. `/notifications` adds Realtime invalidation with an RLS-scoped `user_id` filter and an ordinary query cache fallback.
- Lab dashboard (`/lab/:labId/analytics`) computes today's bookings, pending queue, average confirmation time, stale prices, open complaints, recent reviews and a 30-day volume/revenue estimate from booking snapshots. The chart is a hand-rolled SVG component, with no chart library.
- Admin dashboard (`/admin`) reports labs by status, booking funnel, verification queue, complaints SLA and hidden reviews; admin review moderation and complaint triage pages sit beside the existing verification/catalogue console.
- Reviews: `submit_review()` requires a verified email, ownership of the booking and `status = 'completed'`; one row per booking. A trigger recomputes `laboratories.rating_avg/rating_count` from source. `moderate_review()` requires an AAL2 admin and a ≥10-character reason to hide a review. Public profiles read `get_lab_reviews()` and show no patient PII.
- Complaints: `submit_complaint()` validates subject/description and any named lab or booking; `assign_complaint()` and `set_complaint_status()` are AAL2 admin RPCs with audit and patient notifications. Patients see their own complaints, lab members see complaints about their lab, admins see all.
- Staff management: invite an existing verified user, change role and deactivate through owner-only RPCs. The M3 trigger prevents removing the last active owner.
- All three portals implement loading skeletons, explicit error states and honest empty states. Cache invalidation covers engagement keys plus public/console lab rows after reviews change a rating.

**Gate:** Each dashboard renders real aggregates (no mock data) and has empty/loading/error states. Review cannot be submitted before `completed`. Staff member of Lab A cannot open Lab B's console (E2E + RLS test).

**Status:** migration, `supabase/tests/engagement.test.sql` (61 assertions after the M8 hardening additions), `e2e/engagement.spec.ts`, UI, schemas/hooks and updated admin E2E flows are written. AAL2 fixtures were added to the older pgTAP suites, and isolated seeded admin accounts let parallel E2E tests enrol separate TOTP factors. `npm run verify` is green and the initial JS stays under the 250 KB gzip budget. **The pgTAP suite and E2E flows have not been executed** (no Docker, no Playwright browsers); the SQL was checked structurally with a static block-balance pass only.

**Risks:** Aggregate query cost (materialise only if p95 > 400 ms on real data); TOTP secrets cannot be re-displayed after enrolment, so E2E requires `db:reset`; Realtime is an optimisation and must never be the only path to notification data.

---

## M8 — Hardening & QA

**Build**
- Accessibility: axe-core in Playwright, keyboard-only pass on all critical flows, focus-visible audit, screen-reader spot check, reduced-motion.
- Performance: route-level code splitting verified, initial JS ≤ 250 KB gzip (measured baseline after M1: 212 KB; the budget rose from the original 200 KB and must not rise again without an ADR), image optimisation, query `EXPLAIN` review of top 10 queries.
- Security: full pgTAP deny-suite, ZAP baseline on staging, CSP verification, dependency triage, secret scan.
- Error/empty/loading state audit across every route.
- Documentation: README, ARCHITECTURE, DATABASE_SCHEMA, SECURITY, API_DOCUMENTATION, DEPLOYMENT, CONTRIBUTING finalised.

**In progress (8a, database hardening):** `20261125110000_hardening` adds the shared atomic rate limiter (reviews 5/day, complaints 3/day via BEFORE INSERT triggers), audits role grants and account erasure, and stops labelling system actions as patients. ADR-021 records the trigger-based approach; `SECURITY.md` now distinguishes this from the M6 booking counter. pgTAP coverage grew to 61 assertions. Still unexecuted locally (no Docker).

**Done (8b, erasure reauthentication):** `20261125120000_reauth` requires a JWT session created by a password sign-in in the last five minutes; the confirmation panel asks for the current password, and the typed error is mapped in `errors.ts`. ADR-022 records the residual five-minute window. `account_lifecycle.test.sql` grew from 20 to 22 assertions with fresh/stale/foreign-session cases; the E2E deletion flow fills the new field. Still unexecuted locally (no Docker or browsers).

**Done (8c, accessibility and performance automation):** `e2e/a11y.spec.ts` runs axe (WCAG 2.1 A/AA + best-practice) on home, sign-in, privacy, the seeded laboratory directory/profile, price comparison and booking form, plus skip-link, route-change focus, keyboard and reduced-motion checks. `lighthouserc.json` gates mobile performance and accessibility at ≥90 on home, search and lab profile. The catalogue picker is now a real combobox/listbox, star ratings use roving-tabindex radios, and the audit's heading/table/live-region/action-name/contrast/focus-token gaps are fixed (ADR-023); five new Vitest cases cover the keyboard widgets. The suites are written but not executed locally (no browsers/Docker), and a human screen-reader spot check remains for 8d.

**Done (production-readiness hygiene):** CI pins gitleaks v8.30.1 and scans full committed history; strict header manifests ship for Netlify/Cloudflare Pages and Vercel without `unsafe-inline`; `DEPLOYMENT`, `API_DOCUMENTATION` and `CONTRIBUTING` now exist, and README/SECURITY/ARCHITECTURE were synced with the implemented error codes and scan/header state. These artefacts are written and statically checked, not yet verified on a deployed origin.

**Remaining:** full pgTAP/E2E/Lighthouse/security run (8d), including dependency triage and a manual screen-reader pass over inline confirmation panels and multi-step booking transitions, which the automated suite cannot certify.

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
