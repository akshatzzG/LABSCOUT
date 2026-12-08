# LabScout — Security Design & Threat Model

Status: design baseline. Every control listed as **MVP** must exist before launch; **Next** items are tracked, not silently dropped.

---

## 1. Security objectives

| # | Objective | Failure mode we are preventing |
|---|---|---|
| S1 | A user can only read/write their own personal data | IDOR via changed UUIDs in PostgREST queries |
| S2 | A lab member can only act on their own laboratory | Cross-tenant price/booking manipulation |
| S3 | Only admins perform trust decisions | Self-verification, privilege escalation |
| S4 | Booking prices cannot be influenced by the client | Under-payment, price tampering |
| S5 | Patient PII is never public or logged | Scraping, log leakage, insider misuse |
| S6 | Uploaded documents are not executable or publicly reachable | Malware hosting, document leakage |
| S7 | Abuse is rate-limited and auditable | Spam bookings, review bombing, enumeration |

## 2. Authentication

Delegated to Supabase GoTrue, configured deliberately:

| Control | Setting |
|---|---|
| Email + password | Enabled; 10 characters minimum enforced in `supabase/config.toml` and mirrored by the client schema. A short common-password blocklist exists; a real zxcvbn pass is M8 work and is not claimed |
| Email confirmation | **Required** before booking, complaint, or review (`mailer_autoconfirm = false`) |
| Password reset | Email link, single-use, 1h expiry |
| Session | JWT access token 1h, refresh token rotation enabled, reuse detection on |
| MFA | TOTP enrolment/challenge at `/admin/security`; admin writes require an `aal2` session. The check is in Postgres (`private.require_admin()`), not a route guard |
| Social login | Disabled for MVP (fewer account-takeover paths) |
| Leaked password protection | Enabled (HaveIBeenPwned check) |
| Signup enumeration | Generic "check your email" response regardless of whether the address exists |

Client storage: `supabase-js` persists the session in `localStorage`. This is XSS-sensitive, so the XSS controls in §7 are load-bearing, not optional. We do not roll our own cookie session.

Erasure is the one destructive action that re-prompts for the password. The UI calls `signInWithPassword()` immediately before the RPC, and `delete_my_account()` checks in Postgres that the JWT's `session_id` names a live session created in the last five minutes. A stolen refresh token cannot create such a session. This is a database gate, not a client-side confirmation (ADR-022).

Email links use PKCE with `detectSessionInUrl` **disabled**. `/auth/callback` exchanges confirmation codes and `/reset-password` exchanges recovery codes; nothing else does. That separation is what lets the reset form reject a merely signed-in visitor instead of letting any session set a new password.

Admin MFA enforcement in RPCs:

```sql
-- private.require_admin(), called by every admin RPC before any write
if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
if not private.is_admin() then raise exception 'FORBIDDEN'; end if;
if not private.has_admin_mfa() then
  raise exception 'MFA_REQUIRED: admin actions require a verified second factor';
end if;
```

`has_admin_mfa()` reads the `aal` claim from `request.jwt.claims` and defaults to `aal1`, so a missing or forged claim fails closed. Direct admin write policies on `test_categories`, `diagnostic_tests` and `app_settings` use the same helper; read policies intentionally remain available at `aal1` so an admin can reach the enrolment page. The client maps `MFA_REQUIRED` to safe copy and links to `/admin/security`.

## 3. Authorization model

Two orthogonal dimensions:

1. **Global role** (`user_roles`) — what kind of account this is: `patient`, `lab_owner`, `lab_staff`, `admin`. Used for routing and coarse capability.
2. **Relationship** (`laboratory_members`) — what this user may do *to a specific lab*: `owner`, `manager`, `staff`.

Effective permission = relationship, never role alone. A user with the `lab_owner` role and no membership row can do nothing.

| Capability | patient | lab staff | lab manager | lab owner | admin |
|---|---|---|---|---|---|
| Read own bookings | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create booking | ✓ | ✓ | ✓ | ✓ | ✓ |
| Read lab's bookings | – | ✓ | ✓ | ✓ | ✓ |
| Transition booking | – | ✓ | ✓ | ✓ | ✓ |
| Edit lab profile | – | – | ✓ | ✓ | ✓ |
| Manage prices/packages | – | – | ✓ | ✓ | ✓ |
| Manage staff | – | – | – | ✓ | ✓ |
| Submit for verification | – | – | ✓ | ✓ | ✓ |
| Approve verification | – | – | – | – | ✓ |
| Suspend lab | – | – | – | – | ✓ |
| Grant roles | – | – | – | – | ✓ |
| Read audit log | – | – | – | – | ✓ |

