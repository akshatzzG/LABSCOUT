-- =============================================================================
-- 20261118090400_laboratories — onboarding, addresses, hours, verification, audit
-- =============================================================================
-- Authority model (DATABASE_SCHEMA.md §4.4):
--   * a global `lab_owner` role grants nothing on its own;
--   * every lab capability comes from `laboratory_members`;
--   * status changes are RPC-only, so a column grant cannot be widened into a
--     privilege escalation.
--
-- Verification is versioned: each submission inserts a new
-- `laboratory_verifications` row, and documents belong to that version. The lab
-- row carries the *current* public state; the history stays auditable.
--
-- Documents are attached in the same transaction as the submission. The client
-- uploads bytes first, then passes storage paths; this function reads the real
-- MIME type and size from `storage.objects`, so a forged payload cannot smuggle
-- an executable or a 50 MB file past the bucket policy.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
-- Storage folder names are client-influenced. A cast error inside an RLS policy
-- would turn a bad path into a 500, so parse defensively.
create or replace function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception
  when others then return null;
end;
$$;

create or replace function private.is_lab_member(
  p_lab uuid,
  p_roles public.lab_member_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.laboratory_members m
    where m.laboratory_id = p_lab
      and m.user_id = auth.uid()
      and m.is_active
      and (p_roles is null or m.role = any (p_roles))
  );
$$;

comment on function private.is_lab_member(uuid, public.lab_member_role[]) is
  'Per-laboratory authority. Definer so RLS policies never recurse through laboratory_members.';

create or replace function private.require_lab_manager(p_lab uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not private.is_lab_member(
    p_lab,
    array['owner', 'manager']::public.lab_member_role[]
  ) then
    raise exception 'FORBIDDEN';
  end if;
end;
$$;

create or replace function private.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not private.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
create table public.laboratories (
  id uuid primary key default gen_random_uuid(),
  slug extensions.citext not null unique,
  name text not null,
  legal_name text,
  description text,
  logo_path text,
  status public.laboratory_status not null default 'draft',
  phone text not null,
  email extensions.citext not null,
  website text,
  registration_number text,
  gstin text,
  nabl_accredited boolean not null default false,
  established_year smallint,

  home_collection_available boolean not null default false,
  home_collection_fee_paise bigint not null default 0,
  home_collection_radius_km numeric(5, 2),
  daily_home_collection_capacity smallint,

  rating_avg numeric(3, 2) not null default 0,
  rating_count integer not null default 0,

  created_by uuid not null references public.profiles (id),
  verified_at timestamptz,
  suspended_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint laboratories_slug_format check (slug ~ '^[a-z0-9-]{3,80}$'),
  constraint laboratories_name_length check (char_length(name) between 2 and 160),
  constraint laboratories_description_length check (
    description is null or char_length(description) <= 4000
  ),
  constraint laboratories_phone_format check (phone ~ '^\+?[0-9]{10,15}$'),
  constraint laboratories_email_format check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint laboratories_gstin_format check (
    gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$'
  ),
  constraint laboratories_established_year check (
    established_year is null or established_year between 1900 and 2100
  ),
  constraint laboratories_home_collection_fee check (home_collection_fee_paise >= 0),
  constraint laboratories_home_collection_radius check (
    home_collection_radius_km is null or home_collection_radius_km between 0 and 50
  ),
  constraint laboratories_home_collection_capacity check (
    daily_home_collection_capacity is null or daily_home_collection_capacity > 0
  ),
  constraint laboratories_home_collection_config check (
    not home_collection_available
    or (
      home_collection_radius_km is not null
      and daily_home_collection_capacity is not null
    )
  ),
  constraint laboratories_rating_range check (rating_avg between 0 and 5),
  constraint laboratories_rating_count check (rating_count >= 0),
  constraint laboratories_verified_at_present check (status <> 'verified' or verified_at is not null)
);

comment on table public.laboratories is
  'Laboratory profile and public state. Writes to status are RPC-only; column grants exclude it.';
comment on column public.laboratories.status is
  'draft → pending_verification → verified | rejected; suspended and archived are admin actions.';

create index laboratories_status_idx
  on public.laboratories (status)
  where archived_at is null;

create index laboratories_name_trgm
  on public.laboratories using gin (name extensions.gin_trgm_ops);

create index laboratories_public_idx
  on public.laboratories (id)
  where status = 'verified' and archived_at is null;

create table public.laboratory_members (
  laboratory_id uuid not null references public.laboratories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.lab_member_role not null,
  is_active boolean not null default true,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (laboratory_id, user_id)
);

comment on table public.laboratory_members is
  'The authority table. Global roles grant nothing without an active row here.';

create index laboratory_members_user_idx
  on public.laboratory_members (user_id)
  where is_active;

create unique index laboratory_members_one_owner_idx
  on public.laboratory_members (laboratory_id)
  where role = 'owner' and is_active;

create table public.laboratory_addresses (
  id uuid primary key default gen_random_uuid(),
  laboratory_id uuid not null references public.laboratories (id) on delete cascade,
  label text not null default 'Main',
  line1 text not null,
  line2 text,
  locality text not null,
  city text not null default 'Indore',
  state text not null default 'Madhya Pradesh',
  pincode text not null,
  landmark text,
  latitude double precision,
  longitude double precision,
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint laboratory_addresses_pincode check (pincode ~ '^[1-9][0-9]{5}$'),
  constraint laboratory_addresses_latitude check (latitude is null or latitude between -90 and 90),
  constraint laboratory_addresses_longitude check (
    longitude is null or longitude between -180 and 180
  ),
  constraint laboratory_addresses_coordinate_pair check (
    (latitude is null) = (longitude is null)
  )
);

comment on table public.laboratory_addresses is
  'Single primary branch in MVP. Geocoding is optional; distance sort is M5.';

create unique index laboratory_addresses_one_primary_idx
  on public.laboratory_addresses (laboratory_id)
  where is_primary;

create index laboratory_addresses_pincode_idx on public.laboratory_addresses (pincode);

create table public.lab_operating_hours (
  laboratory_id uuid not null references public.laboratories (id) on delete cascade,
  day_of_week smallint not null,
  opens_at time,
  closes_at time,
  is_closed boolean not null default false,
  primary key (laboratory_id, day_of_week),

  constraint lab_operating_hours_day check (day_of_week between 0 and 6),
  constraint lab_operating_hours_valid check (
    is_closed
    or (opens_at is not null and closes_at is not null and opens_at < closes_at)
  )
);

create table public.laboratory_verifications (
  id uuid primary key default gen_random_uuid(),
  laboratory_id uuid not null references public.laboratories (id) on delete cascade,
  version integer not null,
  status public.verification_status not null default 'submitted',
  submitted_by uuid not null references public.profiles (id),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  decision_note text,

  constraint laboratory_verifications_version check (version > 0),
  constraint laboratory_verifications_unique_version unique (laboratory_id, version),
  constraint laboratory_verifications_note_length check (
    decision_note is null or char_length(decision_note) between 20 and 2000
  ),
  constraint laboratory_verifications_decision_complete check (
    status in ('submitted', 'under_review')
    or (
      reviewed_by is not null
      and reviewed_at is not null
      and decision_note is not null
    )
  )
);

comment on table public.laboratory_verifications is
  'Versioned evidence. A rejection never overwrites the previous submission.';

create index laboratory_verifications_lab_idx
  on public.laboratory_verifications (laboratory_id, version desc);

create table public.laboratory_documents (
  id uuid primary key default gen_random_uuid(),
  verification_id uuid not null references public.laboratory_verifications (id) on delete cascade,
  laboratory_id uuid not null references public.laboratories (id) on delete cascade,
  doc_type public.document_type not null,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  uploaded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),

  constraint laboratory_documents_mime check (
    mime_type in ('application/pdf', 'image/jpeg', 'image/png')
  ),
  constraint laboratory_documents_size check (size_bytes between 1 and 5242880),
  constraint laboratory_documents_file_name check (char_length(file_name) between 1 and 255)
);

