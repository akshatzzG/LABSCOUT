# Architecture Decision Records

Format: one record per decision — context, decision, consequences, alternatives rejected.
Records are immutable once accepted; superseding decisions get a new number.

---

## ADR-001 — Supabase as the backend platform, no custom API server for MVP

**Status:** Accepted

**Context.** The product needs Postgres, auth, file storage, and realtime. A Node/NestJS API would duplicate what PostgREST already provides and would move authorization into hand-written middleware — the most common source of IDOR bugs in marketplace apps.

**Decision.** Use Supabase (Postgres + GoTrue + PostgREST + Storage + Realtime + Edge Functions). No separate Node service in MVP.

**Consequences.**
- Authorization lives in RLS, tested with pgTAP — one enforcement point for every client.
- Multi-step invariants must be written as Postgres functions (`SECURITY DEFINER`), not TypeScript services.
- Vendor coupling: mitigated by keeping all schema and logic in SQL migrations.
- Complex orchestration (email, exports) uses Edge Functions, not a general-purpose API.

**Rejected.** Custom Express/Nest API (duplicates RLS, slower to build); Hasura (extra layer, weaker migration ergonomics); Firebase (poor relational fit for price comparison).

---

## ADR-002 — Canonical `diagnostic_tests` separate from `laboratory_tests` pricing

**Status:** Accepted

**Context.** A CBC is a CBC. If every lab creates its own "CBC" row, price comparison, search, and deduplication become impossible.