Enforcement points, in order: RLS policy → RPC authorization → database constraint. UI guards are cosmetic.

Shipped in M3: profile edits (column-scoped `UPDATE` grant), address and schedule writes, and verification submission are all gated by `private.require_lab_manager` or an equivalent RLS policy. Status, verification decisions and suspension are not reachable through any column grant; they exist only as admin RPCs. `laboratory_members` is the sole source of per-lab authority, and a global `lab_owner`/`lab_staff` role without a membership row grants nothing.

Shipped in M4: the canonical catalogue is admin-writable through RLS plus column grants (`slug` and `search_vector` excluded; slugs generated by trigger), and every canonical change is audited. The per-lab price book and packages are **RPC-only**: `laboratory_tests`, `test_packages` and `package_tests` grant `SELECT` and nothing else. `bulk_upsert_lab_tests`, `delete_lab_test` and `save_test_package` each begin with `private.require_lab_manager(p_lab)`, and package membership is additionally protected by composite foreign keys (`package_id, laboratory_id`) and (`laboratory_id, diagnostic_test_id`). A price change is written to `audit_logs` by a trigger, not by the RPC, so a future definer path cannot mutate a price without an old → new record; `save_test_package` records package changes itself, including both prices and the item set. `search_diagnostic_tests` is `security_invoker`, so the catalogue RLS still applies to search.

### 3.1 RLS rules that are easy to get wrong

| Pitfall | Rule |
|---|---|
| `SECURITY DEFINER` functions bypass RLS | Every definer function performs explicit `auth.uid()` + relationship checks as its first statements |
| Views default to definer semantics in PG15 | All public read models declare `security_invoker = true` |
| Recursive policy on `user_roles` | Policies call `private.has_role()` (definer) instead of selecting `user_roles` inline |
| `auth.uid()` re-evaluated per row | Always `(select auth.uid())` in policies |
| Update policies without `WITH CHECK` | Every `for update` policy declares both `using` and `with check` |
| Price book writable through PostgREST | `laboratory_tests`, `test_packages` and `package_tests` grant `SELECT` only; writes exist only as manager-checked definer RPCs |
| Audit written by the same RPC that changes data | Price and canonical-catalogue audits are triggers, so bypassing the RPC still produces a record |
| Forgetting `force row level security` | Table owners bypass RLS; we never grant table ownership to app roles, and migrations run as `postgres` |
| Policies granting `to public` | Policies are scoped `to authenticated` or `to anon` explicitly |

## 4. Threat assessment (STRIDE)

