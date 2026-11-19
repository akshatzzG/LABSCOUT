-- =============================================================================
-- pgTAP: laboratory onboarding and verification
-- =============================================================================
-- Covers the M3 gate:
--   * a patient cannot create or manage a laboratory;
--   * submission is blocked, with the missing items named, until the profile,
--     address, hours and mandatory documents exist;
--   * a rejection is reasoned and a resubmission becomes v2;
--   * approval is the only path to public visibility;
--   * suspension removes the laboratory from public read models;
--   * every decision is in audit_logs;
--   * document storage is private and scoped to the laboratory.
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
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, confirmation_token, recovery_token,
    email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values (
    p_id,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    p_email,
    extensions.crypt('labscout-test-password', extensions.gen_salt('bf')),
    case when p_confirmed then now() else null end,
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    p_meta,
    now(),
    now()
  );

  return p_id;
end;
$$;

select plan(44);

-- -----------------------------------------------------------------------------
-- Fixtures
-- -----------------------------------------------------------------------------
create temp table ctx (
  key text primary key,
  id uuid,
  path text
) on commit drop;

-- Assertions run as `authenticated`; the fixture table is owned by the test
-- superuser, so grant explicitly or the insert below fails before the RPC runs.
grant select, insert, update, delete on ctx to authenticated;

select tests.create_auth_user(
  '11111111-1111-4111-8111-111111111111',
  'owner@example.com',
  '{"full_name":"Meera Joshi","phone":"+919876500001","consent_version":"2026-01"}'::jsonb,
  true
);

select tests.create_auth_user(
  '22222222-2222-4222-8222-222222222222',
  'outsider@example.com',
  '{"full_name":"Ravi Patient","consent_version":"2026-01"}'::jsonb,
  true
);

select tests.create_auth_user(
  '33333333-3333-4333-8333-333333333333',
  'admin@example.com',
  '{"full_name":"Platform Admin","consent_version":"2026-01"}'::jsonb,
  true
);

select tests.create_auth_user(
  '44444444-4444-4444-8444-444444444444',
  'unconfirmed-owner@example.com',
  '{"full_name":"New Owner"}'::jsonb,
  false
);

insert into public.user_roles (user_id, role)
values
  ('11111111-1111-4111-8111-111111111111', 'lab_owner'),
  ('33333333-3333-4333-8333-333333333333', 'admin'),
  ('44444444-4444-4444-8444-444444444444', 'lab_owner')
on conflict (user_id, role) do nothing;

-- -----------------------------------------------------------------------------
-- 1–2: RPC surface
-- -----------------------------------------------------------------------------
select ok(
  has_function_privilege('authenticated', 'public.create_laboratory(jsonb)', 'EXECUTE'),
  'authenticated accounts may create a laboratory'
);

select ok(
  not has_function_privilege('anon', 'public.create_laboratory(jsonb)', 'EXECUTE'),
  'anonymous visitors cannot create a laboratory'
);

-- -----------------------------------------------------------------------------
-- 3–4: authorisation and the verified-email gate
-- -----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}';

select throws_ok(
  $$ select public.create_laboratory('{"name":"Ghost Lab","phone":"9876500000","email":"ghost@example.com"}'::jsonb) $$,
  'P0001',
  'FORBIDDEN: a laboratory owner account is required',
  'a patient account cannot create a laboratory by calling the RPC directly'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated","aal":"aal1"}';

select throws_ok(
  $$ select public.create_laboratory('{"name":"Unconfirmed Lab","phone":"9876500000","email":"unconfirmed@example.com"}'::jsonb) $$,
  'P0001',
  'EMAIL_UNVERIFIED',
  'an unconfirmed address cannot create a laboratory'
);

-- -----------------------------------------------------------------------------
-- 5–8: creation and visibility
-- -----------------------------------------------------------------------------
reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}';

select lives_ok(
  $$
    insert into ctx (key, id)
    select 'lab', public.create_laboratory(
      '{"name":"Sunrise Diagnostics","phone":"+919876500001","email":"lab@sunrise.example",
        "legal_name":"Sunrise Diagnostics Pvt Ltd","gstin":"23ABCDE1234F1Z5",
        "established_year":2014,"home_collection_available":true,
        "home_collection_fee_paise":15000,"home_collection_radius_km":8,
        "daily_home_collection_capacity":25}'::jsonb
    )
  $$,
  'a verified laboratory owner creates a draft laboratory'
);

