# LabScout — Database Schema & Data Engineering

Target: PostgreSQL 15+ (Supabase). All DDL below lands through `supabase/migrations`. Nothing is created by hand.

---

## 1. Conventions

| Concern | Rule |
|---|---|
| Primary keys | `uuid` + `default gen_random_uuid()` (except append-only logs → `bigint identity`) |
| Naming | snake_case, plural tables, singular columns, `*_id` FKs, `*_at` timestamps, `*_paise` money |
| Money | `bigint` paise. No `numeric` for prices, never `float`. ₹450.50 → `45050` |
| Timestamps | `created_at timestamptz not null default now()`, `updated_at` via trigger |
| Soft delete | Only where history matters (`laboratories.archived_at`, `profiles.deleted_at`); bookings are never deleted |
| Enums | Native PG enums for closed sets; adding a value is a migration |
| Ownership | Every tenant-scoped row carries `laboratory_id` or `user_id` directly — no deep joins inside policies |
| Constraints | Named explicitly (`bookings_status_transition_check`) for debuggability |

Extensions: `pgcrypto` (gen_random_uuid), `citext` (emails), `pg_trgm` (fuzzy names), `postgis` (distance), `pg_cron` (expiry jobs), `pgtap` (tests only).

## 2. Entity–relationship diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 identity"
    PROFILES ||--o{ USER_ROLES : has
    PROFILES ||--o{ LABORATORY_MEMBERS : "joins"
    PROFILES ||--o{ BOOKINGS : places
    PROFILES ||--o{ REVIEWS : writes
    PROFILES ||--o{ NOTIFICATIONS : receives

    LABORATORIES ||--o{ LABORATORY_MEMBERS : "governed by"
    LABORATORIES ||--|| LABORATORY_ADDRESSES : "primary location"
    LABORATORIES ||--o{ LAB_OPERATING_HOURS : "opens"
    LABORATORIES ||--o{ LABORATORY_VERIFICATIONS : "submits"
    LABORATORIES ||--o{ LABORATORY_DOCUMENTS : "proves"
    LABORATORIES ||--o{ LABORATORY_TESTS : offers
    LABORATORIES ||--o{ TEST_PACKAGES : bundles
    LABORATORIES ||--o{ BOOKINGS : receives
    LABORATORIES ||--o{ REVIEWS : rated_by

    TEST_CATEGORIES ||--o{ DIAGNOSTIC_TESTS : groups
    DIAGNOSTIC_TESTS ||--o{ LABORATORY_TESTS : "priced as"
    DIAGNOSTIC_TESTS ||--o{ PACKAGE_TESTS : "included in"

    TEST_PACKAGES ||--o{ PACKAGE_TESTS : contains
    TEST_PACKAGES ||--o{ BOOKING_ITEMS : "sold as"

    BOOKINGS ||--|{ BOOKING_ITEMS : contains
    BOOKINGS ||--o{ BOOKING_STATUS_HISTORY : "audited by"
    BOOKINGS ||--o| REVIEWS : "may yield"

    BOOKINGS ||--o{ COMPLAINTS : "may raise"
    LABORATORIES ||--o{ COMPLAINTS : "about"

    PROFILES ||--o{ AUDIT_LOGS : performs
    BOOKINGS {
      uuid id PK
      text booking_number UK
      uuid patient_id FK
      uuid laboratory_id FK
      booking_status status
      collection_type collection_type
      bigint total_paise
      uuid client_request_id UK
    }
    BOOKING_ITEMS {
      uuid id PK
      uuid booking_id FK
      item_type item_type
      text name_snapshot
      bigint price_paise
      int quantity
    }
    LABORATORY_TESTS {
      uuid id PK
      uuid laboratory_id FK
      uuid diagnostic_test_id FK
      bigint price_paise
      bool is_available
    }
    DIAGNOSTIC_TESTS {
      uuid id PK
      uuid category_id FK
      text slug UK
      text name
      text[] aliases
    }
```

## 3. Enumerated types

```sql
create type public.app_role as enum ('patient','lab_owner','lab_staff','admin');
create type public.lab_member_role as enum ('owner','manager','staff');

create type public.laboratory_status as enum
  ('draft','pending_verification','verified','rejected','suspended','archived');

create type public.verification_status as enum
  ('submitted','under_review','approved','rejected','changes_requested');

create type public.document_type as enum
  ('clinical_establishment_registration','nabl_certificate','gst_certificate',
   'owner_id_proof','lab_license','other');

create type public.booking_status as enum
  ('pending','confirmed','completed','rejected','cancelled','no_show','expired');

create type public.collection_type as enum ('walk_in','home_collection');
create type public.payment_status as enum ('unpaid','paid','refunded','waived');
create type public.item_type as enum ('test','package');
create type public.notification_channel as enum ('in_app','email');
create type public.outbox_status as enum ('pending','processing','sent','failed','dead');
create type public.complaint_status as enum ('open','under_review','resolved','dismissed');
```

## 4. Tables

### 4.1 `profiles`

Mirrors `auth.users` 1:1. Identity (email, password, MFA) stays in GoTrue; app attributes live here.

```sql
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete restrict,
  email         citext not null,
  full_name     text not null check (char_length(full_name) between 2 and 120),
  phone         text check (phone ~ '^\+?[0-9]{10,15}$'),
  avatar_path   text,
  preferred_city text default 'Indore',
  consent_version text,   -- privacy-notice version accepted (DPDP evidence)
  consent_at    timestamptz,
  deleted_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (email) where deleted_at is null;
```

- `on delete restrict` is deliberate: deleting `auth.users` must go through `anonymise_account()` so bookings keep referential integrity and legal traceability (ADR-011).
- `profiles.email` is denormalised from `auth.users` by trigger for admin listing (PostgREST cannot join `auth`). It is PII: admin-only read, never exposed anonymously.

### 4.2 `user_roles`

```sql
create table public.user_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role       public.app_role not null,
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
create index user_roles_user_idx on public.user_roles (user_id);
```

`patient` is granted on signup. `lab_owner` on lab-owner signup. `lab_staff` never granted globally in MVP — authority comes from `laboratory_members`. `admin` is granted only by an existing admin or via a documented break-glass migration.

### 4.3 `laboratories`

```sql
create table public.laboratories (
  id                uuid primary key default gen_random_uuid(),
  slug              citext not null unique check (slug ~ '^[a-z0-9-]{3,80}$'),
  name              text not null check (char_length(name) between 2 and 160),
  legal_name        text,
  description       text check (char_length(description) <= 4000),
  logo_path         text,
  status            public.laboratory_status not null default 'draft',
  phone             text not null,
  email             citext not null,
  website           text,
  registration_number text,        -- Clinical Establishments registration
  gstin             text check (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$'),
  nabl_accredited   boolean not null default false,
  established_year  smallint check (established_year between 1900 and 2100),

  home_collection_available boolean not null default false,
  home_collection_fee_paise bigint not null default 0 check (home_collection_fee_paise >= 0),
  home_collection_radius_km  numeric(5,2) check (home_collection_radius_km between 0 and 50),
  daily_home_collection_capacity smallint check (daily_home_collection_capacity > 0),

  rating_avg        numeric(3,2) not null default 0 check (rating_avg between 0 and 5),
  rating_count      integer not null default 0 check (rating_count >= 0),

  created_by        uuid not null references public.profiles(id),
  verified_at       timestamptz,
  suspended_at      timestamptz,
  archived_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint lab_verified_requires_date
    check ((status = 'verified') = (verified_at is not null)),
  constraint lab_home_collection_config
    check (not home_collection_available or (home_collection_radius_km is not null
           and daily_home_collection_capacity is not null))
);
create index laboratories_status_idx on public.laboratories (status) where archived_at is null;
create index laboratories_name_trgm on public.laboratories using gin (name gin_trgm_ops);
create index laboratories_public_idx on public.laboratories (id)
  where status = 'verified' and archived_at is null;
```

### 4.4 `laboratory_members`

The authority table. **A global `lab_owner` role grants nothing without a row here.**

```sql
create table public.laboratory_members (
  laboratory_id uuid not null references public.laboratories(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  role          public.lab_member_role not null,
  is_active     boolean not null default true,
  invited_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (laboratory_id, user_id)
);
create index laboratory_members_user_idx on public.laboratory_members (user_id) where is_active;
create unique index laboratory_members_one_owner_idx
  on public.laboratory_members (laboratory_id)
  where role = 'owner' and is_active;
```

Deleting/demoting the last owner is blocked by a trigger (`enforce_lab_has_owner`). Ownership transfer is a single RPC, not two implicit updates.

### 4.5 `laboratory_addresses`

```sql
create table public.laboratory_addresses (
  id            uuid primary key default gen_random_uuid(),
  laboratory_id uuid not null references public.laboratories(id) on delete cascade,
  label         text not null default 'Main',
  line1         text not null,
  line2         text,
  locality      text not null,
  city          text not null default 'Indore',
  state         text not null default 'Madhya Pradesh',
  pincode       text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  landmark      text,
  latitude      double precision check (latitude between -90 and 90),
  longitude     double precision check (longitude between -180 and 180),
  geo           geography(Point,4326) generated always as
                (case when latitude is not null and longitude is not null
                  then st_setsrid(st_makepoint(longitude, latitude), 4326)::geography end) stored,
  is_primary    boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index laboratory_addresses_one_primary_idx
  on public.laboratory_addresses (laboratory_id) where is_primary;
create index laboratory_addresses_geo_idx on public.laboratory_addresses using gist (geo);
create index laboratory_addresses_pincode_idx on public.laboratory_addresses (pincode);
```

MVP is single-branch (`is_primary` only). Multi-branch is additive: drop the unique index, add `is_active`, and make booking carry `address_id`.

### 4.6 Verification: `laboratory_verifications` + `laboratory_documents`

Verification is a **versioned submission**, not a boolean. This gives an audit trail of what was reviewed, when, by whom, and what changed.

```sql
create table public.laboratory_verifications (
  id            uuid primary key default gen_random_uuid(),
  laboratory_id uuid not null references public.laboratories(id) on delete cascade,
  version       integer not null,
  status        public.verification_status not null default 'submitted',
  submitted_by  uuid not null references public.profiles(id),
  submitted_at  timestamptz not null default now(),
  reviewed_by   uuid references public.profiles(id) on delete set null,
  reviewed_at   timestamptz,
  decision_note text check (char_length(decision_note) between 20 and 2000),
  unique (laboratory_id, version),
  constraint verification_decision_complete check (
    status in ('submitted','under_review')
    or (reviewed_by is not null and reviewed_at is not null and decision_note is not null)
  )
);

create table public.laboratory_documents (
  id              uuid primary key default gen_random_uuid(),
  verification_id uuid not null references public.laboratory_verifications(id) on delete cascade,
  laboratory_id   uuid not null references public.laboratories(id) on delete cascade,
  doc_type        public.document_type not null,
  storage_path    text not null,
  file_name       text not null,
  mime_type       text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes      bigint not null check (size_bytes between 1 and 5242880),
  uploaded_by     uuid not null references public.profiles(id),
  created_at      timestamptz not null default now()
);
create index laboratory_documents_verification_idx on public.laboratory_documents (verification_id);
create index laboratory_documents_storage_path_idx on public.laboratory_documents (storage_path);
```

`storage_path` follows `{laboratory_id}/draft/{uuid}.{ext}` — the first segment is the tenancy boundary enforced in the storage policy. `storage_path` is indexed but not unique: a resubmission may reuse an object that was already uploaded, and the same path may therefore be referenced by more than one verification version.

The client uploads bytes first, then calls `submit_laboratory_for_verification(lab_id, documents)`. The RPC ignores the client's declared MIME type and size: it re-reads `storage.objects.metadata`, requires the path to sit under the laboratory, and only then inserts the document rows in the same transaction that creates the version. A submission is validated twice (a read-only pass over every document, then a write pass), so a partial submission leaves no rows behind. There is no storage UPDATE policy and DELETE is refused once any `laboratory_documents` row references the object — evidence is append-only by construction.

### 4.7 `test_categories` and `diagnostic_tests`

**The canonical catalog.** One row per real-world test, independent of any lab.

```sql
create table public.test_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        citext not null unique,
  name        text not null,
  description text,
  icon        text,
  sort_order  smallint not null default 100,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.diagnostic_tests (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid not null references public.test_categories(id) on delete restrict,
  slug             citext not null unique,
  name             text not null check (char_length(name) between 2 and 200),
  short_name       text,
  aliases          text[] not null default '{}',
  description      text,
  sample_type      text,          -- blood, urine, swab…
  container        text,
  fasting_required boolean not null default false,
  fasting_hours    smallint check (fasting_hours between 0 and 24),
  report_tat_hours integer check (report_tat_hours > 0),
  is_active        boolean not null default true,
  search_vector    tsvector generated always as (
                     to_tsvector('english',
                       coalesce(name,'') || ' ' || coalesce(short_name,'') || ' ' ||
                       coalesce(array_to_string(aliases,' '),''))
                   ) stored,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint fasting_requires_hours check (not fasting_required or fasting_hours is not null)
);
create index diagnostic_tests_search_idx on public.diagnostic_tests using gin (search_vector);
create index diagnostic_tests_name_trgm on public.diagnostic_tests using gin (name gin_trgm_ops);
create index diagnostic_tests_category_idx on public.diagnostic_tests (category_id) where is_active;
```

Slugs are generated by a `before insert` trigger (`private.set_catalog_slug`) when the caller omits one. `slug` is deliberately outside the column-level `INSERT`/`UPDATE` grants, so a client cannot choose a colliding or misleading URL. Admins write these tables directly through RLS (`private.is_admin()`); every insert, update and delete is copied into `audit_logs` by `private.audit_catalog_row`. Deactivate (`is_active = false`) instead of deleting, because `laboratory_tests` and `package_tests` reference the canonical row with `on delete restrict`.

Signed-in users may read inactive canonical rows so a laboratory console can still name a test that an admin has since deactivated; anonymous visitors see active rows only. The catalogue is public knowledge either way, so this widens convenience, not confidentiality.

Duplicate control: slug uniqueness + a `merge_diagnostic_tests(source, target)` admin RPC that repoints `laboratory_tests`/`package_tests` inside a transaction, then deactivates the source. Booking items keep their name snapshot, so history is unaffected.

### 4.8 `laboratory_tests` — the price book

```sql
create table public.laboratory_tests (
  id                  uuid primary key default gen_random_uuid(),
  laboratory_id       uuid not null references public.laboratories(id) on delete cascade,
  diagnostic_test_id  uuid not null references public.diagnostic_tests(id) on delete restrict,
  price_paise         bigint not null check (price_paise > 0),
  list_price_paise    bigint check (list_price_paise is null or list_price_paise >= price_paise),
  is_available        boolean not null default true,
  home_collection_available boolean not null default true,
  report_tat_hours    integer check (report_tat_hours > 0),
  preparation_notes   text,
  updated_by          uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (laboratory_id, diagnostic_test_id),
  unique (laboratory_id, id)   -- enables composite FKs from package_tests
);
create index laboratory_tests_offer_idx
  on public.laboratory_tests (diagnostic_test_id, price_paise)
  where is_available;
create index laboratory_tests_lab_idx on public.laboratory_tests (laboratory_id);
```

The `(laboratory_id, diagnostic_test_id)` uniqueness is the core of the pricing model: **one canonical identity, many prices.**

Writes are RPC-only. `authenticated` has `SELECT` on this table and no `INSERT`/`UPDATE`/`DELETE` grant, so PostgREST cannot mutate a price even with a valid session. `bulk_upsert_lab_tests` (manager-only, at most 500 rows, two-pass validation) and `delete_lab_test` (refuses a row referenced by a package) are the only write paths. The trigger `private.audit_lab_test_row` records every insert, price change, update, merge and delete with the old and new amounts, so a future definer function cannot change a price without leaving an audit row.

### 4.9 `test_packages` and `package_tests`

```sql
create table public.test_packages (
  id            uuid primary key default gen_random_uuid(),
  laboratory_id uuid not null references public.laboratories(id) on delete cascade,
  name          text not null check (char_length(name) between 2 and 160),
  description   text,
  price_paise   bigint not null check (price_paise > 0),
  list_price_paise bigint check (list_price_paise is null or list_price_paise >= price_paise),
  is_active     boolean not null default true,
  home_collection_available boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (laboratory_id, name),
  unique (id, laboratory_id)
);

create table public.package_tests (
  package_id         uuid not null,
  laboratory_id      uuid not null,
  diagnostic_test_id uuid not null,
  primary key (package_id, diagnostic_test_id),
  -- tenancy: package must belong to the same lab
  foreign key (package_id, laboratory_id)
    references public.test_packages (id, laboratory_id) on delete cascade,
  -- tenancy: the lab must actually offer the test
  foreign key (laboratory_id, diagnostic_test_id)
    references public.laboratory_tests (laboratory_id, diagnostic_test_id) on delete restrict
);
```

Composite FKs make it **impossible** to build a package containing another lab's test, or a test the lab does not sell. This is enforced by the database, not by application code.

`save_test_package` is the only write path. It validates the name, prices and item set, checks every selected test against the lab's own price book, then replaces the package row and its `package_tests` set in one transaction. The audit row contains both prices and the full test-id set. `package_tests` and `test_packages` also have `SELECT`-only grants, so a direct `PATCH` cannot bypass the check.

### 4.10 `bookings`

```sql
create table public.bookings (
  id                uuid primary key default gen_random_uuid(),
  booking_number    text not null unique,             -- LS-2601-000123
  patient_id        uuid not null references public.profiles(id) on delete restrict,
  laboratory_id     uuid not null references public.laboratories(id) on delete restrict,
  status            public.booking_status not null default 'pending',
  collection_type   public.collection_type not null,

  scheduled_date    date not null,
  scheduled_slot    text check (scheduled_slot ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),

  patient_name      text not null,
  patient_phone     text not null check (patient_phone ~ '^\+?[0-9]{10,15}$'),
  patient_email     citext,

  address_line      text,
  address_locality  text,
  address_city      text,
  address_pincode   text check (address_pincode ~ '^[1-9][0-9]{5}$'),
  address_latitude  double precision,
  address_longitude double precision,

  notes             text check (char_length(notes) <= 1000),

  subtotal_paise        bigint not null check (subtotal_paise >= 0),
  discount_paise        bigint not null default 0 check (discount_paise >= 0),
  home_collection_fee_paise bigint not null default 0 check (home_collection_fee_paise >= 0),
  total_paise           bigint not null check (total_paise >= 0),

  payment_mode      text not null default 'pay_at_lab' check (payment_mode in ('pay_at_lab')),
  payment_status    public.payment_status not null default 'unpaid',

  client_request_id uuid not null,
  cancellation_reason text,
  cancelled_by      uuid references public.profiles(id) on delete set null,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  confirmed_at timestamptz,
  completed_at timestamptz,
  closed_at    timestamptz,

  unique (patient_id, client_request_id),
  constraint home_collection_requires_address check (
    collection_type <> 'home_collection'
    or (address_line is not null and address_locality is not null
        and address_pincode is not null and address_latitude is not null
        and address_longitude is not null and scheduled_slot is not null)
  ),
  constraint total_math check (
    total_paise = subtotal_paise - discount_paise + home_collection_fee_paise
  ),
  constraint cancelled_needs_reason check (
    status <> 'cancelled' or (cancellation_reason is not null and cancelled_by is not null)
  )
);
create index bookings_patient_idx on public.bookings (patient_id, created_at desc);
create index bookings_lab_status_idx on public.bookings (laboratory_id, status, scheduled_date);
create index bookings_open_idx on public.bookings (laboratory_id, created_at)
  where status in ('pending','confirmed');
create index bookings_number_idx on public.bookings (booking_number);
create index bookings_expiry_idx on public.bookings (created_at) where status = 'pending';
```

`total_math` is a CHECK, not a trigger: the arithmetic invariant can never drift.

### 4.11 `booking_items` (immutable price snapshot)

```sql
create table public.booking_items (
  id                 uuid primary key default gen_random_uuid(),
  booking_id         uuid not null references public.bookings(id) on delete cascade,
  item_type          public.item_type not null,
  diagnostic_test_id uuid references public.diagnostic_tests(id) on delete set null,
  package_id         uuid references public.test_packages(id) on delete set null,
  name_snapshot      text not null,
  unit_price_paise   bigint not null check (unit_price_paise > 0),
  quantity           smallint not null default 1 check (quantity between 1 and 10),
  line_total_paise   bigint not null check (line_total_paise = unit_price_paise * quantity),
  constraint item_reference_matches_type check (
    (item_type = 'test'    and diagnostic_test_id is not null and package_id is null) or
    (item_type = 'package' and package_id is not null and diagnostic_test_id is null)
  )
);
create index booking_items_booking_idx on public.booking_items (booking_id);
create index booking_items_test_idx on public.booking_items (diagnostic_test_id);
```

No UPDATE/DELETE policy exists for `authenticated` — items are write-once.

### 4.12 `booking_status_history` (append-only)

```sql
create table public.booking_status_history (
  id           bigint generated always as identity primary key,
  booking_id   uuid not null references public.bookings(id) on delete cascade,
  from_status  public.booking_status,
  to_status    public.booking_status not null,
  actor_id     uuid references public.profiles(id) on delete set null,
  actor_kind   text not null check (actor_kind in ('patient','lab_member','admin','system')),
  reason       text check (char_length(reason) <= 1000),
  created_at   timestamptz not null default now()
);
create index booking_history_booking_idx on public.booking_status_history (booking_id, created_at);
```

### 4.13 `reviews`

```sql
create table public.reviews (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid not null unique references public.bookings(id) on delete restrict,
  laboratory_id  uuid not null references public.laboratories(id) on delete cascade,
  patient_id     uuid not null references public.profiles(id) on delete cascade,
  rating         smallint not null check (rating between 1 and 5),
  comment        text check (char_length(comment) between 1 and 2000),
  is_visible     boolean not null default true,
  moderated_by   uuid references public.profiles(id) on delete set null,
  moderated_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index reviews_lab_idx on public.reviews (laboratory_id, created_at desc) where is_visible;
```

Writes go through `submit_review(uuid, smallint, text)`: verified email, patient ownership of the booking and `bookings.status = 'completed'` are all checked inside the `SECURITY DEFINER` RPC with the booking row locked; `unique (booking_id)` gives one review per booking. `moderate_review(uuid, boolean, text)` is an AAL2-admin RPC; hiding requires a ≥10-character reason and notifies the author. `private.refresh_lab_rating()` recomputes `laboratories.rating_avg/rating_count` from source on insert/update/visibility change — denormalised for search sorting, never incremented (no drift). Public profiles read `get_lab_reviews(uuid, integer)`, a `security invoker` function that returns only visible reviews for verified, non-archived labs and no patient identifiers.

### 4.14 `notifications` + `notification_outbox`

```sql
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  type       text not null,                 -- booking.confirmed, lab.verified, complaint.reply
  title      text not null,
  body       text not null,
  data       jsonb not null default '{}',   -- ids only, never PII
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id)
  where read_at is null;

create table public.notification_outbox (
  id              bigint generated always as identity primary key,
  notification_id uuid references public.notifications(id) on delete cascade,
  channel         public.notification_channel not null,
  recipient       citext not null,
  subject         text,
  payload         jsonb not null,
  status          public.outbox_status not null default 'pending',
  attempts        smallint not null default 0,
  last_error      text,
  scheduled_at    timestamptz not null default now(),
  sent_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index outbox_pending_idx on public.notification_outbox (scheduled_at)
  where status in ('pending','failed');
```

No policy grants `authenticated` access to the outbox — it is service-role only. `supabase/config.toml` enables Realtime locally and the M7 migration adds `public.notifications` to `supabase_realtime` idempotently. The client subscribes with `user_id=eq.{uid}`; Realtime respects RLS for Postgres changes and the TanStack Query cache remains valid if a channel drops.

M6 moved these two tables forward from the old engagement migration because every booking transition enqueues notifications atomically. The drain path is `private.claim_outbox()` → public service-role wrappers (`claim_notification_outbox`, `mark_notification_outbox_sent`, `mark_notification_outbox_failed`) → the `notification-outbox-drain` Edge Function. `verify_jwt = true` and an explicit check of the service-role `Authorization` header run before any claim, so an anon-key request cannot drain the queue even if PostgREST exposes `public`. The function uses Resend and retries with backoff after five attempts move a row to `dead`.

### 4.15 `complaints`

```sql
create table public.complaints (
  id             uuid primary key default gen_random_uuid(),
  complainant_id uuid not null references public.profiles(id) on delete restrict,
  laboratory_id  uuid references public.laboratories(id) on delete set null,
  booking_id     uuid references public.bookings(id) on delete set null,
  subject        text not null check (char_length(subject) between 5 and 200),
  description    text not null check (char_length(description) between 20 and 4000),
  status         public.complaint_status not null default 'open',
  assigned_to    uuid references public.profiles(id) on delete set null,
  resolution     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  resolved_at    timestamptz
);
create index complaints_status_idx on public.complaints (status, created_at);
```

`submit_complaint(jsonb)` requires a verified email, validates subject (5–200), description (20–4000) and any named lab or booking, and refuses a lab that is not listed. `assign_complaint(uuid, uuid)` and `set_complaint_status(uuid, complaint_status, text)` are AAL2-admin RPCs: assignment moves `open → under_review`, closing requires a ≥10-character resolution, and every action writes an audit row plus a patient notification.

### 4.16 `audit_logs` (append-only, admin-read)

```sql
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles(id) on delete set null,
  actor_role  public.app_role,
  action      text not null,              -- booking.status_changed, lab.verified
  entity_type text not null,
  entity_id   uuid,
  before      jsonb,
  after       jsonb,
  ip          inet,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index audit_entity_idx on public.audit_logs (entity_type, entity_id, created_at desc);
create index audit_actor_idx  on public.audit_logs (actor_id, created_at desc);
```

Written by `SECURITY DEFINER` RPCs through `private.write_audit(...)`: laboratory creation, submission, every verification decision, suspend / reinstate / archive, every canonical category and test change, every price-book insert, price change, merge and deletion, booking status transitions, review submission/moderation, complaint submission/assignment/status changes, staff invite/role/active changes, role grants/revocations and account erasure. The last two are table-level triggers, so a new provisioning or deletion path cannot skip the record. `actor_role` is null for system actors (no JWT) instead of being mislabelled as a patient. `before/after` contain changed fields only, with no patient contact data. No client role has `INSERT`; admins have `SELECT` only. Signed-URL document views remain outside `audit_logs` (storage API concern).

### 4.17 Supporting tables

```sql
create table public.lab_operating_hours (
  laboratory_id uuid not null references public.laboratories(id) on delete cascade,
  day_of_week   smallint not null check (day_of_week between 0 and 6),
  opens_at      time,
  closes_at     time,
  is_closed     boolean not null default false,
  primary key (laboratory_id, day_of_week),
  constraint hours_valid check (is_closed or (opens_at is not null and closes_at is not null
                                              and opens_at < closes_at))
);

create table public.app_settings (
  key        text primary key,
  value      jsonb not null,
  is_public  boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
```

`app_settings` holds platform config (city list, booking SLA hours, default cancellation window). Public keys (city, SLA copy) are readable anonymously; the rest admin-only.

## 5. Booking state machine

```mermaid
stateDiagram-v2
    [*] --> pending : patient creates
    pending --> confirmed : lab member
    pending --> rejected : lab member (reason)
    pending --> cancelled : patient
    pending --> expired : system (SLA 24h)
    confirmed --> completed : lab member
    confirmed --> cancelled : patient (before cutoff) / lab (reason)
    confirmed --> no_show : lab member
    rejected --> [*]
    cancelled --> [*]
    completed --> [*]
    no_show --> [*]
    expired --> [*]
```

| From | To | Allowed actor | Extra rule |
|---|---|---|---|
| pending | confirmed | owner, manager, staff of lab | lab is `verified` and not suspended |
| pending | rejected | owner, manager, staff | reason required (≥10 chars) |
| pending | cancelled | patient (owner of booking) | anytime while pending |
| pending | expired | system | `now() > created_at + sla_hours` |
| confirmed | completed | owner, manager, staff | `scheduled_date <= today` advisory only |
| confirmed | cancelled | patient | `now() < slot_start - cutoff_hours` |
| confirmed | cancelled | owner, manager | reason required |
| confirmed | no_show | owner, manager, staff | after scheduled slot |

Enforcement lives in `public.transition_booking(uuid, booking_status, text)`:
1. `select ... for update` on the booking (serialises concurrent transitions).
2. Resolve `actor_kind` from `auth.uid()` + membership/admin check.
3. Look up the matrix; raise `CONFLICT` if not permitted.
4. Write history, timestamps, notification rows, audit row — same transaction.

Terminal states are immutable: the matrix has no outgoing edges, and a trigger rejects any direct status write that is not part of a sanctioned RPC (`set_config('labscout.transition', ...)` guard).

`app_settings.booking` holds the platform rules (`sla_hours=24`, `cutoff_hours=4`) and is anonymously readable. Dates and slots are interpreted in Asia/Kolkata while stored as `timestamptz`; a slot is one hour long and must fit wholly inside the lab's `lab_operating_hours` window. Home collection additionally needs a geocoded primary address, an address inside the configured radius and available daily capacity. All of this is rechecked inside `create_booking`, never trusted from the form.

## 6. RPC contracts

| RPC | Security | Purpose |
|---|---|---|
| `create_booking(payload jsonb)` | definer | Validate + price + insert booking/items/history/notifications atomically |
| `transition_booking(booking_id uuid, next booking_status, reason text)` | definer | State machine + authorization + history |
| `expire_stale_bookings()` | definer, service role | Pending older than `sla_hours` → `expired`; called by `pg_cron` or an external scheduler |
| `claim_notification_outbox(limit integer)` | definer, service role | Atomically claim pending/failed rows for the drain function |
| `mark_notification_outbox_sent(id bigint, provider_id text)` | definer, service role | Mark a claimed row sent |
| `mark_notification_outbox_failed(id bigint, error text)` | definer, service role | Mark a claimed row failed/dead with backoff |
| `bulk_upsert_lab_tests(lab_id uuid, items jsonb)` | definer | Manager-only, all-or-nothing price-book upsert: pass 1 validates every row (at most 500), pass 2 writes |
| `delete_lab_test(lab_id uuid, offer_id uuid)` | definer | Manager-only removal; refuses a test referenced by a package |
| `save_test_package(lab_id uuid, package_id uuid, payload jsonb)` | definer | Manager-only atomic replacement of a package and its item set |
| `search_diagnostic_tests(query text, limit integer)` | invoker | Trigram-assisted canonical test search; RLS still applies |
| `create_laboratory(payload jsonb)` | definer | Draft laboratory + owner membership + slug + audit row |
| `save_laboratory_address(lab_id uuid, payload jsonb)` | definer | Manager-only primary address upsert |
| `save_lab_operating_hours(lab_id uuid, hours jsonb)` | definer | Manager-only weekly schedule replacement |
| `laboratory_verification_gaps(lab_id uuid)` | definer | Member/admin read of the missing structural items |
| `submit_laboratory_for_verification(lab_id uuid, documents jsonb)` | definer | Validate storage metadata + completeness → new version, `pending_verification` |
| `review_laboratory_verification(verification_id uuid, decision verification_status, note text)` | definer | Admin decision (note ≥ 20 chars) + lab status sync + audit |
| `admin_set_laboratory_status(lab_id uuid, status laboratory_status, note text)` | definer | Suspend / reinstate / archive with a reason and audit row |
| `invite_lab_member(lab_id uuid, email text, role lab_member_role)` | definer | Owner-only; adds an existing verified user and notifies them |
| `set_lab_member_role(lab_id uuid, user uuid, role lab_member_role)` | definer | Owner-only role change; ownership transfer is out of MVP |
| `set_lab_member_active(lab_id uuid, user uuid, active boolean)` | definer | Owner-only access toggle; M3 trigger protects the last active owner |
| `merge_diagnostic_tests(source uuid, target uuid)` | definer | Admin dedupe (AAL2) |
| `delete_my_account()` | definer | Require a password-created session younger than 5 minutes, then anonymise profile, ban the auth user, revoke every session and retain bookings (ADR-022) |
| `search_test_offers(...)` | invoker | Filtered, paginated price comparison |
| `search_laboratories(...)` | invoker | Filtered, paginated lab directory |
| `submit_review(booking_id uuid, rating smallint, comment text)` | definer | One review per completed booking owned by the caller |
| `moderate_review(review_id uuid, visible boolean, note text)` | definer, AAL2 admin | Hide/restore with a reason; recomputes rating and notifies author |
| `get_lab_reviews(lab uuid, limit integer)` | invoker | Visible reviews for a verified lab, no patient PII |
| `submit_complaint(payload jsonb)` | definer | Verified patient submission with lab/booking checks and admin alerts |
| `assign_complaint(complaint_id uuid, assignee uuid)` | definer, AAL2 admin | Assign to an admin; moves open → under_review |
| `set_complaint_status(complaint_id uuid, status complaint_status, resolution text)` | definer, AAL2 admin | Close/dismiss with a written resolution or update status |
| `mark_all_notifications_read()` | definer | Mark the caller's unread notifications read |
| `get_patient_dashboard()` | invoker | Live patient booking/review/notification/complaint counts |
| `get_lab_dashboard(lab uuid)` | invoker | Membership-checked live lab aggregates and 30-day series |
| `get_admin_dashboard()` | invoker | Admin-only live platform counts and SLA queues |

All definer functions start with `set search_path = ''` and use fully qualified names. Every one begins with explicit authorization; `security definer` bypasses RLS, so the function *is* the policy. Admin writes — including the existing verification, suspension and catalogue merge RPCs — now call `private.require_admin()`, which checks the global role **and** that the JWT carries `aal = 'aal2'`. Dashboard functions are `security invoker` and raise `AUTH_REQUIRED`/`FORBIDDEN` before returning aggregates.

Rate limits are enforced in the same layer. `private.rate_limit_counters` holds one sliding-window row per `(scope, user)`; `private.rate_limit(scope, limit, window)` upserts that row atomically and raises `RATE_LIMITED: <scope>` over the cap. Reviews (5/day) and complaints (3/day) are capped by BEFORE INSERT triggers, so even a future write path that skips the RPC is covered. Bookings keep their M6 advisory-lock counter (10/h plus 3 open) rather than the shared table; both are race-free, and the difference is documented in `SECURITY.md` (ADR-021).

Every RPC that creates patient-visible records must call `private.require_verified_email()` first; it raises `AUTH_REQUIRED` when there is no session and `EMAIL_UNVERIFIED` when GoTrue has not confirmed the address. It is not executable by clients, only by the wrappers.

### `create_booking` validation order

1. `auth.uid()` present, profile not deleted, `email_confirmed_at` not null.
2. Rate limit: ≤10 bookings/hour/patient (`private.rate_limit`).
3. Lab exists, `status='verified'`, not suspended/archived.
4. Every item's `laboratory_tests` row exists, `is_available`, belongs to that lab (`select ... for share`).
5. Home collection: lab supports it; distance from lab geo to submitted point ≤ `home_collection_radius_km`; daily capacity not exceeded; slot inside operating hours.
6. `scheduled_date` between today and today+30.
7. Recompute `subtotal`, `fee`, `total` from DB. **Client-submitted prices are ignored entirely.**
8. Insert booking (idempotent on `(patient_id, client_request_id)`), items, initial history, audit, notifications + outbox.
9. Return `(booking_id, booking_number, total_paise)`.

## 7. Public read models (security_invoker)

```sql
create view public.v_public_lab_tests
with (security_invoker = true) as
select
  lt.id as offer_id,
  lt.laboratory_id,
  l.slug as laboratory_slug,
  l.name as laboratory_name,
  l.rating_avg,
  l.rating_count,
  la.locality,
  la.pincode,
  la.latitude,
  la.longitude,
  dt.id as diagnostic_test_id,
  dt.slug as test_slug,
  dt.name as test_name,
  dt.short_name,
  tc.name as category_name,
  lt.price_paise,
  lt.list_price_paise,
  lt.home_collection_available,
  lt.report_tat_hours,
  lt.updated_at as price_updated_at
from public.laboratory_tests lt
join public.laboratories l on l.id = lt.laboratory_id
join public.laboratory_addresses la on la.laboratory_id = l.id and la.is_primary
join public.diagnostic_tests dt on dt.id = lt.diagnostic_test_id
join public.test_categories tc on tc.id = dt.category_id
where lt.is_available and l.status = 'verified' and l.archived_at is null
  and dt.is_active and tc.is_active;
```

Even though the `WHERE` clause already filters, RLS remains the authority — defence in depth. `security_invoker` is non-negotiable (ADR-004).

The directory card model derives its counts from the current price book, so a card never advertises a test the lab has removed:

```sql
create view public.v_public_laboratory_cards
with (security_invoker = true) as
select
  l.id, l.slug, l.name, l.description,
  l.nabl_accredited, l.home_collection_available, l.home_collection_fee_paise,
  l.rating_avg, l.rating_count,
  la.locality, la.city, la.pincode, la.latitude, la.longitude,
  count(lt.id) filter (where lt.is_available) as test_count,
  min(lt.price_paise) filter (where lt.is_available) as min_price_paise
from public.laboratories l
left join public.laboratory_addresses la on la.laboratory_id = l.id and la.is_primary
left join public.laboratory_tests lt on lt.laboratory_id = l.id
where l.status = 'verified' and l.archived_at is null
group by l.id, l.slug, l.name, l.description,
         l.nabl_accredited, l.home_collection_available, l.home_collection_fee_paise,
         l.rating_avg, l.rating_count,
         la.locality, la.city, la.pincode, la.latitude, la.longitude;
```

M5 replaces that card view with a `create or replace` that joins `diagnostic_tests` and `test_categories` and applies `is_active` to both filters. The column list, `security_invoker` option and grants are unchanged; without this, a card could advertise a test the comparison view no longer shows.

M5 adds one more aggregate read model:

```sql
create view public.v_public_test_summaries
with (security_invoker = true) as
select
  dt.id as diagnostic_test_id, dt.slug::text as test_slug,
  dt.name as test_name, dt.short_name, dt.category_id, tc.name as category_name,
  dt.sample_type, dt.fasting_required, dt.report_tat_hours,
  count(distinct lt.laboratory_id)::integer as laboratory_count,
  min(lt.price_paise) as min_price_paise,
  max(lt.price_paise) as max_price_paise
from public.diagnostic_tests dt
join public.test_categories tc on tc.id = dt.category_id
join public.laboratory_tests lt on lt.diagnostic_test_id = dt.id and lt.is_available
join public.laboratories l on l.id = lt.laboratory_id
where l.status = 'verified' and l.archived_at is null
  and dt.is_active and tc.is_active
group by dt.id, dt.slug, dt.name, dt.short_name, dt.category_id,
         tc.name, dt.sample_type, dt.fasting_required, dt.report_tat_hours;
```

A canonical test appears only when at least one verified laboratory publishes an available price for it. The price is preserved in integer paise; nothing is rounded in SQL or in the UI.

### Public search RPCs (M5, ADR-017)

| Function | Reads | Filters | Sorts |
|---|---|---|---|
| `search_test_summaries(p_query, p_category, p_limit, p_offset)` | `v_public_test_summaries` | query, category | similarity, then price, then name |
| `search_test_offers(p_query, p_test, p_locality, p_min_price, p_max_price, p_home_collection, p_sort, p_lat, p_lng, p_limit, p_offset)` | `v_public_lab_tests` | query, test, area/pincode, exact paise bounds, home collection | `price_asc`, `price_desc`, `rating`, `distance`, `relevance` |
| `search_laboratories(p_query, p_locality, p_home_collection, p_sort, p_lat, p_lng, p_limit, p_offset)` | `v_public_laboratory_cards` | query, area/pincode, home collection | `rating`, `name`, `distance`, `relevance` |

All three are `security invoker`, `stable`, `set search_path = ''`, granted `EXECUTE` to `anon`/`authenticated`, and use typed parameters only — sort keys are compared in `CASE` expressions, never interpolated into dynamic SQL. Each returns the requested page plus `total_count` (page size capped at 50) so a page section needs exactly one RPC call, including "show more". No keyset cursor is used on public pages: bounded offset paging with a single count is simpler and fast at city scale.

Query matching uses `pg_trgm` similarity (`> 0.25`) plus `ILIKE` over canonical name, short name and aliases. `p_query` is *not* used by the admin catalog RPC, `search_diagnostic_tests`, which serves a different audience.

Distance is a haversine expression over the primary address coordinates, computed only when both `p_lat` and `p_lng` are supplied after an explicit location action. Without coordinates `distance_km` is null and a distance sort falls back to the stable price/name order. PostGIS is not installed, so there is no geography column or spatial index yet (ADR-017).

## 8. RLS matrix

`S`=select, `I`=insert, `U`=update, `D`=delete, `–`=no access.

| Table | anon | patient | lab member | admin |
|---|---|---|---|---|
| profiles | – | S/U own (name, phone, avatar, city) | S/U own | S all |
| user_roles | – | S own | S own | S all; no client writes |
| laboratories | S verified only | S verified | S own labs; U profile columns only (status is RPC-only) | S/U all |
| laboratory_members | – | S own rows | S same-lab | S all; staff writes via owner-only RPC |
| laboratory_addresses | S of verified labs | S of verified labs | S own; U via RPC | S of verified labs; U via RPC |
| laboratory_verifications | – | – | S own lab | S all; writes via RPC |
| laboratory_documents | – | – | S own lab | S all |
| test_categories | S active | S all | S all | S/I/U all (column grants) |
| diagnostic_tests | S active | S all | S all | S/I/U all (column grants) |
| laboratory_tests | S available+verified | S available+verified | S own lab; writes via RPC | S all |
| test_packages | S active+verified | S active+verified | S own lab; writes via RPC | S all |
| package_tests | S of public packages | S of public packages | S own lab; writes via RPC | S all |
| bookings | – | S own; I via RPC only | S lab; U **never** (RPC only) | S all; U never |
| booking_items | – | S own booking | S lab booking | S all |
| booking_status_history | – | S own booking | S lab booking | S all |
| reviews | S visible | S visible + own hidden; writes via RPC | S own lab | S all; writes via AAL2 RPC |
| notifications | – | S/U own (read_at) | S/U own | S all |
| notification_outbox | – | – | – | – (service role) |
| complaints | – | S own; writes via RPC | S about own lab | S all; writes via AAL2 RPC |
| audit_logs | – | – | – | S only (written by definer RPCs; no client INSERT) |
| lab_operating_hours | S verified labs | S verified labs | S own; writes via RPC | S of verified labs |
| app_settings | S public keys | S public keys | S public keys | S/I/U all |

Notes on the M4 rows:

- Canonical category and test writes are admin-only through RLS **and** column-level grants. `slug`, `search_vector`, `id` and timestamps are not writable; `slug` is generated by a trigger.
- `laboratory_tests`, `test_packages` and `package_tests` grant `SELECT` only. Every write is a `SECURITY DEFINER` RPC starting with `private.require_lab_manager`, so revocation and manager checks cannot be bypassed by calling PostgREST directly.
- Public `SELECT` policies on the price book require an active canonical test and a `verified`, non-archived laboratory. A draft or suspended lab's prices never leak to `anon`.
- M5 notes: the three public search RPCs are `security_invoker`, so the matrix above applies unchanged to every result. `v_public_test_summaries` and `v_public_laboratory_cards` grant `SELECT` only. No new table is introduced for discovery. Package and lab-profile pages read the same RLS-protected tables as the RPCs, so suspending a laboratory removes its profile, prices, packages and search hits in one transaction.
- M7 notes: no client role has direct write access to `reviews`, `complaints`, `laboratory_members`, `bookings` or `booking_status_history`. Anon may read only visible reviews. A patient can read their own hidden review but cannot change visibility; a lab member can read all reviews for their lab. Staff management writes are owner-only definer RPCs, and the last-active-owner trigger is independent of the UI.

Helper functions (schema `private`, not exposed by PostgREST):

```sql
create or replace function private.has_role(p_role public.app_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles
                 where user_id = auth.uid() and role = p_role);
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('admin');
$$;

create or replace function private.is_lab_member(p_lab uuid, p_roles public.lab_member_role[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.laboratory_members m
                 where m.laboratory_id = p_lab and m.user_id = auth.uid()
                   and m.is_active and (p_roles is null or m.role = any(p_roles)));
$$;

create or replace function private.is_email_verified() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users
                 where id = auth.uid() and email_confirmed_at is not null);
$$;

create or replace function private.has_admin_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() and coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', 'aal1'
  ) = 'aal2';
$$;

-- private.require_admin() raises AUTH_REQUIRED, FORBIDDEN or MFA_REQUIRED.
```

Policies call these helpers instead of sub-selecting `user_roles` inline — that is what prevents infinite recursion in RLS. Admin **write** policies on canonical categories, canonical tests and `app_settings` use `has_admin_mfa()`; read policies stay on `is_admin()`.

Representative policies:

```sql
alter table public.bookings enable row level security;

create policy bookings_patient_read on public.bookings
  for select to authenticated
  using (patient_id = (select auth.uid()));

create policy bookings_lab_read on public.bookings
  for select to authenticated
  using (private.is_lab_member(laboratory_id));

create policy bookings_admin_read on public.bookings
  for select to authenticated
  using (private.is_admin());

-- deliberately no INSERT/UPDATE/DELETE policies: writes go through RPCs
```

`(select auth.uid())` is wrapped in a subselect so Postgres caches it once per statement instead of once per row — measurable on large scans.

## 9. Functions, triggers, jobs

| Object | Type | Purpose |
|---|---|---|
| `set_updated_at()` | trigger fn | Generic `updated_at` maintenance |
| `sync_profile_email()` | trigger on `auth.users` | Keep `profiles.email` in sync |
| `seed_patient_role()` | trigger on `profiles` insert | Grant `patient` |
| `enforce_lab_has_owner()` | trigger on `laboratory_members` | Prevent orphan labs |
| `set_catalog_slug()` | trigger fn | Generate a unique canonical slug when the admin omits one |
| `audit_catalog_row()` | trigger fn | Audit canonical category and test insert/update/delete |
| `audit_lab_test_row()` | trigger fn | Audit price-book create, price change, update, merge and delete with old→new |
| `search_test_summaries()` | public SQL fn, invoker | Typo-tolerant canonical test directory with price range and lab count |
| `search_test_offers()` | public SQL fn, invoker | Filtered price comparison, one page + `total_count` |
| `search_laboratories()` | public SQL fn, invoker | Filtered laboratory directory, one page + `total_count` |
| `guard_booking_status()` | trigger on `bookings` | Allow status change only with `labscout.transition` session flag set by RPC |
| `audit_row_change()` | trigger fn | Write `audit_logs` for configured tables |
| `private.has_admin_mfa()` / `private.require_admin()` | helpers | Enforce AAL2 on every admin write |
| `refresh_lab_rating()` | trigger on `reviews` | Recompute aggregates from source |
| `private.rate_limit()` / `rate_limit_patient_write()` | internal helper + BEFORE INSERT triggers | Atomic per-user daily caps on reviews (5) and complaints (3) |
| `audit_role_change()` / `audit_account_erasure()` | triggers on `user_roles` / `profiles` | Audit role grants and account anonymisation |
| `get_patient_dashboard()` / `get_lab_dashboard(uuid)` / `get_admin_dashboard()` | invoker functions | Live portal aggregates, no mock rows |
| `get_lab_reviews(uuid, integer)` | invoker function | Public visible-review feed |
| `submit_review()` / `moderate_review()` | definer RPCs | Completed-booking gate and AAL2 moderation |
| `submit_complaint()` / `assign_complaint()` / `set_complaint_status()` | definer RPCs | Patient submission and AAL2 triage |
| `invite_lab_member()` / `set_lab_member_role()` / `set_lab_member_active()` | definer RPCs | Owner-only staff management |
| `enqueue_booking_notification()` | trigger on `booking_status_history` | Insert in-app + outbox rows |
| `expire_stale_bookings()` | `pg_cron` every 15 min | `pending` older than SLA → `expired` |
| `purge_expired_outbox()` | `pg_cron` daily | Retention on sent/failed rows |

## 10. Migration plan

Files follow the Supabase CLI convention `<UTC timestamp>_<name>.sql`; the timestamp decides apply order.

| Migration | Contents |
|---|---|
| `20261118090000_init` | Extensions, `private` schema, enums, `set_updated_at`, `health_check()` |
| `20261118090100_identity` | `profiles`, `user_roles`, helpers, auth triggers, RLS |
| `20261118090200_account_lifecycle` | `require_verified_email()`, `delete_my_account()` |
| `20261118090300_avatars_storage` | Private `avatars` bucket, per-user storage policies |
| `20261118090400_laboratories` | Laboratories, members, addresses, operating hours, verification versions, documents, `audit_logs`, onboarding/verification RPCs, RLS |
| `20261118090500_lab_documents_storage` | Private `lab-documents` bucket, insert/select/delete policies, no update policy |
| `20261118090600_catalog` | Categories, tests, lab tests, packages, package tests, audit triggers, price-book/package/merge RPCs, canonical search, public views, RLS |
| `20261118090650_search` | M5: test summary view, replacement lab card view, three public search RPCs, grants |
| `20261118090700_bookings` | M6: `app_settings`, notifications + outbox, bookings/items/history, state machine, `create_booking`, `transition_booking`, outbox claim/mark RPCs, RLS, optional `pg_cron` sweep |
| `20261118090800_engagement` | M7: AAL2 admin gate, reviews + rating trigger, complaints, staff RPCs, notification centre, Realtime publication, dashboard aggregates, RLS/grants/audit |
| `20261125110000_hardening` | M8: shared rate limiter, review/complaint caps, system-actor audit roles, role-grant and erasure audit triggers |
| `20261125120000_reauth` | M8: fresh-session password reauthentication gate on `delete_my_account()` |
| `20261118091000_hardening` | Rate-limit table/function, remaining indexes, grants/revokes |

Every migration is forward-only and paired with a pgTAP test file. `supabase db diff` is used to *check* drift, never to author migrations.

## 11. Data lifecycle

| Data | Retention | Deletion behaviour |
|---|---|---|
| `profiles` | Until user deletes | Anonymised: name → `Deleted user`, email/phone scrubbed, `deleted_at` set; auth user banned |
| `bookings` + items | 3 years (legal/financial trace) | Never hard-deleted; patient link retained (anonymised profile) |
| `booking_status_history`, `audit_logs` | 3 years | Append-only, no delete policy |
| `laboratory_documents` | Until verification + 1 year after lab closure | Storage object removed via Edge Function, row retained as tombstone |
| `notifications` | 12 months | Purged by cron |
| `notification_outbox` | 30 days after sent | Purged by cron |
| `reviews` | Life of lab | Hidden, not deleted, on moderation; author remains an anonymised profile |
| `complaints` | 3 years after closure | Never hard-deleted while linked to a booking; resolution text stays with the case |