| # | Threat | Vector | Impact | Controls | Verify |
|---|---|---|---|---|---|
| T1 | **IDOR** — read another patient's booking | `GET /bookings?id=eq.<uuid>` | PII disclosure | RLS `patient_id = auth.uid()`; UUIDs non-sequential; 404-style empty results | pgTAP: patient B selects patient A's booking → 0 rows |
| T2 | **Cross-tenant write** — edit another lab's prices | `PATCH /laboratory_tests?id=eq…` | Price manipulation, fraud | No `INSERT`/`UPDATE`/`DELETE` grant at all; writes only through `private.require_lab_manager` RPCs, with `WITH CHECK` on any RLS-selectable row | pgTAP: owner B updates lab A test → permission denied; RPC with lab A id as owner B → `FORBIDDEN` |
| T3 | **Privilege escalation** — self-grant admin | `POST /user_roles` | Full compromise | No INSERT policy for `authenticated`; role grants only via admin RPC | pgTAP: insert admin role → error |
| T4 | **Price tampering** — submit ₹1 total | Crafted RPC payload | Revenue loss, dispute | Server recomputes from `laboratory_tests`; client prices discarded; `total_math` CHECK | RPC test with manipulated payload |
| T5 | **Booking spam / DoS** | Scripted `create_booking` | Lab inbox flooding, cost | Verified email required, 10 bookings/h limit, 30-day date bound, per-IP edge limit | Load test + rate-limit test |
| T6 | **Duplicate bookings** | Double click, retry storm | Operational noise | `unique(patient_id, client_request_id)` + idempotent return | Concurrent-insert test |
| T7 | **Concurrent transition race** — two staff confirm and cancel | Parallel RPC calls | Inconsistent state | `SELECT … FOR UPDATE` inside RPC; matrix re-checked after lock | Concurrency test with two sessions |
| T8 | **Malicious document upload** | SVG/HTML/exe as "certificate" | Stored XSS, malware distribution | MIME allowlist + magic-byte check, 5MB cap, private bucket, `Content-Disposition: attachment`, no public URL | Upload tests per MIME |
| T9 | **Document leakage** | Guess storage path | Exposure of lab licences/ID proofs | Bucket private; path prefixed by `lab_id`; storage policy checks membership; five-minute signed URLs with download disposition | Storage policy test |
| T10 | **XSS** — stored in lab description/review | `<img onerror>` | Session theft | React escaping by default; no `dangerouslySetInnerHTML`; strict CSP; output-length limits; review moderation | CSP report + XSS payload tests |
| T11 | **SQL injection** | Filter strings, RPC payloads | Data breach | PostgREST parameterises; dynamic SQL only with `format('%I/%L')` + allowlists; no string concatenation of user input | Code review checklist |
| T12 | **Enumeration** | Probing slugs/emails | Privacy, competitive intel | Uniform 404 for invisible rows; generic signup/reset responses; rate limits | Manual + automated probes |
| T13 | **Review manipulation** | Fake accounts, self-review | Ranking integrity | Verified completed booking only, one review per booking, rate limit, moderation flags | RLS + trigger tests |
| T14 | **Fake laboratory** | Plausible listing, no real entity | Patient harm, legal exposure | Mandatory document review, admin approval, audit trail, suspension, public badge semantics | Process test + seed data |
| T15 | **Admin takeover** | Phished password | Platform-wide | Mandatory TOTP, `aal2` check in RPCs, no admin self-registration, audit of all admin actions | Auth config test |
| T16 | **Log/PII leakage** | Error payloads, analytics | Privacy breach | No PHI in logs/URLs; Sentry `beforeSend` scrubbing; no patient name in query params | Log audit |
| T17 | **DoS via expensive search** | `?q=` with pathological filters | Outage | Statement timeout, `limit` cap 50, indexes only, no `ILIKE '%…%'` on large tables | `EXPLAIN` review |
| T18 | **CSRF** | Cross-site form post | Unauthorized action | Bearer tokens (not cookies) — not applicable; re-validate if we ever adopt cookie sessions | Design review |
| T19 | **Business logic abuse** — book 50 slots to block a lab | Capacity exhaustion | Denial of service to other patients | Per-patient open-booking cap (3), daily capacity per lab, auto-expiry | RPC tests |
| T20 | **Suspended lab keeps trading** | Existing session, cached UI | Unverified service delivery | RPC checks `status='verified'` at write time; suspension revokes all members' write paths via policy predicate | RPC test after suspension |

## 5. Input validation

Three layers, each with a distinct job:

1. **Zod (client)** — UX: inline field errors, disabled submit. Never a security control.
2. **Zod (shared schema)** — same schema validates the RPC payload shape before it is built, keeping client and server contracts aligned.
3. **Postgres** — `CHECK`, `NOT NULL`, `UNIQUE`, FK, enum, and explicit `RAISE` in RPCs. **This is the control.**

Specific rules:

| Field | Rule |
|---|---|
| Names | 2–120 chars, trimmed, control chars stripped |
| Phone | `^\+?[0-9]{10,15}$` |
| Pincode | `^[1-9][0-9]{5}$` |
| Prices | `> 0`, `<= 10_000_000` paise (₹1,00,000 sanity cap) |
| Free text (description, notes, review) | length-capped, newline-normalised, rendered as text only |
| Dates | within `[today, today+30]` |
| Slugs | `^[a-z0-9-]{3,80}$` |
| Coordinates | lat/lng range checks, mandatory for home collection |

## 6. File upload security