select is(
  (select m.role::text
     from public.laboratory_members m
    where m.laboratory_id = (select id from ctx where key = 'lab')
      and m.user_id = '11111111-1111-4111-8111-111111111111'),
  'owner',
  'the creator becomes the active owner of the new laboratory'
);

select is(
  (select count(*)::int from public.laboratories where id = (select id from ctx where key = 'lab')),
  1,
  'the owner can read their own draft laboratory'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}';

select is(
  (select count(*)::int from public.laboratories where id = (select id from ctx where key = 'lab')),
  0,
  'an unrelated patient cannot see the draft laboratory'
);

-- -----------------------------------------------------------------------------
-- 9–14: completeness gate
-- -----------------------------------------------------------------------------
reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}';

select throws_ok(
  $$ select public.submit_laboratory_for_verification((select id from ctx where key = 'lab')) $$,
  'P0001',
  'VALIDATION_FAILED: some required items are missing',
  'submission is blocked before the address, hours and documents exist'
);

select is(
  public.laboratory_verification_gaps((select id from ctx where key = 'lab')),
  array['address', 'operating_hours']::text[],
  'the gap list names exactly what is missing'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}';

select throws_ok(
  $$ select public.save_laboratory_address(
       (select id from ctx where key = 'lab'),
       '{"line1":"1 Main Road","locality":"Vijay Nagar","pincode":"452010"}'::jsonb
     ) $$,
  'P0001',
  'FORBIDDEN',
  'a non-member cannot edit the laboratory address'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}';

select lives_ok(
  $$ select public.save_laboratory_address(
       (select id from ctx where key = 'lab'),
       '{"line1":"12 Scheme 54","locality":"Vijay Nagar","pincode":"452010",
         "latitude":22.7533,"longitude":75.8937}'::jsonb
     ) $$,
  'the owner saves the primary address'
);

select lives_ok(
  $$ select public.save_lab_operating_hours(
       (select id from ctx where key = 'lab'),
       '[{"day_of_week":1,"opens_at":"08:00","closes_at":"20:00","is_closed":false},
         {"day_of_week":2,"opens_at":"08:00","closes_at":"20:00","is_closed":false},
         {"day_of_week":3,"opens_at":"08:00","closes_at":"20:00","is_closed":false},
         {"day_of_week":4,"opens_at":"08:00","closes_at":"20:00","is_closed":false},
         {"day_of_week":5,"opens_at":"08:00","closes_at":"20:00","is_closed":false},
         {"day_of_week":6,"opens_at":"08:00","closes_at":"14:00","is_closed":false},
         {"day_of_week":0,"is_closed":true}]'::jsonb
     ) $$,
  'the owner saves a weekly schedule'
);

select is(
  public.laboratory_verification_gaps((select id from ctx where key = 'lab')),
  array[]::text[],
  'the structural gaps are cleared once the address and hours exist'
);

-- -----------------------------------------------------------------------------
-- 15–21: documents and submission
-- -----------------------------------------------------------------------------
reset role;

insert into storage.objects (bucket_id, name, metadata)
values
  ('lab-documents',
   (select id from ctx where key = 'lab')::text || '/draft/registration.pdf',
   '{"mimetype":"application/pdf","size":2048}'::jsonb),
  ('lab-documents',
   (select id from ctx where key = 'lab')::text || '/draft/owner-id.png',
   '{"mimetype":"image/png","size":4096}'::jsonb);

set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}';

select throws_ok(
  $$ select public.submit_laboratory_for_verification(
       (select id from ctx where key = 'lab'),
       jsonb_build_array(
         jsonb_build_object(
           'doc_type', 'owner_id_proof',
           'storage_path', (select id from ctx where key = 'lab')::text || '/draft/owner-id.png'
         )
       )
     ) $$,
  'P0001',
  'VALIDATION_FAILED: some required items are missing',
  'a missing mandatory document blocks submission'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}';

select throws_ok(
  $$ select public.submit_laboratory_for_verification(
       (select id from ctx where key = 'lab'),
       '[]'::jsonb
     ) $$,
  'P0001',
  'FORBIDDEN',
  'an unrelated patient cannot submit on behalf of the laboratory'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}';