**Decision.** Admin-curated `diagnostic_tests` (one row per real test) + `laboratory_tests` (lab's price/availability, unique per lab+test).

**Consequences.**
- Price comparison is a simple indexed join and sort.
- Labs cannot invent duplicate test identities; they select from the catalog and may request additions.
- Catalog curation becomes an operational responsibility (admin).
- Test synonyms must be maintained (`aliases[]`) for search quality.

---

## ADR-003 — Booking status changes only via `SECURITY DEFINER` RPC

**Status:** Accepted

**Context.** Status is the heart of the product. Allowing `UPDATE bookings SET status` from the client means the state machine, history, and authorization can each be bypassed independently.

**Decision.** `authenticated` has **no** UPDATE policy on `bookings`. `transition_booking()` owns the matrix, locking, history, notifications, and audit. A trigger (`guard_booking_status`) rejects status writes that lack the RPC's session flag.

**Consequences.**
- One code path to test, one place to reason about concurrency.
- New transitions require a migration (intentional friction).
- Client must model errors as typed codes (`CONFLICT`, `FORBIDDEN`).

**Rejected.** Client-side state machine + RLS-only checks (race conditions, no history guarantee); database trigger with no RPC (harder to return rich errors).

---

## ADR-004 — Public read models use `security_invoker` views

**Status:** Accepted

**Context.** In PostgreSQL 15+, views are `security_definer` by default. A definer view over `laboratory_tests` would return unverified labs' prices to anonymous users regardless of RLS.

**Decision.** Every view exposed to PostgREST declares `with (security_invoker = true)`.

**Consequences.**
- RLS remains the single filter; views are convenience, not authority.
- Slight per-query planning cost; acceptable at our scale.
- Reviewers must check this flag in every view PR; a pgTAP test asserts anonymous users cannot see unverified labs through the view.

---

## ADR-005 — Money as integer paise (`bigint`)

**Status:** Accepted

**Context.** Floating-point money produces rounding drift and fails equality checks (`total = subtotal - discount + fee`).

**Decision.** All amounts are `bigint` paise; the UI formats via `Intl.NumberFormat('en-IN', { style:'currency', currency:'INR' })`. Arithmetic invariants are CHECK constraints.

**Consequences.**
- Exact arithmetic end to end.
- Developers must never write `price / 100` without `Math.round` discipline; a shared formatter is the only conversion point.
- If commissions/tax arrive later, they are computed in integer paise with explicit rounding rules.

---

## ADR-006 — SPA now; prerender/SSR for public routes before SEO investment

**Status:** Accepted (with a known limitation)

**Context.** Lab and test pages are SEO-valuable. A pure SPA renders nothing for crawlers without JS. React Router 7 framework mode would give SSR but adds cookie-based auth complexity and a Node runtime.

**Decision.** Ship MVP as a Vite SPA with React Router library mode. Before any marketing spend, prerender the public marketing/test/lab routes (static generation at build time or a small SSR edge worker). Authenticated app stays client-only.

**Consequences.**
- Fastest path to a working marketplace with the simplest auth model.
- SEO is a launch blocker for *public acquisition*, tracked as a milestone item, not an afterthought.
- Route structure must keep public and authenticated trees separate so prerendering stays tractable.

---

## ADR-007 — No Axios; `supabase-js` is the transport

**Status:** Accepted (deviation from suggested stack)

**Context.** Axios was suggested "where appropriate". `supabase-js` already handles auth headers, token refresh, typed queries, and realtime.

**Decision.** Do not add Axios. Use `supabase-js` exclusively; TanStack Query wraps it for caching.

**Consequences.** One HTTP layer, one error shape, no duplicated refresh logic. Axios returns only if we integrate a non-Supabase REST service.

---

## ADR-008 — Global roles vs per-lab membership

**Status:** Accepted

**Context.** A `lab_owner` role alone cannot express "owner of Lab A but staff at Lab B", and using it as the authorization check creates cross-tenant holes.

**Decision.** `user_roles` = account capability (routing/gating only). `laboratory_members` = authoritative per-lab relationship. All lab-scoped policies check membership.

**Consequences.**
- Wrong-lab access is structurally impossible, not merely discouraged.
- Inviting staff is a membership insert, not a role grant.
- Last-owner protection needs a trigger.

---

## ADR-009 — Verification as versioned submissions with documents

**Status:** Accepted

**Context.** A boolean `is_verified` flag records the outcome but not the evidence, reviewer, or reason. Disputes and audits become unanswerable.

**Decision.** `laboratory_verifications` (versioned) + `laboratory_documents` (storage metadata). `laboratories.status` is a denormalised current state derived from the latest decision.

**Consequences.**
- Full audit trail of who approved what, when, on which documents.
- Re-verification after document expiry is a new version, not a mutation.
- More tables and a stricter submit RPC; worth it for a trust-critical flow.

---

## ADR-010 — Transactional outbox for notifications

**Status:** Accepted

**Context.** Sending email inline in a booking transaction means a provider outage rolls back the booking, or a rollback loses the email.

**Decision.** Domain writes insert `notifications` + `notification_outbox` rows in the same transaction. An Edge Function (cron, every minute) drains pending rows with retry/backoff and dead-lettering.

**Consequences.**
- Bookings never fail because email failed.
- At-least-once delivery: payloads must be idempotent (they carry ids, not state).
- Outbox backlog is a monitored metric.
- The M6 drain is `notification-outbox-drain`: `verify_jwt = true`, an explicit check for the service-role `Authorization` header, then `claim_notification_outbox()` → delivery → mark-sent/mark-failed RPCs. Client roles have no EXECUTE grant on those functions, and no provider key ships to the browser.

---

## ADR-011 — Account deletion anonymises, never cascades

**Status:** Accepted

**Context.** DPDP erasure rights conflict with retention of booking records. `on delete cascade` from `auth.users` would destroy booking history or fail on restrict.

**Decision.** `delete_my_account()` scrubs PII (`full_name`, `phone`, `email`), sets `profiles.deleted_at`, and the auth user is banned via an Edge Function. FKs are `on delete restrict`; bookings retain a non-identifying link.

**Consequences.**
- Legal traceability preserved; identity gone.
- Storage objects for that user are removed asynchronously.
- Analytics must exclude `deleted_at is not null` profiles.

---

## ADR-012 — Zod schemas shared between forms and RPC payloads

**Status:** Accepted

**Context.** Duplicated validation drifts: the form accepts what the RPC rejects (or vice versa), producing confusing errors.

**Decision.** A single schema per payload in `src/features/*/schemas`, used by React Hook Form and by the API function that builds the RPC body. Postgres constraints remain the final authority.

**Consequences.** Types are inferred from Zod, not hand-written. When the DB is stricter (e.g. regex), the schema must mirror it, and a test asserts parity for critical fields.

## ADR-013 — Initial JS budget is 250 KB gzip, not 200 KB

**Status:** Accepted

**Context.** The roadmap set a 200 KB gzip initial-JS budget while React 19, React Router 7, Supabase JS and Zod were still unmeasured. The first production build of the M1 shell measured 212 KB gzip, of which 100 KB is React + React DOM and 59 KB is the Supabase client. Both are irreducible for an authenticated SPA that talks to Postgres directly.

**Decision.** Raise the budget to 250 KB gzip initial. Vendor chunks are split (`react`, `supabase`, `data`) so an application change does not invalidate them, but the budget covers the sum, because a patient pays for all of it on first load.

**Consequences.** Any further increase needs a new ADR. The safety valve is route-level code splitting, not dropping auth or validation. If the budget is ever hit, the first candidates are moving Zod schemas behind the routes that need them and lazy-loading Supabase in signed-out flows.

## ADR-014 — Account erasure is a SECURITY DEFINER RPC, not an Edge Function

**Status:** Accepted

**Context.** Deleting an account has to do four things atomically: anonymise `public.profiles`, free the email address, revoke every session, and keep the profile row so existing (and future) bookings remain attributable to an anonymised party. `profiles.id` references `auth.users(id)` with `ON DELETE RESTRICT` precisely to stop a hard delete from orphaning that history.

The obvious implementation is an Edge Function holding the service-role key and calling GoTrue's admin `deleteUser`. That introduces a privileged secret into a request path for an operation Postgres can perform itself, and `deleteUser` still cannot cascade through the restricted FK without deleting booking history.

**Decision.** `public.delete_my_account()` is a `SECURITY DEFINER` function owned by the migration role. It anonymises the profile, rewrites `auth.users.email` and the email identity to a per-user tombstone (`deleted+<uuid>@deleted.invalid`), sets `banned_until = 'infinity'`, clears pending email-change state, deletes `auth.sessions` (refresh tokens cascade) and `auth.mfa_factors`, then returns.

**Consequences.**
- No service-role key exists in the web request path, and there is one fewer moving part to deploy.
- The function writes to GoTrue-owned tables. A GoTrue upgrade that renames a column breaks erasure, and the pgTAP suite is what catches it — the account-lifecycle suite asserts every row it touches.
- Freeing `auth.users.email` means the address can be registered again; the new account is a new id. That is deliberate: otherwise deleting your account would permanently reserve your email.
- An access token issued before erasure stays valid for up to one hour (the JWT lifetime). Refresh is impossible because the session row is gone, and `banned_until` blocks sign-in. Shortening that window means shorter-lived access tokens, a platform-wide trade-off, not an erasure-specific one.
- M8 added a database-side reauthentication gate: the RPC requires a JWT `session_id` that resolves to a live session created in the last five minutes (ADR-022). A stolen refresh token alone can no longer erase an account.
- Erasure is now audited by the `profiles.deleted_at` trigger added in ADR-021, so a future change to the RPC cannot silently drop the record.

---

## ADR-015 — Uploads are evidence; the submission RPC trusts storage, not the client

**Status:** Accepted

**Context.** Verification requires a registration certificate, owner identity and, when a GSTIN is claimed, a GST certificate. The browser uploads bytes to a private bucket, but a client can lie about a file's MIME type, size, path, or whether it uploaded anything at all. It can also call the submission RPC directly with paths it does not own.

**Decision.**
- Uploads go to `lab-documents/{laboratory_id}/draft/{uuid}.{ext}`. Storage policies scope inserts and deletes to active owners/managers of that laboratory and reads to any active member, checked through `private.is_lab_member`, with the first path segment parsed by `private.try_uuid` (a malformed segment fails closed).
- `submit_laboratory_for_verification` never trusts the client's metadata. It reads `storage.objects.metadata` for every supplied path, requires the path to sit under `p_lab`, re-checks MIME type and size, and only then inserts `laboratory_documents` rows in the same transaction that creates the verification version.
- Required-document rules live in the RPC, not the form: registration and owner identity always, GST certificate when `laboratories.gstin` is present. The client's checklist is a convenience that mirrors the same function, `requiredDocumentsFor`.
- The submission is validated twice: a pass that validates every item with nothing written, then a pass that writes. A partially valid submission leaves no rows and no version behind.
- There is no storage UPDATE policy and DELETE is blocked once a `laboratory_documents` row references the object. Evidence is append-only by construction; a correction is a new submission version.

**Consequences.**
- A forged MIME type or oversized file is rejected by the same rules the UI advertises. A submission missing required items raises `VALIDATION_FAILED` with the per-item gaps in `DETAIL`, so a caller that bypasses the checklist can still tell what is missing.
- The bucket must remain private; any future public URL or CDN in front of it bypasses the signed-URL review path and is a regression.
- Orphaned draft objects are possible if an owner uploads and never submits. A janitor job for unreferenced objects older than 30 days is deferred to M8.
- Reviewer access is read-only through five-minute signed URLs, and admin access is a separate policy, so laboratory membership is not required to review evidence.

---

## ADR-016 — Price-book and package writes are RPC-only, with trigger-backed price audit

**Status:** Accepted

**Context.** A price book is edited in bulk, often by a non-technical owner pasting a spreadsheet. Authorising a direct `UPDATE` through RLS would allow a valid session to change one row at a time, with no all-or-nothing guarantee and no consistent place to record why. It would also mean every foreign key, price ceiling and package rule has to be enforced twice: once in a policy and once in the console. The M4 gate requires a 50-row update to succeed atomically and a single invalid row to roll the whole batch back, which a sequence of PostgREST statements cannot promise.

**Decision.**
- `laboratory_tests`, `test_packages` and `package_tests` grant `SELECT` to `anon`/`authenticated` and no write privilege. The only write paths are `public.bulk_upsert_lab_tests`, `public.delete_lab_test` and `public.save_test_package`, all `SECURITY DEFINER` and all beginning with `private.require_lab_manager(p_lab)`.
- `bulk_upsert_lab_tests` validates every row in a first pass (test id, active catalogue row, duplicate detection, price/list-price/TAT bounds) and only then writes in a second pass. One failure raises before any row is touched. The cap is 500 rows.
- `save_test_package` checks every selected test against the lab's own price book, then replaces the package row and its `package_tests` set in one transaction. Composite foreign keys remain the last line of defence: a cross-lab or non-offered item cannot exist even if a future RPC forgets the check.
- Price and canonical-catalogue audit rows are written by `AFTER` triggers (`private.audit_lab_test_row`, `private.audit_catalog_row`), not by the RPC. The trigger classifies an update as `lab_test.price_changed` when either amount moved, `lab_test.merged` when the canonical test changed, and otherwise `lab_test.updated`. Writes that only refresh `updated_by`/`updated_at` are ignored.
- Canonical `test_categories`/`diagnostic_tests` stay admin-writable through RLS, because they are simple CRUD, but their grants are column-scoped and exclude `slug` and `search_vector`. The slug is generated by trigger.

**Consequences.**
- The gate is a property of the database: a caller cannot obtain a partial bulk update, a package with a foreign test, or a silent price change.
- A 500-row save emits one audit row per changed offer, so the cap is a performance decision, not a security one; measure it against a real price book before raising it.
- New price-book fields must be added to three places: the table, both validation and write passes, and the audit trigger's change detection. The pgTAP suite is what catches a missed one.
- `delete_lab_test` refuses to remove a test used by a package. Removing it from the package or marking it unavailable is the supported path, which keeps package membership explicit.
- Package savings are computed from current prices and are not frozen. Booking-time snapshotting arrives in M6, so an existing booking is never repriced by a later price book edit.

---

## ADR-017 — Public search lives in invoker-rights RPCs, one call per page section

**Status:** Accepted

**Context.** Public discovery has to do four things at once: tolerate a misspelled test name, compare the same canonical test across laboratories down to the paise, hide anything a visitor is not allowed to see, and stay fast on a phone. Doing that in the browser would mean fetching whole tables and filtering them in JavaScript — expensive, and a magnet for an N+1 pattern where every card fires its own query. Doing it in a `SECURITY DEFINER` function would make RLS irrelevant and let a crafted payload reach an unverified laboratory's prices. PostGIS is not installed in the local Supabase image, so a geography column cannot be the MVP distance mechanism.

**Decision.**
- Three `security invoker` functions own the public surface: `search_test_summaries`, `search_test_offers` and `search_laboratories`. They read M4's `security_invoker` views, so RLS on the base tables remains the authority. No dynamic SQL: sort keys are compared in `CASE` expressions and every bound parameter is a typed argument.
- Each function returns the page **and** `total_count`. A page section makes one RPC call, including "show more"; there is no query inside a render loop. Query keys include the full filter set, so TanStack Query caches each combination.
- Search uses `pg_trgm` similarity plus `ILIKE` over name, short name and aliases. A typo such as `complet blood count` resolves to the canonical CBC row without a client-side fuzzy library.
- Distances use a haversine expression over the primary address latitude/longitude, computed only when the visitor explicitly grants location. With no coordinates a `distance` sort falls back to the stable price/name order instead of pretending to know where the visitor is. Replacing this with `st_distance` is a later, local change to the same three functions, not a schema rewrite.
- Canonical test summaries come only from tests with at least one verified, available offer. A deactivated canonical test or category, or an unverified/suspended/archived laboratory, cannot surface through the directory, the comparison table or the card aggregate. The M4 card view is replaced in this migration so its counts match the published price view.
- The home page has no illustrative prices. Its search field navigates to the real test directory. Every public page sets its own meta tags and JSON-LD; filtered URLs canonicalise to the bare path unless a page explicitly opts into a query.

**Consequences.**
- The M5 gate is testable in SQL: the pgTAP suite asserts typo matching, paise-exact ordering and boundaries, the no-location fallback, and denial of draft/suspended offers — allow **and** deny, not one direction.
- Adding a filter means changing three layers together: the function signature and `WHERE`, the TypeScript argument type/wrapper, and the URL parser/serializer. The pgTAP suite and `searchParams` round-trip tests are the guard rails.
- `similarity > 0.25` is a starting threshold, not a tuned relevance model. Search quality must be rechecked against the real Indore catalogue before launch; the fallback is the canonical alias list, which is admin-curated.
- Haversine is accurate enough for city-scale ordering but does not replace a routing service or PostGIS spatial index. The number of public offers in one city is small enough for a sequential scan; revisit if the scan exceeds the p95 target.
- Filtered result pages are `noindex` and canonicalise to the bare path, so an unbounded query space cannot create duplicate indexed pages. Only stable test and laboratory profiles enter the sitemap generator.

---

## ADR-018 — Booking time semantics and platform configuration

**Status:** Accepted

**Context.** A booking is simultaneously a wall-clock appointment in Indore and a database row shared by patients, laboratories and background jobs. Fixed global slot tables would not respect each laboratory's own opening hours; storing local time in `timestamp` would break as soon as another timezone or daylight rule enters the system. The cancellation cutoff and pending-booking SLA also have to be configurable without a code deploy.

**Decision.**
- A slot is one hour long and must start on the hour and fit wholly inside a `lab_operating_hours` window. Slots are generated from the laboratory's own schedule; the server revalidates them in `create_booking`.
- Dates and slots are interpreted in Asia/Kolkata; all stored instants are `timestamptz`. The form's date helpers are explicitly zone-independent rather than relying on the device timezone.
- `app_settings.booking` is publicly readable and holds `sla_hours` (default 24) and `cutoff_hours` (default 4). The RPC reads the authoritative values; the client only uses them to hide impossible actions.
- Home collection requires an explicit "use my location" action and a geocoded primary lab address. Distance, radius and daily capacity are checked inside the RPC, never in the browser.
- `expire_stale_bookings()` is invoked by `pg_cron` every 15 minutes where available. If `pg_cron` is absent, an external scheduler must call the same service-role RPC; the migration does not fake a scheduler.

**Consequences.**
- No daylight-saving rule exists in India today, so a date plus an hour maps to one instant. Introducing a DST zone later requires IANA-zone handling in both the slot helpers and the SQL validator.
- A laboratory can change its weekly schedule without a migration; existing bookings keep their frozen date/slot and are never silently moved.
- Deployment must provide either `pg_cron` or an external scheduler. Without one, pending requests never expire and the SLA is only documented, not enforced.
- `canPatientCancel()` in the client is a UI convenience. The transition RPC is the only authority, so a stale tab cannot re-enable a cancelled booking.

---

## ADR-019 — Admin MFA is enforced in Postgres, not by a route guard

**Status:** Accepted

**Context.** Admin routes existed before M7, but `private.require_admin()` only checked the global `admin` role. A stolen password would therefore be enough to approve a laboratory, change the canonical catalogue or triage a complaint. A React route guard would be cosmetic: a caller can invoke a PostgREST RPC directly. Delaying the assertion until an enrolment UI existed would have left admin writes permanently unprotected.

**Decision.**
- `private.has_admin_mfa()` requires `private.is_admin()` **and** the JWT claim `aal = 'aal2'`. `private.require_admin()` raises `AUTH_REQUIRED`, `FORBIDDEN` or `MFA_REQUIRED` before any privileged write and is reused by every admin RPC, including the older verification/suspension/merge paths.
- Direct admin writes that do not go through RPCs — canonical categories, canonical tests and `app_settings` — use `has_admin_mfa()` in their RLS write policies. Read-only admin policies continue to use `is_admin()`, so an `aal1` admin can inspect the console and upgrade their session deliberately.
- TOTP enrolment and challenge live at `/admin/security` through GoTrue. Verification explicitly refreshes the session so the next RPC carries `aal2`; the UI never decides that a caller is trusted.
- `MFA_REQUIRED` is a typed client error with safe copy. Logging in as an admin without a verified second factor produces a recoverable message, not a generic internal failure.

**Consequences.**
- One database helper protects both old and new privileged writes; adding an admin RPC means calling `require_admin()`, not remembering a route guard.
- A freshly seeded admin cannot write until a factor is verified. E2E uses isolated seeded admins and computes TOTP from the displayed secret; tests must start from `db:reset` because a verified factor's secret cannot be shown again.
- Read policies deliberately remain available at `aal1`; enforcing MFA on reads would break the enrolment page itself.
- Postgres trusts the provider-issued `aal` claim. That is acceptable because only GoTrue signs session JWTs; a future custom auth layer would need a different proof.

---

## ADR-020 — Engagement dashboards use live invoker aggregates; Realtime is an optimisation

**Status:** Accepted

**Context.** M7 needed three portals to show operational truth without inventing metric rows or fetching whole tables into the browser. The existing schema already had RLS and per-lab membership helpers; duplicating those rules in client code or in `SECURITY DEFINER` functions would create a second, weaker authority. A chart library would also threaten the 250 KB gzip initial-JS budget (ADR-013).

**Decision.**
- `get_patient_dashboard()`, `get_lab_dashboard(uuid)` and `get_admin_dashboard()` are `security invoker` functions. They check `auth.uid()`, lab membership or admin role explicitly, then aggregate the real booking/review/complaint/notification tables. Empty results return zeroes and an empty series, never fixtures.
- `get_lab_reviews(uuid, integer)` is invoker-rights, returns only visible reviews for a verified lab, and exposes no patient identifier. `submit_review`, `moderate_review`, complaint triage and staff changes remain definer RPCs with audit rows and notifications.
- Notification Realtime adds `public.notifications` to `supabase_realtime` and filters on `user_id=eq.{uid}`. RLS still applies. A channel callback only invalidates TanStack Query keys; the cached query is the source of truth and keeps working without a socket.
- The 30-day volume/revenue chart is a small hand-rolled SVG component driven by the RPC's daily series. No chart dependency is added. Review/complaint/staff mutations invalidate engagement keys plus public/console lab rows, because reviews change denormalised ratings.

**Consequences.**
- The M7 gate is testable in SQL: pgTAP asserts real aggregates, the `completed` review gate, hidden-review visibility, complaint ownership and a Lab B member being denied Lab A's dashboard.
- Aggregate cost grows with data volume. Materialise only if p95 exceeds 400 ms on a real price book; do not pre-optimise with stale tables.
- Realtime can be unavailable without hiding data; updates may arrive on the next query refetch instead.
- Adding a metric means changing the SQL function, its TypeScript return type and the page's loading/empty/error states together. The SVG chart must stay accessible (labelled bars/table alternative) as it grows.

---

## ADR-021 — Rate limits and the last audit rows live in table triggers

**Status:** Accepted

**Context.** `SECURITY.md` documented a `private.rate_limit()` helper from M1, but M6 implemented the booking cap inline with an advisory lock and M7 shipped reviews and complaints without any daily cap. The client cannot be trusted to throttle: PostgREST RPCs are directly callable. Audit logging had a similar gap — role grants and account erasure were labelled as accepted gaps even though both are database writes.

**Decision.**
- `private.rate_limit_counters` stores one sliding-window row per `(scope, user)`. `private.rate_limit(scope, limit, window)` upserts it atomically (the row lock makes concurrent calls race-free), resets the window when it has elapsed and raises `RATE_LIMITED: <scope>` over the cap. Rejected attempts consume a slot.
- Reviews (5/day) and complaints (3/day) are capped by BEFORE INSERT triggers, not by calls inside `submit_review`/`submit_complaint`. A future write path that skips the RPC is still capped. Service/system writes with no JWT are skipped rather than rejected.
- `create_booking()` keeps its M6 advisory-lock counter (10/h, 3 open). Refactoring a committed, concurrency-tested RPC to use the new table would add risk without changing behaviour; the two mechanisms are both database-side and race-free.
- Role grants/revocations and account erasure are audited by AFTER triggers on `user_roles` and `profiles`. `private.write_audit()` now records a null `actor_role` when there is no JWT subject, instead of mislabelling system actions as patients.

**Consequences.**
- The documented limits are now real and testable in SQL; pgTAP probes the helper and asserts that review/complaint inserts consume separate counters.
- A blocked action still increments its counter, so a caller cannot get unlimited attempts by sending invalid payloads that never reach the insert.
- Internal counter rows are never exposed to API roles. They grow one row per active user per scope and need no purge job.
- Signed-URL document views remain unaudited: the storage API serves them without a SQL row read. Provider access logs are the only trail, and the risk is documented rather than hidden.

---

## ADR-022 — Erasure requires a fresh password sign-in

**Status:** Accepted

**Context.** ADR-014 correctly kept the erasure operation inside Postgres, but the original RPC checked only `auth.uid()`. A stolen refresh token could mint access tokens for an hour and destroy the account. Email-nonce reauthentication would be stronger, but a custom API to verify GoTrue's nonce would violate ADR-001 (no custom Node API) and place a privileged secret in the request path. GoTrue's password sign-in already creates a new server-side session with a timestamp that Postgres can read.

**Decision.**
- `delete_my_account()` reads the JWT `session_id`, requires it to match a live `auth.sessions` row for the caller, and requires that row's `created_at` to be within five minutes. A missing or unmatched session fails with `REAUTH_REQUIRED`, never with a weaker fallback.
- Tokens without a `session_id` claim fall back to `auth.users.last_sign_in_at`. GoTrue's required JWT claims include `session_id`, so this path exists for internal/service callers and test fixtures, not for browser sessions.
- The UI asks for the current password, calls `signInWithPassword()` immediately before the RPC, and aborts if no new session is returned (for example, an MFA challenge). The RPC remains the only authority; the UI cannot satisfy the gate by claiming freshness itself.
- The typed `REAUTH_REQUIRED` error is mapped to safe copy in `src/lib/errors.ts`; raw SQL and GoTrue details stay in the error's `details` field.

**Consequences.**
- Password knowledge is proven server-side and the proof is checked in the same transaction that anonymises the account. pgTAP covers fresh, stale and foreign-session denies plus the allow case.
- A stolen session that was itself created by a legitimate password sign-in can still erase the account for up to five minutes. That residual window is the trade-off for keeping the operation in Postgres without a custom API; it is recorded in `SECURITY.md`.
- Users with MFA factors may receive a challenge instead of a new session from password sign-in. The UI fails closed with `REAUTH_REQUIRED` rather than calling the RPC with the old token.
- Account erasure still revokes every session and MFA factor, and the ADR-021 trigger still appends the audit row.

---

## ADR-023 — Automated accessibility gates plus explicit keyboard semantics

**Status:** Accepted

**Context.** The M8 gate required WCAG 2.1 A/AA coverage, a mobile Lighthouse threshold, and a keyboard/focus pass. JSX lint rules and a global focus-visible stylesheet were already present, but they cannot prove that a rendered page is navigable, that a custom picker behaves like a combobox, or that client-side navigation resets focus. Screen-reader testing also cannot be automated, so the remaining risk must be named rather than implied away.

**Decision.**
- Add `@axe-core/playwright` to Playwright and fail on every WCAG 2.1 A/AA and best-practice violation on home, sign-in, privacy and the seeded public discovery/booking pages. Add executable keyboard, focus-visible, route-change-focus and reduced-motion assertions alongside the axe checks.
- Add `@lhci/cli` with `lighthouserc.json`: mobile performance and accessibility must each score at least 0.90 on home, search and a laboratory profile; best-practices and SEO are warnings. Reports are written to the ignored `reports/` directory.
- Implement WAI-ARIA semantics where the UI is custom rather than native: route changes move focus to `<main id="main" tabIndex={-1}>` (initial load remains untouched so the skip link is first), the catalogue picker is a real combobox/listbox with `aria-activedescendant`, and star ratings use roving-tabindex radio behaviour.
- Fix systemic semantics that axe and the audit found: single live-region strategy for toasts, full-page `h1` states, scoped/captioned tables, item-specific action names, an accessible data table behind the SVG chart, AA text/focus tokens, and the previously undefined status colour shades.

**Consequences.**
- Axe and Lighthouse are development-only tools; the initial JS budget in ADR-013 is unchanged.
- The suites are written but cannot be executed on this machine (no Playwright browsers or Docker). Documentation must say so until the 8d run proves them green.
- Automated tools do not replace a human screen-reader pass; that remains an explicit 8d task.
- The audit found pre-existing dev-only npm advisories in the Vitest chain, including two critical ones. Production dependencies audit clean; the dev advisories are triaged separately in 8d rather than silently accepted here.