| Control | Implementation |
|---|---|
| Bucket | `lab-documents`, **private**, 5 MB, `application/pdf` / `image/jpeg` / `image/png` |
| Path | `{laboratory_id}/draft/{uuid}.{ext}` — first segment is the tenancy key |
| Upload | Storage policy checks the caller is an active owner/manager of the laboratory in segment one; `private.try_uuid` fails closed on a malformed segment |
| Metadata | The submission RPC re-reads `storage.objects.metadata` for every path, requires the path to sit under the laboratory, and re-checks MIME type and size before writing `laboratory_documents` |
| Serving | Five-minute signed URLs with `download` disposition; lab members see their own evidence, admins see all |
| Replacement | No UPDATE policy and DELETE is refused once a `laboratory_documents` row references the object. A correction is a new verification version |
| Antivirus | **Next:** scan via Edge Function before marking verification `under_review` (ClamAV sidecar or provider API). Until then documents are downloaded, not rendered in-app, and admins are told the file is untrusted input |
| Public access | `storage.objects` has no anon policy for this bucket |

## 7. Transport, headers, XSS hardening

- HTTPS only; HSTS `max-age=31536000; includeSubDomains; preload`.
- Deployable header manifests ship in `public/_headers` (Netlify/Cloudflare Pages) and `vercel.json` (Vercel). Both apply the same policy; enable only the manifest matching the host and verify the live response after deploy.
- CSP: `default-src 'self'; base-uri 'none'; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://*.supabase.co; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; worker-src 'self'; manifest-src 'self'; upgrade-insecure-requests`. There is no `unsafe-inline` for scripts or styles: the production build emits hashed external assets and components use Tailwind classes, not runtime styles. `data:` is limited to the MFA QR image and avatar previews.
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, and a `Permissions-Policy` that denies camera/microphone/payment and permits geolocation only from our own origin for discovery.
- No third-party scripts in the authenticated app (analytics limited to first-party or server-side).
- All external links `rel="noopener noreferrer"`.
- A pinned gitleaks binary scans full committed history in CI; anon-key/JWT examples in docs and the local-only seed are currently below the default detection thresholds. A real secret must be rotated and removed from history, not merely allowlisted.

## 8. Rate limiting

| Surface | Limit | Mechanism |
|---|---|---|
| Auth (signup/login/reset) | Supabase built-in (30/h/IP for signup, 60/h for token) | GoTrue config |
| `create_booking` | 10/h/user, 3 open bookings | Atomic advisory-lock counter inside `create_booking` (M6); still race-free, but it does not share the table below |
| Reviews | 5/day/user | `private.rate_limit()` via a BEFORE INSERT trigger on `reviews` (M8) |
| Complaints | 3/day/user | `private.rate_limit()` via a BEFORE INSERT trigger on `complaints` (M8) |
| Search | 120/min/IP | Edge/CDN rule |
| Document upload | 20/day/lab | storage policy + counter |

`private.rate_limit(p_scope text, p_limit int, p_window interval) returns void` raises `RATE_LIMITED: <scope>` from an atomic upsert on `private.rate_limit_counters` (one row per scope/user). It is called by BEFORE INSERT triggers, so a future write path cannot bypass the cap by skipping the RPC. Rejected attempts still consume a slot. The counters are internal: no API role has a grant on the table or function.

## 9. Audit logging

Implemented today: laboratory creation, submission, every verification decision (`verification.approved`, `.rejected`, `.changes_requested`), laboratory suspend / reinstate / archive, every canonical category and test change (`test_category.*`, `diagnostic_test.*`), and every price-book change (`lab_test.created`, `.price_changed`, `.updated`, `.merged`, `.deleted`) plus package create/update. Canonical and price audits are written by triggers rather than by the RPC, so every write path is covered.

Booking transitions (M6), review submission/moderation, complaint submission/assignment/status changes and staff invite/role/active changes (M7), plus role grants/revocations and account erasure (M8) are written through `private.write_audit(...)` or table-level triggers that call it. System actors (no JWT) now get a null `actor_role` instead of being mislabelled as patients. Still not wired: per-document signed-URL views — the storage provider keeps access logs, but there is no row in `audit_logs` per view.

Not logged anywhere: patient phone numbers, addresses, free-text complaint bodies (ids only). Audit rows are immutable: `authenticated` has `SELECT` for admins only, there is no `INSERT` grant, and no `UPDATE`/`DELETE` policy exists. Retention target is 3 years.

## 10. Secrets and environment

| Secret | Where |
|---|---|
| `SUPABASE_ANON_KEY` | Client bundle (public by design) |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Function secrets only; never `VITE_`-prefixed |
| `RESEND_API_KEY` | Edge Function secrets |
| `SENTRY_DSN` | Client (public) |
| DB password | Supabase-managed; not in repo |

`.env*` is gitignored except `.env.example` with placeholder values. CI uses repository secrets with environment protection rules. A secret-scanning step (gitleaks) runs in CI.