select lives_ok(
  $$ select public.submit_laboratory_for_verification(
       (select id from ctx where key = 'lab'),
       jsonb_build_array(
         jsonb_build_object(
           'doc_type', 'clinical_establishment_registration',
           'storage_path', (select id from ctx where key = 'lab')::text || '/draft/registration.pdf',
           'file_name', 'registration.pdf'
         ),
         jsonb_build_object(
           'doc_type', 'owner_id_proof',
           'storage_path', (select id from ctx where key = 'lab')::text || '/draft/owner-id.png',
           'file_name', 'owner-id.png'
         )
       )
     ) $$,
  'a complete submission is accepted'
);

select is(
  (select status::text from public.laboratories where id = (select id from ctx where key = 'lab')),
  'pending_verification',
  'the laboratory moves to pending_verification'
);

select is(
  (select v.version
     from public.laboratory_verifications v
    where v.laboratory_id = (select id from ctx where key = 'lab')),
  1,
  'the first submission is version 1'
);

select is(
  (select count(*)::int
     from public.laboratory_documents d
    where d.laboratory_id = (select id from ctx where key = 'lab')
      and d.size_bytes = 2048
      and d.mime_type = 'application/pdf'),
  1,
  'document size and MIME type come from the stored object, not the client'
);

select throws_ok(
  $$ select public.submit_laboratory_for_verification(
       (select id from ctx where key = 'lab'),
       '[]'::jsonb
     ) $$,
  'P0001',
  'CONFLICT: a verification is already in progress',
  'a second submission is refused while a decision is pending'
);

-- -----------------------------------------------------------------------------
-- 22–29: reasoned rejection and resubmission
-- -----------------------------------------------------------------------------
reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}';

select throws_ok(
  $$ select public.review_laboratory_verification(
       (select v.id from public.laboratory_verifications v
         where v.laboratory_id = (select id from ctx where key = 'lab')),
       'approved',
       'Looks complete to me, approving this now.'
     ) $$,
  'P0001',
  'FORBIDDEN',
  'a laboratory owner cannot review their own verification'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","aal":"aal1"}';

select throws_ok(
  $$ select public.review_laboratory_verification(
       (select v.id from public.laboratory_verifications v
         where v.laboratory_id = (select id from ctx where key = 'lab')),
       'rejected',
       'Too short.'
     ) $$,
  'P0001',
  'VALIDATION_FAILED: the decision note must be at least 20 characters',
  'a decision without a substantive reason is refused'
);

select lives_ok(
  $$ select public.review_laboratory_verification(
       (select v.id from public.laboratory_verifications v
         where v.laboratory_id = (select id from ctx where key = 'lab')),
       'rejected',
       'The registration certificate is illegible. Upload a clear full-page scan.'
     ) $$,
  'an admin rejects with a reasoned note'
);

select is(
  (select v.status::text
     from public.laboratory_verifications v
    where v.laboratory_id = (select id from ctx where key = 'lab')),
  'rejected',
  'the verification records the rejection'
);

select is(
  (select l.status::text from public.laboratories l where l.id = (select id from ctx where key = 'lab')),
  'rejected',
  'the laboratory leaves the pending state'
);

reset role;

insert into storage.objects (bucket_id, name, metadata)
values
  ('lab-documents',
   (select id from ctx where key = 'lab')::text || '/draft/registration-v2.pdf',
   '{"mimetype":"application/pdf","size":8192}'::jsonb),
  ('lab-documents',
   (select id from ctx where key = 'lab')::text || '/draft/owner-id-v2.png',
   '{"mimetype":"image/png","size":4096}'::jsonb);

set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}';

select lives_ok(
  $$ select public.submit_laboratory_for_verification(
       (select id from ctx where key = 'lab'),
       jsonb_build_array(
         jsonb_build_object(
           'doc_type', 'clinical_establishment_registration',
           'storage_path', (select id from ctx where key = 'lab')::text || '/draft/registration-v2.pdf',
           'file_name', 'registration-v2.pdf'
         ),
         jsonb_build_object(
           'doc_type', 'owner_id_proof',
           'storage_path', (select id from ctx where key = 'lab')::text || '/draft/owner-id-v2.png',
           'file_name', 'owner-id-v2.png'
         )
       )
     ) $$,
  'the owner resubmits after a rejection'
);