create index laboratory_documents_verification_idx
  on public.laboratory_documents (verification_id);

create index laboratory_documents_storage_path_idx
  on public.laboratory_documents (storage_path);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role public.app_role,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  ip inet,
  user_agent text,
  created_at timestamptz not null default now()
);

comment on table public.audit_logs is
  'Append-only. Application roles have SELECT for admins only; no INSERT/UPDATE/DELETE grants.';

create index audit_entity_idx
  on public.audit_logs (entity_type, entity_id, created_at desc);

create index audit_actor_idx
  on public.audit_logs (actor_id, created_at desc);

-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------
create trigger laboratories_set_updated_at
  before update on public.laboratories
  for each row execute function private.set_updated_at();

create trigger laboratory_members_set_updated_at
  before update on public.laboratory_members
  for each row execute function private.set_updated_at();

create trigger laboratory_addresses_set_updated_at
  before update on public.laboratory_addresses
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Invariant: a laboratory always has at least one active owner
-- -----------------------------------------------------------------------------
create or replace function private.enforce_lab_has_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_remaining integer;
begin
  -- During a cascade delete the parent row is already gone; there is nothing
  -- left to protect.
  if not exists (
    select 1 from public.laboratories l where l.id = old.laboratory_id
  ) then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if not (old.role = 'owner' and old.is_active) then
      return old;
    end if;
  else
    if not (old.role = 'owner' and old.is_active) then
      return new;
    end if;
    if new.role = 'owner' and new.is_active then
      return new;
    end if;
  end if;

  select count(*)
    into v_remaining
    from public.laboratory_members m
   where m.laboratory_id = old.laboratory_id
     and m.role = 'owner'
     and m.is_active
     and m.user_id <> old.user_id;

  if v_remaining = 0 then
    raise exception 'CONFLICT: a laboratory must keep at least one active owner';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

