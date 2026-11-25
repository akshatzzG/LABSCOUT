# LabScout — Product Requirements Document

| Field | Value |
|---|---|
| Product | LabScout |
| Category | Healthcare discovery + diagnostic booking marketplace (intermediary) |
| Initial market | Indore, Madhya Pradesh, India |
| Document version | 1.0 (Phase 1 baseline) |
| Status | Awaiting sign-off |

---

## 1. Problem statement

Diagnostic testing in Indore is opaque. A patient who needs a CBC, Lipid Profile or Thyroid Panel has no reliable way to answer three basic questions:

1. Which nearby laboratories actually offer this test?
2. What does it cost here versus there?
3. Can someone come to my home, and when?

Today this is resolved through phone calls, WhatsApp forwards, and walk-ins. Prices vary widely for the same standardized test, packages are bundled without itemisation, and there is no record of what was promised. Laboratories, in turn, have no low-friction digital acquisition channel and manage bookings through phone calls and paper registers.

**LabScout is a discovery and booking intermediary.** It does not perform tests, interpret results, or provide medical advice. Reports are issued by the laboratory. This distinction is a legal and product boundary, not marketing copy (§11.3).

## 2. Goals and non-goals

### Goals (12 months)

| # | Goal | Measurable target |
|---|---|---|
| G1 | Make price comparison trivial | Patient can compare the same test across ≥3 labs in ≤3 interactions |
| G2 | Convert discovery into confirmed bookings | ≥60% of booking requests reach a terminal decision by the lab within 2h |
| G3 | Trust through verification | 100% of publicly listed labs have admin-reviewed documentation |
| G4 | Operational reliability | Booking creation is atomic and duplicate-free; zero "price changed after booking" incidents |
| G5 | Owner self-service | A lab owner can add 50 tests and set prices without support |

### Non-goals (explicitly out of scope for MVP)

- Online payments, refunds, settlements, invoicing.
- Hosting or delivering medical reports.
- Teleconsultation, prescriptions, diagnosis interpretation.
- Native mobile apps (responsive web only).
- Multi-city operation, multi-language UI, insurance/TPA integration.
- Ratings-based lab ranking that can be gamed (see §10 risks).

## 3. Personas

| Persona | Context | Primary jobs |
|---|---|---|
| **Patient (Priya, 34)** | Books a thyroid panel for her mother; compares on mobile | Find test, compare price + distance, book home collection, track status |
| **Lab owner (Dr. Verma, 46)** | Runs a 2-branch pathology lab; not technical | Get listed, publish prices, accept/reject bookings fast |
| **Lab staff (Rakesh, 24)** | Front desk; handles bookings | See today's bookings, confirm, mark completed |
| **Platform admin (internal)** | Trust & safety + operations | Verify labs, moderate, resolve complaints, audit |

## 4. User journeys (primary)

### J1 — Patient: discover → compare → book → track

```
Landing (city = Indore)
  → search "thyroid"
  → results: standardized test + lab offers sorted by price/distance
  → filter: home collection, price ≤ ₹500, within 5 km
  → open lab profile (verification badge, timings, packages, reviews)
  → select test(s) → booking sheet
  → choose walk-in or home collection, date + slot, address
  → submit → booking number + status PENDING
  → notification on CONFIRMED / REJECTED
  → view booking → cancel (if allowed) → leave review after COMPLETED
```

Failure paths that must be designed: no results for a typo (`thyriod`), lab rejects, lab never responds (auto-expire), patient cancels after confirmation, patient not logged in at submit time (auth gate must not lose cart).

### J2 — Lab owner: register → verify → publish → operate

```
Sign up as lab owner
  → create laboratory (draft) + address + operating hours
  → upload documents (registration, NABL, GST, owner ID)
  → submit for verification → PENDING_VERIFICATION (read-only pricing? no — see note)
  → admin approves → VERIFIED (publicly listable)
  → add tests from canonical catalog + set prices
  → create packages
  → receive booking → confirm / reject
  → mark completed → view stats
```

Note: a lab may prepare its catalog while `PENDING_VERIFICATION`, but nothing is publicly visible until `VERIFIED`. This avoids blocking onboarding on admin latency.

### J3 — Admin: verify → monitor → resolve

```
Admin login (MFA)
  → verification queue → open submission → inspect documents (signed URLs)
  → approve / reject with mandatory reason
  → monitor bookings + complaints
  → suspend lab (blocks new bookings, existing bookings honoured)
  → audit log review
```

## 5. Scope: implemented / planned / future

Status legend: **Built** = exists in repo today. **MVP** = committed for v1. **Next** = post-launch, designed for. **Later** = explicitly deferred.

