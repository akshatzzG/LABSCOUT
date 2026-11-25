-- =============================================================================
-- pgTAP: account lifecycle — verified-email gate, erasure reauthentication,
-- erasure, avatar storage
-- =============================================================================
-- Run with:  npm run db:test
--
-- The erasure path touches `auth` tables, so these assertions are the only
-- automated proof that a deleted account cannot sign back in and that no PII
-- survives in the profile.
-- =============================================================================

create extension if not exists pgtap with schema extensions;

begin;

create schema if not exists tests;

set local search_path to public, extensions, tests;
grant usage on schema extensions to authenticated;

create or replace function tests.create_auth_user(
  p_id uuid,
  p_email text,
  p_meta jsonb default '{}'::jsonb,
  p_confirmed boolean default true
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
    last_sign_in_at,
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
    case when p_confirmed then now() else null end,
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    p_meta,
    now(),
    now(),
    now()
  );

  return p_id;
end;
$$;

select plan(22);

-- -----------------------------------------------------------------------------
-- Fixtures
-- -----------------------------------------------------------------------------
select tests.create_auth_user(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'anita@example.com',
  '{"full_name":"Anita Rao","phone":"+919876543210","consent_version":"2026-01"}'::jsonb,
  true
);

select tests.create_auth_user(
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'unverified@example.com',
  '{"full_name":"B Unverified"}'::jsonb,
  false
);

select tests.create_auth_user(
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'chandra@example.com',
  '{"full_name":"Chandra Iyer"}'::jsonb,
  true
);

-- A live session that erasure must revoke, plus deliberately stale/foreign
-- sessions used to prove the fresh-login gate.
insert into auth.sessions (id, user_id, created_at, updated_at)
values
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', now(), now()),
  ('dddddddd-dddd-4ddd-8ddd-ddddddddddda', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', now() - interval '1 hour', now()),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', now(), now());

-- GoTrue writes the email identity on signup; the fixture has to mirror it so
-- erasure can be asserted against the same rows production would have.
insert into auth.identities (
  id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
)
values (
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","email":"anita@example.com","email_verified":true}'::jsonb,
  'email',
  'anita@example.com',
  now(),
  now(),
  now()
);

-- -----------------------------------------------------------------------------
-- 1–2: function privileges
-- -----------------------------------------------------------------------------
select ok(
  has_function_privilege('authenticated', 'public.delete_my_account()', 'EXECUTE'),
  'authenticated may request erasure of their own account'
);

select ok(
  not has_function_privilege('anon', 'public.delete_my_account()', 'EXECUTE'),
  'anonymous role may not execute delete_my_account'
);

-- -----------------------------------------------------------------------------
-- 3–4: the verified-email gate
-- -----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated","aal":"aal2"}';

select throws_ok(
  $$ select private.require_verified_email() $$,
  'P0001',
  'EMAIL_UNVERIFIED',
  'unverified account is blocked from patient writes'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","aal":"aal2","session_id":"dddddddd-dddd-4ddd-8ddd-dddddddddddd"}';

select lives_ok(
  $$ select private.require_verified_email() $$,
  'verified account passes the gate'
);

-- -----------------------------------------------------------------------------
-- 5–6: erasure requires a fresh password sign-in
-- -----------------------------------------------------------------------------
set local "request.jwt.claims" =
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","aal":"aal2","session_id":"dddddddd-dddd-4ddd-8ddd-ddddddddddda"}';
select throws_ok(
  $$ select public.delete_my_account() $$,
  'P0001',
  'REAUTH_REQUIRED: sign in again with your password to delete this account',
  'a stale session cannot erase the account'
);

set local "request.jwt.claims" =
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","aal":"aal2","session_id":"dddddddd-dddd-4ddd-8ddd-dddddddddddb"}';
select throws_ok(
  $$ select public.delete_my_account() $$,
  'P0001',
  'REAUTH_REQUIRED: sign in again with your password to delete this account',
  'a session belonging to another user cannot erase this account'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","aal":"aal2","session_id":"dddddddd-dddd-4ddd-8ddd-dddddddddddd"}';

-- -----------------------------------------------------------------------------
-- 7: erasure runs
-- -----------------------------------------------------------------------------
select lives_ok(
  $$ select public.delete_my_account() $$,
  'a verified account can delete itself'
);

-- -----------------------------------------------------------------------------
-- 8–14: no PII survives on the profile
-- -----------------------------------------------------------------------------
reset role;

select is(
  (select full_name from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'Deleted user',
  'name is replaced with a non-identifying placeholder'
);

select is(
  (select phone from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  null,
  'phone number is removed'
);

select ok(
  (select deleted_at is not null from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'deleted_at records the erasure'
);

select is(
  (select email::text from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'deleted+aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa@deleted.invalid',
  'profile email is replaced with a per-user tombstone'
);

select is(
  (select consent_version from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  '2026-01',
  'consent evidence is retained'
);

select is(
  (select count(*)::int from auth.sessions where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'every session is revoked so no refresh token survives'
);

select ok(
  (select banned_until is not null from auth.users where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'the auth user is banned'
);

-- -----------------------------------------------------------------------------
-- 15–17: credentials are unusable, but the address is reusable
-- -----------------------------------------------------------------------------
select is(
  (select email::text from auth.users where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'deleted+aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa@deleted.invalid',
  'auth.users.email no longer holds the real address'
);

select is(
  (select provider_id::text from auth.identities
    where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and provider = 'email'),
  'deleted+aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa@deleted.invalid',
  'the email identity is retargeted, so the old address cannot sign in'
);

select is(
  (select count(*)::int from public.profiles where email = 'anita@example.com'),
  0,
  'the real address is released for a future registration'
);

-- -----------------------------------------------------------------------------
-- 18: erasure is not repeatable
-- -----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated","aal":"aal2","session_id":"dddddddd-dddd-4ddd-8ddd-dddddddddddd"}';

select throws_ok(
  $$ select public.delete_my_account() $$,
  'P0001',
  'CONFLICT: account is already deleted',
  'a second erasure attempt conflicts instead of silently succeeding'
);

-- -----------------------------------------------------------------------------
-- 19: other accounts are untouched
-- -----------------------------------------------------------------------------
reset role;

select is(
  (select full_name from public.profiles where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  'Chandra Iyer',
  'erasure of one account does not touch another'
);

-- -----------------------------------------------------------------------------
-- 20–22: avatar storage boundary
-- -----------------------------------------------------------------------------
select is(
  (select public from storage.buckets where id = 'avatars'),
  false,
  'the avatar bucket is private'
);

select is(
  (select count(*)::int
     from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname like 'avatars\_%'),
  4,
  'avatars have select/insert/update/delete policies'
);

select is(
  (select count(*)::int
     from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname like 'avatars\_%'
      and coalesce(qual, '') || coalesce(with_check, '') like '%auth.uid()%'),
  4,
  'every avatar policy is scoped to the caller''s own uid'
);

select * from finish();
rollback;