create trigger laboratory_members_keep_owner
  before update of role, is_active or delete on public.laboratory_members
  for each row execute function private.enforce_lab_has_owner();

-- -----------------------------------------------------------------------------
-- Audit writer (internal)
-- -----------------------------------------------------------------------------
create or replace function private.write_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_before jsonb,
  p_after jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, before, after)
  values (
    auth.uid(),
    case
      when private.is_admin() then 'admin'::public.app_role
      when private.has_role('lab_owner'::public.app_role) then 'lab_owner'::public.app_role
      when private.has_role('lab_staff'::public.app_role) then 'lab_staff'::public.app_role
      else 'patient'::public.app_role
    end,
    p_action,
    p_entity_type,
    p_entity_id,
    p_before,
    p_after
  );
$$;

-- -----------------------------------------------------------------------------
-- Slug generation
-- -----------------------------------------------------------------------------
create or replace function private.unique_lab_slug(p_name text)
returns extensions.citext
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_candidate text;
  v_suffix integer := 1;
begin
  v_base := lower(regexp_replace(p_name, '[^a-zA-Z0-9]+', '-', 'g'));
  v_base := btrim(v_base, '-');
  v_base := left(v_base, 60);

  if char_length(v_base) < 3 then
    v_base := 'lab-' || substr(md5(random()::text), 1, 6);
  end if;

  v_candidate := v_base;

  while exists (
    select 1 from public.laboratories l where l.slug = v_candidate
  ) loop
    v_suffix := v_suffix + 1;
    v_candidate := v_base || '-' || v_suffix;
  end loop;

  return v_candidate;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: create a draft laboratory
-- -----------------------------------------------------------------------------
create or replace function public.create_laboratory(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_phone text;
  v_email text;
  v_gstin text;
  v_description text;
  v_website text;
  v_legal_name text;
  v_registration text;
  v_established smallint;
  v_home_available boolean;
  v_home_fee bigint;
  v_home_radius numeric(5, 2);
  v_home_capacity smallint;
  v_id uuid;
  v_slug extensions.citext;
begin
  perform private.require_verified_email();

  if not private.has_role('lab_owner'::public.app_role) then
    raise exception 'FORBIDDEN: a laboratory owner account is required';
  end if;

  v_name := btrim(coalesce(p_payload ->> 'name', ''));
  if char_length(v_name) < 2 or char_length(v_name) > 160 then
    raise exception 'VALIDATION_FAILED: enter a laboratory name between 2 and 160 characters';
  end if;

  v_phone := btrim(coalesce(p_payload ->> 'phone', ''));
  if v_phone !~ '^\+?[0-9]{10,15}$' then
    raise exception 'VALIDATION_FAILED: enter a contact number with 10 to 15 digits';
  end if;

  v_email := lower(btrim(coalesce(p_payload ->> 'email', '')));
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'VALIDATION_FAILED: enter a valid laboratory email address';
  end if;

  v_gstin := nullif(upper(btrim(coalesce(p_payload ->> 'gstin', ''))), '');
  if v_gstin is not null and v_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]{3}$' then
    raise exception 'VALIDATION_FAILED: enter a valid 15-character GSTIN';
  end if;

  v_description := nullif(btrim(coalesce(p_payload ->> 'description', '')), '');
  if v_description is not null and char_length(v_description) > 4000 then
    raise exception 'VALIDATION_FAILED: the description must be 4000 characters or fewer';
  end if;

  v_website := nullif(btrim(coalesce(p_payload ->> 'website', '')), '');
  v_legal_name := nullif(btrim(coalesce(p_payload ->> 'legal_name', '')), '');
  v_registration := nullif(btrim(coalesce(p_payload ->> 'registration_number', '')), '');

  if nullif(btrim(coalesce(p_payload ->> 'established_year', '')), '') is not null then
    v_established := (p_payload ->> 'established_year')::smallint;
    if v_established < 1900 or v_established > 2100 then
      raise exception 'VALIDATION_FAILED: enter a valid establishment year';
    end if;
  end if;

  v_home_available := coalesce((p_payload ->> 'home_collection_available')::boolean, false);
  v_home_fee := coalesce((p_payload ->> 'home_collection_fee_paise')::bigint, 0);
  if v_home_fee < 0 then
    raise exception 'VALIDATION_FAILED: the home collection fee cannot be negative';
  end if;

  if nullif(btrim(coalesce(p_payload ->> 'home_collection_radius_km', '')), '') is not null then
    v_home_radius := (p_payload ->> 'home_collection_radius_km')::numeric(5, 2);
    if v_home_radius < 0 or v_home_radius > 50 then
      raise exception 'VALIDATION_FAILED: the collection radius must be between 0 and 50 km';
    end if;
  end if;

  if nullif(btrim(coalesce(p_payload ->> 'daily_home_collection_capacity', '')), '') is not null then
    v_home_capacity := (p_payload ->> 'daily_home_collection_capacity')::smallint;
    if v_home_capacity <= 0 then
      raise exception 'VALIDATION_FAILED: the daily capacity must be greater than zero';
    end if;
  end if;

  if v_home_available and (v_home_radius is null or v_home_capacity is null) then
    raise exception 'VALIDATION_FAILED: home collection needs a radius and a daily capacity';
  end if;

  v_slug := private.unique_lab_slug(v_name);

  insert into public.laboratories (
    slug, name, legal_name, description, status, phone, email, website,
    registration_number, gstin, established_year,
    home_collection_available, home_collection_fee_paise,
    home_collection_radius_km, daily_home_collection_capacity,
    created_by
  ) values (
    v_slug, v_name, v_legal_name, v_description, 'draft', v_phone, v_email, v_website,
    v_registration, v_gstin, v_established,
    v_home_available, v_home_fee, v_home_radius, v_home_capacity,
    v_uid
  )
  returning id into v_id;

  insert into public.laboratory_members (laboratory_id, user_id, role, invited_by)
  values (v_id, v_uid, 'owner', v_uid);

  perform private.write_audit(
    'lab.created',
    'laboratory',
    v_id,
    null,
    jsonb_build_object('name', v_name, 'status', 'draft')
  );

  return v_id;
