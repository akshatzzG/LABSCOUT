# LabScout API documentation

LabScout has **no custom Node API**. The browser talks to Supabase using `@supabase/supabase-js`: PostgREST for table/view reads, GoTrue for authentication, Realtime for notifications and Postgres RPCs for every invariant-critical write. The only Edge Function is internal and service-role-only. This document is the operational overview; [`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md) is the authoritative contract for table columns, enums and full RPC signatures, and the migrations are the source of truth.

## 1. Environments

| Environment | Web origin | API base |
|---|---|---|
| Local | `http://localhost:5173` | `http://127.0.0.1:54321` |
| Staging | `https://staging.labscout.in` | staging Supabase project URL |
| Production | `https://labscout.in` | production Supabase project URL |

The browser reads only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_ENV` and the optional public `VITE_SUPPORT_EMAIL`. The anon key is public by design. No service-role key, Resend key or database password may appear in a `VITE_` variable or in the browser bundle.

A single client is created in `src/lib/supabase.ts` with PKCE email flows and `detectSessionInUrl: false`; `/auth/callback` and `/reset-password` exchange links explicitly.

## 2. Authentication and authorisation

- Sign-in state comes from GoTrue; `AuthProvider` exposes the user, profile, roles and lab memberships to the UI.
- Global roles and lab memberships in the UI are **navigation hints only**. Every request is authorised again by RLS or by the called RPC.
- Anonymous reads are limited to verified, non-suspended catalogue and laboratory read models.
- Patient writes require a verified email. Privileged admin writes require the `admin` role **and** `aal2` from a TOTP factor; `private.require_admin()` enforces this in Postgres, not in a route guard.
- Account erasure requires a password-created session younger than five minutes (ADR-022).

## 3. Response and error contract

Successful PostgREST/RPC calls return typed rows from `src/shared/types/database.ts`. Errors are normalised by `src/lib/errors.ts` into an `AppError` with a stable code. Unknown errors collapse to `INTERNAL`; raw Postgres detail is retained for logging, never shown to the user.

| Code | Meaning |
|---|---|
| `AUTH_REQUIRED` | No session or session missing |
| `EMAIL_UNVERIFIED` | Session exists but email is not confirmed |
| `INVALID_CREDENTIALS` | Bad email/password pair |
| `LINK_EXPIRED` | Invalid, used or expired email link |
| `FORBIDDEN` | Actor lacks permission |
| `NOT_FOUND` | Missing or deliberately invisible row |
| `INVALID_INPUT` | Malformed value or failed database constraint |
| `VALIDATION_FAILED` | Multi-field validation failed; detail lists items |
| `CONFLICT` | Duplicate request or illegal state transition |
| `RATE_LIMITED` | Per-user/per-IP cap reached |
| `MFA_REQUIRED` | Admin write attempted without `aal2` |
| `REAUTH_REQUIRED` | Erasure attempted without a fresh password session |
| `INTERNAL` | Unknown failure |

RPCs raise these as message tokens such as `RATE_LIMITED: review_daily`; the client matches the prefix and keeps the actionable suffix where safe.

Money is always stored as integer paise in `bigint`; timestamps are `timestamptz` and displayed in Asia/Kolkata. Never send a formatted rupee string to the API.

## 4. Public read surface

| Purpose | Mechanism |
|---|---|
| Laboratory cards | `public.v_public_laboratory_cards` via PostgREST |
| Test directory | `public.v_public_test_summaries` via PostgREST |
| Test offers and prices | `public.v_public_lab_tests` via PostgREST |
| Canonical test search | `search_test_summaries(p_query, p_category, p_limit, p_offset)` |
| Price comparison | `search_test_offers(p_query, p_test, p_locality, p_min_price, p_max_price, p_home_collection, p_sort, p_lat, p_lng, p_limit, p_offset)` |
| Laboratory directory | `search_laboratories(p_query, p_locality, p_home_collection, p_sort, p_lat, p_lng, p_limit, p_offset)` |
| Public reviews | `get_lab_reviews(p_lab, p_limit)` |

All public views are `security_invoker` and all three search RPCs are `security invoker`, so RLS remains the only filter (ADR-017). A crafted request cannot expose a draft, suspended or archived laboratory's prices.

Example:

```ts
const { data, error } = await supabase.rpc('search_test_offers', {
  p_query: 'cbc',
  p_limit: 20,
  p_offset: 0,
});
```

## 5. Own-data reads

Patients read their bookings, booking items, status history, notifications, complaints and dashboards through PostgREST/RPC with RLS scoped to `auth.uid()`. Lab members read only their own laboratory's data; an RPC given another lab id raises `FORBIDDEN`. Admin reads stay available at `aal1`, but admin writes are refused until the session carries `aal2`.

Dashboards are live SQL aggregates, not cached or mocked data (ADR-020): `get_patient_dashboard()`, `get_lab_dashboard(p_lab)` and `get_admin_dashboard()`. Realtime notification updates are an optimisation; the TanStack Query cache remains authoritative if a channel drops.

## 6. Write surface

Every trust-affecting write is a `SECURITY DEFINER` RPC with an explicit authorization check and fully qualified names under `search_path = ''`. Client-supplied prices are ignored and recomputed from the database.

| Group | RPCs |
|---|---|
| Identity | `delete_my_account()` |
| Laboratory | `create_laboratory`, `save_laboratory_address`, `save_lab_operating_hours`, `laboratory_verification_gaps`, `submit_laboratory_for_verification`, `review_laboratory_verification`, `admin_set_laboratory_status` |
| Staff | `invite_lab_member`, `set_lab_member_role`, `set_lab_member_active` |
| Catalogue | `bulk_upsert_lab_tests`, `delete_lab_test`, `save_test_package`, `merge_diagnostic_tests` |
| Bookings | `create_booking`, `transition_booking`, `expire_stale_bookings` |
| Engagement | `submit_review`, `moderate_review`, `submit_complaint`, `assign_complaint`, `set_complaint_status`, `mark_all_notifications_read` |
| Internal outbox | `claim_notification_outbox`, `mark_notification_outbox_sent`, `mark_notification_outbox_failed` |

Important invariants:

- `create_booking(payload jsonb)` validates the user, rate limit, laboratory status, each price-book row, distance, slot, capacity and dates, then recomputes money and writes the booking, items, initial history, audit and outbox rows atomically. It is idempotent on `(patient_id, client_request_id)`.
- Booking state changes only through `transition_booking(booking_id, next, reason)`; the function locks the row, checks the actor matrix and appends history.
- `bulk_upsert_lab_tests` validates all rows before writing any, caps a batch at 500 and rolls the whole batch back on one bad row.
- `submit_review` requires the caller's own `completed` booking and a verified email. Reviews (5/day) and complaints (3/day) are rate-limited by database triggers, not just client checks.
- Admin mutations call `private.require_admin()`; a global role alone is never enough.
- Direct `INSERT`/`UPDATE`/`DELETE` grants are withheld from API roles for privileged tables, so a future client path cannot bypass these RPCs.

## 7. Internal Edge Function

`POST /functions/v1/notification-outbox-drain`

- Authorization: `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>`; `verify_jwt` is enabled and the function repeats the role check.
- Body: `{"limit":20}` (1–50, optional on POST).
- Effect: claims pending/failed outbox rows, sends each through Resend, then marks it sent or failed with backoff.
- Constraints: no browser may call it; no email provider call occurs inside a booking transaction.

## 8. Versioning and tests

The API changes only through a new forward-only migration in `supabase/migrations/`. Every change that affects authorisation or payload shape needs a pgTAP allow **and** deny case in `supabase/tests/`, an update to `DATABASE_SCHEMA.md`, and an ADR when the architecture decision changes. Generated TypeScript types belong in `src/shared/types/database.ts`; until `npm run db:types` can run on a machine with Docker, that file is a hand-maintained mirror and must be reviewed against migrations.

Run locally:

```bash
npm run db:start && npm run db:reset && npm run db:test
E2E_SUPABASE=1 npm run e2e
```

The suites are written but unexecuted on the development machine because Docker and Playwright browsers are unavailable. Do not treat this document as proof that they pass.