## 11. Privacy & Indian regulatory posture

**DPDP Act, 2023 (India)** — obligations we design for now:

| Requirement | Implementation |
|---|---|
| Notice & consent | Consent checkbox at signup with a link to the Privacy Notice; version stored in `profiles.consent_version` with `consent_at` (migration `20261118090100_identity`) |
| Purpose limitation | Contact data used only for booking coordination; no marketing without separate opt-in |
| Data minimisation | No symptoms, no reports, no ID documents for patients |
| Accuracy | Users can correct their profile from `/account`; labs can correct listings |
| Erasure | `delete_my_account()` requires a fresh password sign-in, then anonymises the profile, releases the email address, revokes every session and bans the auth user; booking records are retained without personal details (ADR-014, ADR-022) |
| Grievance officer | Named contact published in Privacy Policy and footer |
| Breach notification | Incident runbook → notify Data Protection Board and affected users per rules |
| Children | 18+ only; DOB not collected in MVP, terms state eligibility |
| Cross-border transfer | Supabase region selection documented; legal review required before launch (open decision) |

**Healthcare-adjacent limits:** LabScout is an intermediary. It must not display test results, interpret reports, or imply clinical judgement. Lab listings must show the lab's registration number where legally required. Reports remain the lab's responsibility under the Clinical Establishments (Registration and Regulation) Act framework.

## 12. Security testing plan

| Layer | Test | Gate |
|---|---|---|
| RLS | pgTAP suite: for every table × every role, assert allowed and denied | CI, blocking |
| RPC | pgTAP: illegal transitions, cross-tenant calls, price tampering, idempotency, rate limits | CI, blocking |
| Concurrency | Two-session psql test for transition + booking races | Pre-release |
| Storage | Policy tests for upload/read across tenants | CI |
| Frontend | Playwright: guard bypass attempts (direct URL to `/admin`, `/lab`), expired session behaviour | CI |
| Input | Fuzz RPC payloads (property-based with fast-check) | CI (nightly) |
| Dependency | `npm audit` + Dependabot. Production tree is clean; 7 dev-only advisories (2 critical, 5 moderate) in the Vitest chain are queued for 8d triage | CI (non-blocking, triaged weekly) |
| Manual | OWASP ZAP baseline against staging before launch | Pre-release |

## 13. Incident response (MVP runbook)

1. **Detect** — Sentry alert, Supabase log alert, user report.
2. **Contain** — rotate service key, revoke sessions (`auth.admin.signOut`), suspend affected lab, disable affected RPC via migration.
3. **Assess** — query `audit_logs` for scope; identify affected users.
4. **Notify** — legal determines DPDP notification duty within statutory window.
5. **Remediate** — migration + test that reproduces the issue.
6. **Post-mortem** — written, blameless, with a control added to §4 or §12.

## 14. Known accepted risks (pre-launch)

| Risk | Why accepted | Revisit |
|---|---|---|
| No antivirus on uploaded PDFs | Volume is low and admin downloads only | Before 25 labs |
| No WAF beyond CDN rules | Small attack surface, rate limits in DB | On first abuse incident |
| `localStorage` session storage | Standard for Supabase SPA; strict CSP mitigates | If CSP cannot be tightened |
| No automated PII discovery in logs | Manual review + Sentry scrubbing | Before public launch |
| SPA SEO limits | Documented in ADR-006 | Before marketing spend |
| A stolen session created by a legitimate password sign-in can still erase an account for up to five minutes | Postgres can verify session freshness but not email-nonce reauthentication without a custom API (forbidden by ADR-001). The window balances attack cost against UX; refresh tokens are revoked immediately | Shorten if session theft is observed; revisit with a provider-supported DB-verifiable nonce |
| Admin session still usable for reads at `aal1` | Read policies stay available so an admin can reach the enrolment page; only writes require `aal2`. A phished password cannot mutate data | Revisit if read-only admin data becomes sensitive |
| MFA challenge secret cannot be re-displayed | A verified factor hides its secret; a locked-out admin needs a provider-side reset or a fresh local database | Add a recovery flow before launch |
| Document views are not individually audited | Signed URLs are served by the storage API, which never reads the row through Postgres; provider access logs are the only trail | Before regulated customers |
| A pre-erasure access token remains valid for up to 1h | JWT lifetime is platform-wide; refresh tokens are revoked immediately | Platform decision |