end;
$$;

comment on function public.create_laboratory(jsonb) is
  'Creates a draft laboratory and the owner membership atomically. Slug is server-generated.';

-- -----------------------------------------------------------------------------
-- Verification completeness
-- -----------------------------------------------------------------------------
create or replace function private.lab_structure_gaps(p_lab uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(gap order by gap), array[]::text[])
  from (
    select 'address' as gap
    where not exists (
      select 1 from public.laboratory_addresses a
      where a.laboratory_id = p_lab and a.is_primary
    )
    union all
    select 'operating_hours' as gap
    where not exists (
      select 1 from public.lab_operating_hours h
      where h.laboratory_id = p_lab and not h.is_closed
    )
  ) gaps;
$$;

create or replace function public.laboratory_verification_gaps(p_lab uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not (private.is_lab_member(p_lab) or private.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;

  return private.lab_structure_gaps(p_lab);
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: submit for verification
-- -----------------------------------------------------------------------------
create or replace function public.submit_laboratory_for_verification(
  p_lab uuid,
  p_documents jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_status public.laboratory_status;
  v_latest public.verification_status;
  v_version integer;
  v_verification_id uuid;
  v_gaps text[];
  v_doc jsonb;
  v_doc_type public.document_type;
  v_path text;
  v_file_name text;
  v_meta jsonb;
  v_mime text;
  v_size bigint;
  v_doc_types public.document_type[] := array[]::public.document_type[];
  v_required public.document_type[];
  v_missing public.document_type[];
begin
  perform private.require_verified_email();
  perform private.require_lab_manager(p_lab);

  if jsonb_typeof(coalesce(p_documents, '[]'::jsonb)) <> 'array' then
    raise exception 'VALIDATION_FAILED: documents must be a list';
  end if;

  select l.status into v_status
    from public.laboratories l
   where l.id = p_lab
     for update;

  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if v_status = 'archived' then
    raise exception 'CONFLICT: an archived laboratory cannot submit for verification';
  elsif v_status = 'suspended' then
    raise exception 'CONFLICT: a suspended laboratory cannot submit for verification';
  elsif v_status = 'verified' then
    raise exception 'CONFLICT: this laboratory is already verified';
  elsif v_status = 'pending_verification' then
    select v.status into v_latest
      from public.laboratory_verifications v
     where v.laboratory_id = p_lab
     order by v.version desc
     limit 1;

    if v_latest is distinct from 'changes_requested' then
      raise exception 'CONFLICT: a verification is already in progress';
    end if;
  end if;

  v_gaps := private.lab_structure_gaps(p_lab);

  -- Pass 1: validate every supplied document against the object that actually
  -- exists. Nothing is written until the whole submission is known to be valid.
  for v_doc in select * from jsonb_array_elements(coalesce(p_documents, '[]'::jsonb))
  loop
    begin
      v_doc_type := (v_doc ->> 'doc_type')::public.document_type;
    exception
      when invalid_text_representation then
        raise exception 'VALIDATION_FAILED: unknown document type';
    end;

    v_path := btrim(coalesce(v_doc ->> 'storage_path', ''));

    if v_path = '' or v_path not like p_lab::text || '/%' then
      raise exception 'VALIDATION_FAILED: a document path is outside this laboratory';
    end if;

    select o.metadata into v_meta
      from storage.objects o
     where o.bucket_id = 'lab-documents'
       and o.name = v_path;

    if not found then
      raise exception 'VALIDATION_FAILED: an uploaded document could not be found';
    end if;

    v_mime := v_meta ->> 'mimetype';
    v_size := coalesce((v_meta ->> 'size')::bigint, 0);

    if v_mime is null or v_mime not in ('application/pdf', 'image/jpeg', 'image/png') then
      raise exception 'VALIDATION_FAILED: documents must be PDF, JPEG or PNG';
    end if;

    if v_size < 1 or v_size > 5242880 then
      raise exception 'VALIDATION_FAILED: documents must be smaller than 5 MB';
    end if;

    v_doc_types := array_append(v_doc_types, v_doc_type);
  end loop;

  -- Clinical Establishment registration and owner ID always; GST only when the
  -- laboratory claims a GSTIN (D4).
  v_required := array[
    'clinical_establishment_registration',
    'owner_id_proof'
  ]::public.document_type[];

  if exists (
    select 1 from public.laboratories l
    where l.id = p_lab and l.gstin is not null
  ) then
    v_required := array_append(v_required, 'gst_certificate'::public.document_type);
  end if;

  select coalesce(array_agg(t), array[]::public.document_type[])
    into v_missing
    from unnest(v_required) t
   where not (t = any (v_doc_types));

  if coalesce(array_length(v_gaps, 1), 0) > 0 or coalesce(array_length(v_missing, 1), 0) > 0 then
    select coalesce(v_gaps, array[]::text[])
      || coalesce(
           array_agg('document:' || t::text order by t::text),
           array[]::text[]
         )
      into v_gaps
      from unnest(v_missing) t;

    raise exception 'VALIDATION_FAILED: some required items are missing'
      using detail = jsonb_build_object('gaps', v_gaps)::text;
  end if;

  select coalesce(max(v.version), 0) + 1
    into v_version
    from public.laboratory_verifications v
   where v.laboratory_id = p_lab;

  insert into public.laboratory_verifications (
    laboratory_id, version, status, submitted_by
  ) values (
    p_lab, v_version, 'submitted', v_uid
  )
  returning id into v_verification_id;

  -- Pass 2: write the rows. The metadata is re-read rather than trusted from
  -- the client; the object cannot change between the two reads within one
  -- transaction because the path is immutable.
  for v_doc in select * from jsonb_array_elements(coalesce(p_documents, '[]'::jsonb))
  loop
    v_doc_type := (v_doc ->> 'doc_type')::public.document_type;
    v_path := btrim(v_doc ->> 'storage_path');

    select o.metadata into v_meta
      from storage.objects o
     where o.bucket_id = 'lab-documents'
       and o.name = v_path;

    v_mime := v_meta ->> 'mimetype';
    v_size := coalesce((v_meta ->> 'size')::bigint, 0);

    v_file_name := left(
      coalesce(nullif(btrim(v_doc ->> 'file_name'), ''), split_part(v_path, '/', -1)),
      255
    );

    insert into public.laboratory_documents (
      verification_id, laboratory_id, doc_type, storage_path,
      file_name, mime_type, size_bytes, uploaded_by
    ) values (
      v_verification_id, p_lab, v_doc_type, v_path,
      v_file_name, v_mime, v_size, v_uid
    );
  end loop;

  update public.laboratories
     set status = 'pending_verification'
   where id = p_lab;

  perform private.write_audit(
    'lab.submitted',
    'laboratory',
    p_lab,
    jsonb_build_object('status', v_status),
    jsonb_build_object(
      'status', 'pending_verification',
      'verification_id', v_verification_id,
      'version', v_version,
      'documents', coalesce(jsonb_array_length(p_documents), 0)
    )
  );

  return v_verification_id;
end;
$$;

comment on function public.submit_laboratory_for_verification(uuid, jsonb) is
  'Validates completeness and documents, then creates a new verification version atomically.';

-- -----------------------------------------------------------------------------
-- RPC: admin decision on a verification
-- -----------------------------------------------------------------------------
create or replace function public.review_laboratory_verification(
  p_verification uuid,
  p_decision public.verification_status,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_note text := btrim(coalesce(p_note, ''));
  v_lab uuid;
  v_version integer;
  v_current public.verification_status;
  v_lab_status public.laboratory_status;
begin
  perform private.require_admin();

  if p_decision not in ('approved', 'rejected', 'changes_requested') then
    raise exception 'INVALID_INPUT: choose approved, rejected or changes requested';
  end if;

  if char_length(v_note) < 20 then
    raise exception 'VALIDATION_FAILED: the decision note must be at least 20 characters';
  end if;

  if char_length(v_note) > 2000 then
    raise exception 'VALIDATION_FAILED: the decision note must be 2000 characters or fewer';
  end if;

  select v.laboratory_id, v.version, v.status
    into v_lab, v_version, v_current
    from public.laboratory_verifications v
   where v.id = p_verification
     for update;

  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if v_current not in ('submitted', 'under_review') then
    raise exception 'CONFLICT: this verification has already been decided';
  end if;

  select l.status into v_lab_status
    from public.laboratories l
   where l.id = v_lab
     for update;

  if v_lab_status is distinct from 'pending_verification' then
    raise exception 'CONFLICT: the laboratory is not awaiting verification';
  end if;

  update public.laboratory_verifications
     set status = p_decision,
         reviewed_by = v_uid,
         reviewed_at = now(),
         decision_note = v_note
   where id = p_verification;

  if p_decision = 'approved' then
    update public.laboratories
       set status = 'verified',
           verified_at = coalesce(verified_at, now()),
           suspended_at = null,
           archived_at = null
     where id = v_lab;
  elsif p_decision = 'rejected' then
    update public.laboratories
       set status = 'rejected'
     where id = v_lab;
  else
    -- changes_requested: stay unpublished, but allow a resubmission.
    update public.laboratories
       set status = 'pending_verification'
     where id = v_lab;
  end if;

  perform private.write_audit(
    'verification.' || p_decision::text,
    'laboratory_verification',
    p_verification,
    jsonb_build_object('status', v_current, 'lab_status', v_lab_status, 'version', v_version),
    jsonb_build_object(
      'status', p_decision,
      'note', v_note,
      'laboratory_id', v_lab
    )
  );
end;
$$;

comment on function public.review_laboratory_verification(uuid, public.verification_status, text) is
  'Admin-only decision. Requires a reasoned note and writes exactly one audit row.';

-- -----------------------------------------------------------------------------
-- RPC: suspend / reinstate / archive
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_laboratory_status(
  p_lab uuid,
  p_status public.laboratory_status,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.laboratory_status;
  v_note text := btrim(coalesce(p_note, ''));
  v_action text;
begin
  perform private.require_admin();

  select l.status into v_current
    from public.laboratories l
   where l.id = p_lab
     for update;

  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if p_status = 'suspended' then
    if v_current <> 'verified' then
      raise exception 'CONFLICT: only a verified laboratory can be suspended';
    end if;

    if char_length(v_note) < 10 then
      raise exception 'VALIDATION_FAILED: give a suspension reason of at least 10 characters';
    end if;

    update public.laboratories
       set status = 'suspended',
           suspended_at = now()
     where id = p_lab;

    v_action := 'lab.suspended';

  elsif p_status = 'verified' then
    if v_current <> 'suspended' then
      raise exception 'CONFLICT: only a suspended laboratory can be reinstated';
    end if;

    update public.laboratories
       set status = 'verified',
           suspended_at = null
     where id = p_lab;

    v_action := 'lab.reinstated';

  elsif p_status = 'archived' then
    if v_current = 'archived' then
      raise exception 'CONFLICT: this laboratory is already archived';
    end if;

    if char_length(v_note) < 10 then
      raise exception 'VALIDATION_FAILED: give an archive reason of at least 10 characters';
    end if;

    update public.laboratories
       set status = 'archived',
           archived_at = now()
     where id = p_lab;

    v_action := 'lab.archived';

  else
    raise exception 'INVALID_INPUT: choose suspended, verified or archived';
  end if;

  perform private.write_audit(
    v_action,
    'laboratory',
    p_lab,
    jsonb_build_object('status', v_current),
    jsonb_build_object('status', p_status, 'note', nullif(v_note, ''))
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: save the primary address
-- -----------------------------------------------------------------------------
create or replace function public.save_laboratory_address(p_lab uuid, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_line1 text := btrim(coalesce(p_payload ->> 'line1', ''));
  v_line2 text := nullif(btrim(coalesce(p_payload ->> 'line2', '')), '');
  v_locality text := btrim(coalesce(p_payload ->> 'locality', ''));
  v_city text := coalesce(nullif(btrim(coalesce(p_payload ->> 'city', '')), ''), 'Indore');
  v_state text := coalesce(
    nullif(btrim(coalesce(p_payload ->> 'state', '')), ''),
    'Madhya Pradesh'
  );
  v_pincode text := btrim(coalesce(p_payload ->> 'pincode', ''));
  v_landmark text := nullif(btrim(coalesce(p_payload ->> 'landmark', '')), '');
  v_lat double precision;
  v_lng double precision;
begin
  perform private.require_lab_manager(p_lab);

  if char_length(v_line1) < 3 then
    raise exception 'VALIDATION_FAILED: enter the building and street';
  end if;

  if char_length(v_locality) < 2 then
    raise exception 'VALIDATION_FAILED: enter the locality';
  end if;

  if v_pincode !~ '^[1-9][0-9]{5}$' then
    raise exception 'VALIDATION_FAILED: enter a valid 6-digit PIN code';
  end if;

  if nullif(btrim(coalesce(p_payload ->> 'latitude', '')), '') is not null then
    v_lat := (p_payload ->> 'latitude')::double precision;
  end if;

  if nullif(btrim(coalesce(p_payload ->> 'longitude', '')), '') is not null then
    v_lng := (p_payload ->> 'longitude')::double precision;
  end if;

  if (v_lat is null) <> (v_lng is null) then
    raise exception 'VALIDATION_FAILED: give both latitude and longitude, or neither';
  end if;

  if v_lat is not null and (v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180) then
    raise exception 'VALIDATION_FAILED: the coordinates are out of range';
  end if;

  select a.id into v_id
    from public.laboratory_addresses a
   where a.laboratory_id = p_lab
     and a.is_primary
     for update;

  if found then
    update public.laboratory_addresses
       set label = coalesce(nullif(btrim(coalesce(p_payload ->> 'label', '')), ''), 'Main'),
           line1 = v_line1,
           line2 = v_line2,
           locality = v_locality,
           city = v_city,
           state = v_state,
           pincode = v_pincode,
           landmark = v_landmark,
           latitude = v_lat,
           longitude = v_lng
     where id = v_id;
  else
    insert into public.laboratory_addresses (
      laboratory_id, label, line1, line2, locality, city, state,
      pincode, landmark, latitude, longitude, is_primary
    ) values (
      p_lab,
      coalesce(nullif(btrim(coalesce(p_payload ->> 'label', '')), ''), 'Main'),
      v_line1, v_line2, v_locality, v_city, v_state,
      v_pincode, v_landmark, v_lat, v_lng, true
    )
    returning id into v_id;
  end if;

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: replace the weekly schedule atomically
-- -----------------------------------------------------------------------------
create or replace function public.save_lab_operating_hours(p_lab uuid, p_hours jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day public.lab_operating_hours;
  v_day_of_week smallint;
  v_seen smallint[] := array[]::smallint[];
begin
  perform private.require_lab_manager(p_lab);

  if jsonb_typeof(p_hours) <> 'array' then
    raise exception 'VALIDATION_FAILED: the schedule must be a list of days';
  end if;

  -- Validate first so a bad row leaves the previous schedule untouched.
  for v_day in
    select
      x.laboratory_id,
      x.day_of_week,
      x.opens_at,
      x.closes_at,
      x.is_closed
    from jsonb_to_recordset(p_hours) as x(
      laboratory_id uuid,
      day_of_week smallint,
      opens_at time,
      closes_at time,
      is_closed boolean
    )
  loop
    if v_day.day_of_week is null or v_day.day_of_week < 0 or v_day.day_of_week > 6 then
      raise exception 'VALIDATION_FAILED: each day must be between 0 (Sunday) and 6 (Saturday)';
    end if;

    if v_day.day_of_week = any (v_seen) then
      raise exception 'VALIDATION_FAILED: duplicate day in the schedule';
    end if;

    v_seen := array_append(v_seen, v_day.day_of_week);

    if not coalesce(v_day.is_closed, false) then
      if v_day.opens_at is null or v_day.closes_at is null then
        raise exception 'VALIDATION_FAILED: an open day needs opening and closing times';
      end if;
      if v_day.opens_at >= v_day.closes_at then
        raise exception 'VALIDATION_FAILED: closing time must be after opening time';
      end if;
    end if;
  end loop;

  if coalesce(array_length(v_seen, 1), 0) = 0 then
    raise exception 'VALIDATION_FAILED: give at least one day of the week';
  end if;

  delete from public.lab_operating_hours h where h.laboratory_id = p_lab;

  insert into public.lab_operating_hours (
    laboratory_id, day_of_week, opens_at, closes_at, is_closed
  )
  select
    p_lab,
    x.day_of_week,
    case when x.is_closed then null else x.opens_at end,
    case when x.is_closed then null else x.closes_at end,
    coalesce(x.is_closed, false)
  from jsonb_to_recordset(p_hours) as x(
    day_of_week smallint,
    opens_at time,
    closes_at time,
    is_closed boolean
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.laboratories enable row level security;
alter table public.laboratory_members enable row level security;
alter table public.laboratory_addresses enable row level security;
alter table public.lab_operating_hours enable row level security;
alter table public.laboratory_verifications enable row level security;
alter table public.laboratory_documents enable row level security;
alter table public.audit_logs enable row level security;

-- Laboratories: the public sees only live, verified rows.
create policy laboratories_select_public
  on public.laboratories
  for select
  to anon, authenticated
  using (status = 'verified' and archived_at is null);

create policy laboratories_select_member
  on public.laboratories
  for select
  to authenticated
  using (private.is_lab_member(id));

create policy laboratories_select_admin
  on public.laboratories
  for select
  to authenticated
  using (private.is_admin());

create policy laboratories_update_manager
  on public.laboratories
  for update
  to authenticated
  using (private.is_lab_member(id, array['owner', 'manager']::public.lab_member_role[]))
  with check (private.is_lab_member(id, array['owner', 'manager']::public.lab_member_role[]));

create policy laboratories_update_admin
  on public.laboratories
  for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- Members: a member sees the roster of their own lab; admins see all.
create policy laboratory_members_select_member
  on public.laboratory_members
  for select
  to authenticated
  using (private.is_lab_member(laboratory_id));

create policy laboratory_members_select_admin
  on public.laboratory_members
  for select
  to authenticated
  using (private.is_admin());

-- Addresses: public only for live verified labs.
create policy laboratory_addresses_select_public
  on public.laboratory_addresses
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.laboratories l
      where l.id = laboratory_id
        and l.status = 'verified'
        and l.archived_at is null
    )
  );

create policy laboratory_addresses_select_member
  on public.laboratory_addresses
  for select
  to authenticated
  using (private.is_lab_member(laboratory_id));

create policy laboratory_addresses_select_admin
  on public.laboratory_addresses
  for select
  to authenticated
  using (private.is_admin());

-- Operating hours: same visibility as the address.
create policy lab_operating_hours_select_public
  on public.lab_operating_hours
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.laboratories l
      where l.id = laboratory_id
        and l.status = 'verified'
        and l.archived_at is null
    )
  );

create policy lab_operating_hours_select_member
  on public.lab_operating_hours
  for select
  to authenticated
  using (private.is_lab_member(laboratory_id));

create policy lab_operating_hours_select_admin
  on public.lab_operating_hours
  for select
  to authenticated
  using (private.is_admin());

-- Verification history: laboratory members and admins only.
create policy laboratory_verifications_select_member
  on public.laboratory_verifications
  for select
  to authenticated
  using (private.is_lab_member(laboratory_id));

create policy laboratory_verifications_select_admin
  on public.laboratory_verifications
  for select
  to authenticated
  using (private.is_admin());

create policy laboratory_documents_select_member
  on public.laboratory_documents
  for select
  to authenticated
  using (private.is_lab_member(laboratory_id));

create policy laboratory_documents_select_admin
  on public.laboratory_documents
  for select
  to authenticated
  using (private.is_admin());

-- Audit: admin read only, never written by a client role.
create policy audit_logs_select_admin
  on public.audit_logs
  for select
  to authenticated
  using (private.is_admin());

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke all on table public.laboratories from anon, authenticated;
grant select on table public.laboratories to anon, authenticated;
grant update (
  name, legal_name, description, logo_path, phone, email, website,
  registration_number, gstin, nabl_accredited, established_year,
  home_collection_available, home_collection_fee_paise,
  home_collection_radius_km, daily_home_collection_capacity
) on table public.laboratories to authenticated;

revoke all on table public.laboratory_members from anon, authenticated;
grant select on table public.laboratory_members to authenticated;

revoke all on table public.laboratory_addresses from anon, authenticated;
grant select on table public.laboratory_addresses to anon, authenticated;

revoke all on table public.lab_operating_hours from anon, authenticated;
grant select on table public.lab_operating_hours to anon, authenticated;

revoke all on table public.laboratory_verifications from anon, authenticated;
grant select on table public.laboratory_verifications to authenticated;

revoke all on table public.laboratory_documents from anon, authenticated;
grant select on table public.laboratory_documents to authenticated;

revoke all on table public.audit_logs from anon, authenticated;
grant select on table public.audit_logs to authenticated;

-- RPC surface
revoke all on function public.create_laboratory(jsonb) from public, anon;
revoke all on function public.laboratory_verification_gaps(uuid) from public, anon;
revoke all on function public.submit_laboratory_for_verification(uuid, jsonb) from public, anon;
revoke all on function public.review_laboratory_verification(uuid, public.verification_status, text)
  from public, anon;
revoke all on function public.admin_set_laboratory_status(uuid, public.laboratory_status, text)
  from public, anon;
revoke all on function public.save_laboratory_address(uuid, jsonb) from public, anon;
revoke all on function public.save_lab_operating_hours(uuid, jsonb) from public, anon;

grant execute on function public.create_laboratory(jsonb) to authenticated;
grant execute on function public.laboratory_verification_gaps(uuid) to authenticated;
grant execute on function public.submit_laboratory_for_verification(uuid, jsonb) to authenticated;
grant execute on function public.review_laboratory_verification(uuid, public.verification_status, text)
  to authenticated;
grant execute on function public.admin_set_laboratory_status(uuid, public.laboratory_status, text)
  to authenticated;
grant execute on function public.save_laboratory_address(uuid, jsonb) to authenticated;
grant execute on function public.save_lab_operating_hours(uuid, jsonb) to authenticated;

grant usage on schema private to authenticated;
grant execute on function private.is_lab_member(uuid, public.lab_member_role[]) to authenticated;
grant execute on function private.try_uuid(text) to authenticated;

revoke all on function private.require_lab_manager(uuid) from public;
revoke all on function private.require_admin() from public;
revoke all on function private.lab_structure_gaps(uuid) from public;
revoke all on function private.write_audit(text, text, uuid, jsonb, jsonb) from public;
revoke all on function private.enforce_lab_has_owner() from public;
revoke all on function private.unique_lab_slug(text) from public;

