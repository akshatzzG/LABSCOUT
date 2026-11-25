-- =============================================================================
-- pgTAP: identity schema — RLS and privilege boundaries
-- =============================================================================
-- Run with:  npm run db:test      (requires Docker + local Supabase stack)
--
-- These tests assert both the ALLOWED and the DENIED path. A suite that only
-- proves the happy path is worse than no suite: it creates false confidence.
-- =============================================================================

create extension if not exists pgtap with schema extensions;

begin;

create schema if not exists tests;

-- Ensure pgtap and our helpers resolve regardless of the caller's default path.
set local search_path to public, extensions, tests;

-- Policy evaluation calls private.has_role(), which lives beside pgtap in the
-- extensions-style setup. Grant is transactional and rolled back with the test.
grant usage on schema extensions to authenticated;

-- -----------------------------------------------------------------------------
-- Fixture helper
-- -----------------------------------------------------------------------------
-- Inserts straight into auth.users. The `on_auth_user_created` trigger is what
-- creates the profile and the patient role, so this exercises production code.
create or replace function tests.create_auth_user(
  p_id uuid,
  p_email text,
  p_meta jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
as $$
begin
  insert into auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change_token_new,
    email_change,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  )
  values (
    p_id,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    p_email,
    extensions.crypt('labscout-test-password', extensions.gen_salt('bf')),
    now(),
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    p_meta,
    now(),
    now()
  );

  return p_id;
end;
$$;

select plan(17);

-- -----------------------------------------------------------------------------
-- Fixtures
-- -----------------------------------------------------------------------------
select tests.create_auth_user(
  '11111111-1111-1111-1111-111111111111',
  'priya@example.com',
  '{"full_name":"Priya Sharma","consent_version":"2026-01"}'::jsonb
);

select tests.create_auth_user(
  '22222222-2222-2222-2222-222222222222',
  'rahul@example.com',
  '{"full_name":"Rahul Verma"}'::jsonb
);

select tests.create_auth_user(
  '33333333-3333-3333-3333-333333333333',
  'admin@example.com',
  '{"full_name":"Platform Admin"}'::jsonb
);

-- Admin role is never grantable from the client; set it as the superuser.
insert into public.user_roles (user_id, role)
values ('33333333-3333-3333-3333-333333333333', 'admin');

-- -----------------------------------------------------------------------------
-- 1–5: signup side effects
-- -----------------------------------------------------------------------------
select is(
  (select count(*)::int from public.profiles),
  3,
  'trigger creates exactly one profile per auth user'
);

select is(
  (select full_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Priya Sharma',
  'full_name is copied from signup metadata'
);

select ok(
  (select consent_at is not null
     from public.profiles
    where id = '11111111-1111-1111-1111-111111111111'),
  'consent timestamp is recorded when a consent version is supplied'
);

select is(
  (select count(*)::int
     from public.user_roles
    where user_id = '11111111-1111-1111-1111-111111111111'
      and role = 'patient'),
  1,
  'every new account receives the patient role'
);

select is(
  (select count(*)::int
     from public.user_roles
    where user_id = '11111111-1111-1111-1111-111111111111'
      and role = 'lab_owner'),
  0,
  'lab_owner is not granted unless signup requests it'
);

-- -----------------------------------------------------------------------------
-- 6–13: patient scope
-- -----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","aal":"aal2"}';

select is(
  (select count(*)::int from public.profiles),
  1,
  'patient sees exactly one profile row'
);

select is(
  (select id from public.profiles),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'patient sees only their own profile'
);

update public.profiles
   set full_name = 'Priya S.'
 where id = '11111111-1111-1111-1111-111111111111';

select is(
  (select full_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Priya S.',
  'patient can update their own name'
);

select is_empty(
  $$ select 1 from public.profiles where id = '22222222-2222-2222-2222-222222222222' $$,
  'patient cannot read another profile'
);

update public.profiles
   set full_name = 'Hijacked'
 where id = '22222222-2222-2222-2222-222222222222';

reset role;

select is(
  (select full_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'Rahul Verma',
  'patient cannot update another profile'
);

set local role authenticated;

select throws_ok(
  $$ update public.profiles set email = 'evil@example.com'
      where id = '11111111-1111-1111-1111-111111111111' $$,
  '42501',
  null,
  'email is not a client-writable column'
);

select throws_ok(
  $$ insert into public.user_roles (user_id, role)
     values ('11111111-1111-1111-1111-111111111111', 'admin') $$,
  '42501',
  null,
  'patient cannot self-grant a role'
);

select is(
  (select count(*)::int from public.user_roles),
  1,
  'patient sees only their own role rows'
);

-- -----------------------------------------------------------------------------
-- 14–15: privilege boundaries that must never regress
-- -----------------------------------------------------------------------------
reset role;

select ok(
  not has_table_privilege('anon', 'public.profiles', 'SELECT'),
  'anonymous role has no SELECT privilege on profiles'
);

select ok(
  not has_table_privilege('authenticated', 'public.user_roles', 'INSERT'),
  'authenticated role has no INSERT privilege on user_roles'
);

-- -----------------------------------------------------------------------------
-- 16: admin visibility
-- -----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated","aal":"aal2"}';

select is(
  (select count(*)::int from public.profiles),
  3,
  'admin can read every profile'
);

-- -----------------------------------------------------------------------------
-- 17: auth → profile email synchronisation
-- -----------------------------------------------------------------------------
reset role;
reset "request.jwt.claims";

update auth.users
   set email = 'priya.new@example.com'
 where id = '11111111-1111-1111-1111-111111111111';

select is(
  (select email::text from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'priya.new@example.com',
  'profile email follows auth.users.email'
);

select * from finish();
rollback;
