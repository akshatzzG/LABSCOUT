-- =============================================================================
-- 0002_identity — profiles, roles, identity helpers, RLS
-- =============================================================================
-- Identity (email, password, sessions, MFA) belongs to GoTrue in `auth`.
-- Application attributes live in `public.profiles`, 1:1 with auth.users.
--
-- Security model
--   * `profiles`: a user reads/updates only their own row; admins read all.
--   * `user_roles`: read-only for users. No INSERT/UPDATE/DELETE grants exist,
--     so privilege escalation is impossible from the client even if a policy
--     is later written incorrectly.
--   * Profile creation happens in a SECURITY DEFINER trigger on auth.users.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  email extensions.citext not null,
  full_name text not null,
  phone text,
  avatar_path text,
  preferred_city text default 'Indore',
  consent_version text,
  consent_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_full_name_length check (char_length(full_name) between 2 and 120),
  constraint profiles_phone_format check (phone is null or phone ~ '^\+?[0-9]{10,15}$'),
  constraint profiles_consent_pair check ((consent_version is null) = (consent_at is null))
);

comment on table public.profiles is
  'Application profile, 1:1 with auth.users. Deleted accounts are anonymised, never cascaded away.';
comment on column public.profiles.email is
  'Denormalised from auth.users by trigger so admin listings can read it. PII: admin-only.';
comment on column public.profiles.consent_version is
  'Version of the privacy notice the user accepted (DPDP Act 2023 evidence).';
comment on column public.profiles.deleted_at is
  'Set by anonymise_account(). Bookings keep referencing the row so history survives erasure.';

-- A partial unique index lets an email be reused after an account is anonymised
-- and its email scrubbed.
create unique index profiles_email_key
  on public.profiles (email)
  where deleted_at is null;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),

  constraint user_roles_unique unique (user_id, role)
);

comment on table public.user_roles is
  'Global account capabilities. Per-lab authority lives in laboratory_members, not here.';

create index user_roles_user_idx on public.user_roles (user_id);

-- -----------------------------------------------------------------------------
-- Identity helpers
-- -----------------------------------------------------------------------------
-- SECURITY DEFINER so the lookup bypasses RLS on user_roles. Calling these from a
-- policy that itself references user_roles would otherwise recurse infinitely.
create or replace function private.has_role(p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = p_role
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('admin'::public.app_role);
$$;

create or replace function private.is_email_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users
    where id = auth.uid()
      and email_confirmed_at is not null
  );
$$;

comment on function private.has_role(public.app_role) is
  'Role check used by RLS policies. Definer to avoid recursive policy evaluation.';

-- -----------------------------------------------------------------------------
-- Trigger: create profile + default patient role on signup
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
  v_phone text;
  v_consent_version text;
  v_account_type text;
begin
  -- Email auth is the only enabled provider. Fail loudly rather than inserting
  -- a profile with a null email (profiles.email is NOT NULL).
  if new.email is null then
    raise exception 'EMAIL_REQUIRED: LabScout accounts require an email address';
  end if;

  v_full_name := coalesce(
    nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    split_part(new.email, '@', 1)
  );
  v_full_name := left(v_full_name, 120);

  -- The check constraint requires >= 2 characters; fall back rather than fail
  -- a signup because someone's local-part is a single letter.
  if char_length(v_full_name) < 2 then
    v_full_name := 'LabScout user';
  end if;

  v_phone := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'phone', '')), '');
  if v_phone is not null and v_phone !~ '^\+?[0-9]{10,15}$' then
    v_phone := null;
  end if;

  v_consent_version := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'consent_version', '')), '');

  insert into public.profiles (id, email, full_name, phone, consent_version, consent_at)
  values (
    new.id,
    new.email,
    v_full_name,
    v_phone,
    v_consent_version,
    case when v_consent_version is null then null else now() end
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'patient')
  on conflict (user_id, role) do nothing;

  -- `account_type` is client-supplied metadata, so it may only grant a
  -- non-privileged capability. It can never grant admin.
  v_account_type := coalesce(new.raw_user_meta_data ->> 'account_type', 'patient');
  if v_account_type = 'lab_owner' then
    insert into public.user_roles (user_id, role)
    values (new.id, 'lab_owner')
    on conflict (user_id, role) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- Trigger: keep profiles.email in sync with auth.users.email
-- -----------------------------------------------------------------------------
create or replace function private.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
       set email = new.email
     where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function private.sync_profile_email();

-- -----------------------------------------------------------------------------
-- updated_at
-- -----------------------------------------------------------------------------
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_admin
  on public.profiles
  for select
  to authenticated
  using (private.is_admin());

-- Column-level grants decide what may change; this policy decides which rows.
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy user_roles_select_own
  on public.user_roles
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy user_roles_select_admin
  on public.user_roles
  for select
  to authenticated
  using (private.is_admin());

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
-- Supabase grants broad default privileges in `public`; tighten them explicitly.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (full_name, phone, avatar_path, preferred_city)
  on table public.profiles to authenticated;

revoke all on table public.user_roles from anon, authenticated;
grant select on table public.user_roles to authenticated;

-- Policies call these functions as the caller, so they need USAGE + EXECUTE.
grant usage on schema private to authenticated;
grant execute on function private.has_role(public.app_role) to authenticated;
grant execute on function private.is_admin() to authenticated;

-- Everything else in the internal schema stays uncallable.
revoke all on function private.set_updated_at() from public;
revoke all on function private.handle_new_user() from public;
revoke all on function private.sync_profile_email() from public;
revoke all on function private.is_email_verified() from public;