| Capability | Status | Notes |
|---|---|---|
| Public marketing pages, lab directory, test search, price comparison, lab profiles | MVP | |
| Auth: patient + lab owner registration, email verification, reset, sessions | MVP | |
| Patient portal: profile, bookings, cancel requests, notifications | MVP | |
| Lab portal: profile, documents, catalog, prices, packages, bookings, staff, stats | MVP | Staff invites limited to existing users in MVP |
| Admin portal: users, verification, catalog, bookings, complaints, audit log | MVP | |
| Booking lifecycle with state machine + history | MVP | |
| In-app notifications + email via outbox | MVP | |
| Reviews (verified booking only) | MVP | |
| Payments / refunds | Next | Requires policy decisions §10 |
| Report upload & delivery | Later | Highest-risk PII surface; needs separate design |
| Lab-side slot capacity management, route optimisation for phlebotomists | Later | |
| Multi-city, i18n, native apps, insurance | Later | |
| Everything else | — | Nothing is "built" yet |

## 6. Functional requirements

IDs are stable and must be referenced by tests and PR descriptions.

### 6.1 Public discovery

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-D1 | Search standardized tests by name, synonym, or lab name | Typo "thyriod" returns Thyroid Panel; results paginated (20/page) |
| FR-D2 | Filter by locality, max price, home collection, availability | Filters compose; invalid filter values are ignored, not 500 |
| FR-D3 | Sort by price, distance, rating | Distance sort requires a location; falls back to price with a visible notice |
| FR-D4 | Lab profile shows verification badge only when `status = verified` | Unverified labs are not reachable by slug (404) |
| FR-D5 | Price shown is the lab's current price for that test, per unit | Price is read from `laboratory_tests`, never aggregated client-side |
| FR-D6 | Package view itemises included tests and compares itemised total vs package price | If package price > sum of items, show "no saving" and flag to admin |

### 6.2 Booking

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-B1 | Patient submits booking for 1..n tests/packages from a single lab | Multi-lab carts are rejected with a clear message |
| FR-B2 | Price is computed server-side and snapshotted on the booking | Changing `laboratory_tests.price_paise` after creation does not alter the booking |
| FR-B3 | Duplicate submit (double click / retry) creates exactly one booking | Same `client_request_id` returns the existing booking, HTTP 200 |
| FR-B4 | Only legal status transitions succeed | Illegal transition returns a typed error, no partial writes |
| FR-B5 | Every transition appends history + notifies patient | History is immutable |
| FR-B6 | Patient cancels within policy window; lab may cancel with reason | Policy window configurable per lab, default 4h before slot |
| FR-B7 | Pending bookings auto-expire after lab SLA (default 24h) | Expiry is system-attributed and auditable |
| FR-B8 | Home collection only offered if lab supports it and address is within radius | Out-of-radius request rejected server-side |
| FR-B9 | Booking contact + address are snapshotted | Lab edits to profile do not rewrite historical bookings |

### 6.3 Laboratory management

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-L1 | Owner creates lab; a user may own multiple labs | Membership is per-lab, never global |
| FR-L2 | Verification requires mandatory document set | Submit blocked with per-document errors until complete |
| FR-L3 | Admin decision is final, reasoned, and audited | Rejection requires ≥20-char reason; owner sees it |
| FR-L4 | Owner manages prices in bulk | 50-row price update is one transaction, all-or-nothing |
| FR-L5 | Owner invites staff by email; staff sees only that lab | Cross-lab access denied at RLS level |
| FR-L6 | Owner cannot delete a lab with active bookings | Archive instead; archived labs hidden from search |
| FR-L7 | Prices cannot be ₹0 or negative; MRP ≥ price | Enforced by DB check constraints |

### 6.4 Admin

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-A1 | Admin manages canonical test catalog (create/edit/deactivate/merge duplicates) | Merge repoints `laboratory_tests` without orphaning bookings |
| FR-A2 | Admin suspends a lab | New bookings blocked; existing confirmed bookings remain actionable |
| FR-A3 | Admin views audit log for any entity | Filter by actor, action, entity, date |
| FR-A4 | Admin resolves complaints with resolution note | Complainant notified |
| FR-A5 | Admin accounts require MFA | TOTP enrolment/challenge at `/admin/security`; every admin write requires `aal2` in Postgres, not just in the UI |

## 7. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | LCP < 2.5s on 4G mid-range Android for search + lab profile; API p95 < 400ms for search, < 800ms for booking creation |
| Accessibility | WCAG 2.1 AA: keyboard-complete flows, visible focus, 4.5:1 contrast, labelled inputs, announced errors, reduced-motion support |
| Responsiveness | 360px → 1920px; booking flow fully usable one-handed on mobile |
| Availability | 99.5% monthly for public discovery |
| Privacy | Data minimisation: no medical history, no report content, no diagnosis fields anywhere in MVP |
| Security | See `SECURITY.md`; RLS on every table; no privileged key in client bundle |
| Auditability | All trust-affecting and money-adjacent actions produce audit records |
| Observability | Frontend errors to Sentry; DB slow-query review; structured logs with no PII |
| Maintainability | Typed DB schema generated from migrations; lint + typecheck + tests gate CI |