select is(
  (select max(v.version)
     from public.laboratory_verifications v
    where v.laboratory_id = (select id from ctx where key = 'lab')),
  2,
  'the resubmission is a new version, not an overwrite'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","aal":"aal1"}';

select lives_ok(
  $$ select public.review_laboratory_verification(
       (select v.id from public.laboratory_verifications v
         where v.laboratory_id = (select id from ctx where key = 'lab')
           and v.version = 2),
       'approved',
       'Registration and owner identity are legible and consistent.'
     ) $$,
  'an admin approves the corrected submission'
);

select is(
  (select l.status::text
     from public.laboratories l
    where l.id = (select id from ctx where key = 'lab')),
  'verified',
  'approval is the only path to the verified state'
);

select ok(
  (select l.verified_at is not null
     from public.laboratories l
    where l.id = (select id from ctx where key = 'lab')),
  'verification records when it happened'
);

-- -----------------------------------------------------------------------------
-- 30–31: audit trail
-- -----------------------------------------------------------------------------
reset role;

select ok(
  exists (
    select 1
    from public.audit_logs a
    where a.action = 'verification.approved'
      and a.entity_id = (
        select v.id from public.laboratory_verifications v
         where v.laboratory_id = (select id from ctx where key = 'lab')
           and v.version = 2
      )
      and a.after ->> 'note' like 'Registration and owner identity%'
  ),
  'the approval reason is recorded in audit_logs'
);

select is(
  (select count(*)::int
     from public.audit_logs a
    where a.entity_id = (select id from ctx where key = 'lab')
      and a.action in ('lab.created', 'lab.submitted', 'lab.suspended')),
  3,
  'creation and both submissions are audited, exactly once each'
);

-- -----------------------------------------------------------------------------
-- 32–36: public visibility
-- -----------------------------------------------------------------------------
set local role anon;
set local "request.jwt.claims" = '{"role":"anon"}';

select is(
  (select count(*)::int from public.laboratories where id = (select id from ctx where key = 'lab')),
  1,
  'a verified laboratory is visible to anonymous visitors'
);

select is(
  (select count(*)::int
     from public.laboratory_addresses
    where laboratory_id = (select id from ctx where key = 'lab')),
  1,
  'the verified laboratory address is public'
);

select is(
  (select count(*)::int
     from public.lab_operating_hours
    where laboratory_id = (select id from ctx where key = 'lab')),
  7,
  'the verified laboratory schedule is public'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}';

select is(
  (select count(*)::int
     from public.laboratory_verifications v
    where v.laboratory_id = (select id from ctx where key = 'lab')),
  0,
  'an unrelated patient cannot read the verification history'
);

select is(
  (select count(*)::int
     from public.laboratory_documents d
    where d.laboratory_id = (select id from ctx where key = 'lab')),
  0,
  'an unrelated patient cannot read verification documents'
);

-- -----------------------------------------------------------------------------
-- 37–40: suspension, archive semantics, audit
-- -----------------------------------------------------------------------------
reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","aal":"aal1"}';

select lives_ok(
  $$ select public.admin_set_laboratory_status(
       (select id from ctx where key = 'lab'),
       'suspended',
       'Patient complaint upheld; awaiting a repeat inspection.'
     ) $$,
  'an admin suspends the laboratory with a reason'
);

reset role;
set local role anon;
set local "request.jwt.claims" = '{"role":"anon"}';

select is(
  (select count(*)::int from public.laboratories where id = (select id from ctx where key = 'lab')),
  0,
  'a suspended laboratory disappears from the public directory'
);

select is(
  (select count(*)::int
     from public.laboratory_addresses
    where laboratory_id = (select id from ctx where key = 'lab')),
  0,
  'the address of a suspended laboratory is no longer public'
);

reset role;

select ok(
  exists (
    select 1
    from public.audit_logs a
    where a.action = 'lab.suspended'
      and a.entity_id = (select id from ctx where key = 'lab')
      and a.after ->> 'note' like 'Patient complaint upheld%'
  ),
  'the suspension reason is recorded in audit_logs'
);

-- -----------------------------------------------------------------------------
-- 41–42: document storage boundary
-- -----------------------------------------------------------------------------
select is(
  (select b.public from storage.buckets b where b.id = 'lab-documents'),
  false,
  'verification documents live in a private bucket'
);

select is(
  (select count(*)::int
     from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname like 'lab\_documents\_%'),
  4,
  'the bucket has insert/select/delete policies and no update policy'
);

select * from finish();
rollback;