## 8. Data we intentionally do **not** collect

- Symptoms, diagnoses, prescriptions, or reason for testing.
- Report PDFs or results (MVP).
- Aadhaar or government ID of patients.
- Payment instruments.

Any future feature requiring these needs a new DPIA section in `SECURITY.md` and explicit sign-off.

## 9. Success metrics

| Metric | Definition | Target (90 days post-launch) |
|---|---|---|
| Search→profile CTR | Sessions with lab profile view / search sessions | ≥35% |
| Booking conversion | Bookings / lab profile views | ≥8% |
| Lab response time | Median time PENDING → terminal | < 60 min |
| Rejection rate | Rejected / total decided | < 15% |
| Duplicate booking rate | Duplicate submits detected / total | tracked, target 0 created |
| Verification SLA | Median submit → decision | < 48h |
| Review coverage | Completed bookings with review | ≥20% |

## 10. Missing business decisions (must be resolved before the dependent feature)

These are **product/legal** decisions, not engineering unknowns. Defaults are proposed so engineering is not blocked.

| # | Decision | Impacted feature | Proposed default | Owner |
|---|---|---|---|---|
| D1 | Monetisation: commission per booking vs lab subscription vs featured listings | Payments, invoicing, GST, ranking fairness | **Subscription + optional featured placement; no per-booking commission in MVP** | Founder |
| D2 | Who collects money | Booking totals, refunds | **Patient pays lab directly; platform shows estimate only** | Founder |
| D3 | Cancellation policy and no-show handling | FR-B6 | **Free cancellation until 4h before slot; after that lab discretion** | Founder + legal |
| D4 | Mandatory verification documents | FR-L2 | **Clinical Establishment registration + owner ID + GST (if applicable); NABL optional but badged** | Legal |
| D5 | Home collection liability, radius, fee, phlebotomist identity | FR-B8 | **Lab-operated, lab-set fee and radius; platform displays only** | Founder + legal |
| D6 | Who curates the canonical test catalog | FR-A1 | **Admin-curated, lab may request additions** | Product |
| D7 | Reviews: moderation policy, right of reply, defamation risk | Reviews | **Post-moderation, verified bookings only, lab reply in Next** | Legal |
| D8 | Data retention & DPDP consent wording, grievance officer | All PII | **Define retention: bookings 3y anonymised after 2y; consent notice at signup** | Legal |
| D9 | "MRP" claims | Price display | **Do not display MRP unless lab attests; show "list price" only if provided** | Legal |
| D10 | Lab response SLA + auto-expiry | FR-B7 | **24h auto-expire, configurable** | Ops |
| D11 | Support/complaint SLA | Complaints | **Acknowledge 24h, resolve 5 business days** | Ops |
| D12 | City expansion trigger | Search, SEO | **Second city only after 25 verified labs in Indore** | Founder |

## 11. Assumptions

1. Supabase Cloud is acceptable as the system of record (India region availability to be confirmed; data residency is a legal question, not just latency).
2. Labs have an email address they actually monitor; phone-only labs are out of MVP.
3. Test catalogue size stays in the low thousands, lab count in the low hundreds for year one — no need for Elasticsearch.
4. Patients will accept "request" semantics (lab confirms) rather than instant guaranteed slots.
5. Prices are display-only until D1/D2 are decided; therefore no financial ledger is built yet.
6. Indore localities can be mapped from pincode + free-text locality; geocoding is manual/admin-assisted at onboarding, not automated.
7. Labs will maintain their own prices; the platform does not scrape competitor pricing (legal + accuracy risk).

## 12. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Unverified/fraudulent labs harm patients | Severe (trust, legal) | Mandatory document review, suspension, audit trail, visible verification badge semantics |
| Stale prices cause disputes | High | "Price confirmed at booking" snapshot, lab-visible last-updated timestamp, admin price-change audit |
| Labs ignore bookings | High | SLA + auto-expiry + response-rate metric shown on profile (Next) |
| Patient PII exposure | Severe | Minimisation, RLS, no PHI, no public buckets |
| Review manipulation | Medium | Verified-purchase-only, rate limits, moderation queue |
| SEO weakness of SPA | Medium | Prerender public routes / SSR migration path documented in ADR-006 |
| Supabase vendor lock-in | Medium | All logic in SQL migrations; standard Postgres; storage paths abstracted behind one module |
| Scope creep into clinical features | High | Non-goals §2 enforced by PR checklist |

## 13. Glossary

- **Canonical test** — a standardized diagnostic test identity (e.g., CBC), global, admin-curated.
- **Offer** — a lab's listing of a canonical test at a price (`laboratory_tests`).
- **Package** — a lab-defined bundle of canonical tests sold at one price.
- **Booking request** — patient intent; becomes real only on lab confirmation.
- **Terminal status** — `completed`, `rejected`, `cancelled`, `no_show`, `expired`.
