-- =============================================================================
-- pgTAP: canonical catalog, price book and packages (M4 gate)
-- =============================================================================
-- Covers:
--   * price-book writes are manager-only and RPC-only;
--   * a 50-row bulk update succeeds, and one invalid row rolls the whole batch
--     back (no partial price book);
--   * every price change is audited with the old and the new amount;
--   * a package cannot contain a test the lab does not offer, nor another lab's
--     test (application check plus the composite FK);
--   * public read models expose only verified, available, active rows;
--   * admin-only catalog writes and the merge RPC repoint existing data.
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

select plan(45);

-- -----------------------------------------------------------------------------
-- Fixtures
-- -----------------------------------------------------------------------------
create temp table ctx (
  key text primary key,
  id uuid,
  n integer
) on commit drop;

create temp table counters (
  key text primary key,
  value integer
) on commit drop;

grant select, insert, update, delete on ctx to authenticated;
grant select, insert, update, delete on counters to authenticated;

select tests.create_auth_user(
  '11111111-1111-4111-8111-111111111111',
  'owner-a@example.com',
  '{"full_name":"Owner A","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '22222222-2222-4222-8222-222222222222',
  'owner-b@example.com',
  '{"full_name":"Owner B","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '33333333-3333-4333-8333-333333333333',
  'admin@example.com',
  '{"full_name":"Catalog Admin","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '44444444-4444-4444-8444-444444444444',
  'patient@example.com',
  '{"full_name":"Ravi Patient","consent_version":"2026-01"}'::jsonb
);

insert into public.user_roles (user_id, role)
values
  ('11111111-1111-4111-8111-111111111111', 'lab_owner'),
  ('22222222-2222-4222-8222-222222222222', 'lab_owner'),
  ('33333333-3333-4333-8333-333333333333', 'admin')
on conflict (user_id, role) do nothing;

insert into public.laboratories (
  id, slug, name, phone, email, status, created_by, verified_at
)
values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'lab-a',
    'Laboratory A',
    '9876500001',
    'lab-a@example.com',
    'verified',
    '11111111-1111-4111-8111-111111111111',
    now()
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'lab-b',
    'Laboratory B',
    '9876500002',
    'lab-b@example.com',
    'verified',
    '22222222-2222-4222-8222-222222222222',
    now()
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'lab-c',
    'Laboratory C',
    '9876500003',
    'lab-c@example.com',
    'draft',
    '11111111-1111-4111-8111-111111111111',
    null
  );

insert into public.laboratory_members (laboratory_id, user_id, role)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'owner'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'owner');

insert into public.laboratory_addresses (
  laboratory_id, line1, locality, city, state, pincode, is_primary
)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '1 Main Road', 'Vijay Nagar', 'Indore', 'Madhya Pradesh', '452010', true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '2 Main Road', 'Palasia', 'Indore', 'Madhya Pradesh', '452001', true);

insert into ctx (key, id) values
  ('labA', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('labB', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  ('labC', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');

insert into public.test_categories (id, slug, name, sort_order)
values
  ('d0000000-0000-4000-8000-000000000001', 'hematology', 'Hematology', 10),
  ('d0000000-0000-4000-8000-000000000002', 'biochemistry', 'Biochemistry', 20);

insert into public.diagnostic_tests (
  category_id, name, short_name, aliases, sample_type, report_tat_hours
)
select
  'd0000000-0000-4000-8000-000000000001',
  'Panel Test ' || n,
  'Panel ' || n,
  array['panel' || n],
  'blood',
  24
from generate_series(1, 50) n;

insert into ctx (key, id, n)
select 'bulk-' || lpad(n::text, 2, '0'), dt.id, n
from generate_series(1, 50) n
join public.diagnostic_tests dt on dt.name = 'Panel Test ' || n;

insert into public.diagnostic_tests (
  id, category_id, name, short_name, aliases, sample_type, report_tat_hours, is_active
)
values
  (
    'e0000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000002',
    'Thyroid Profile',
    'Thyroid',
    array['thyroid', 'tsh', 't3 t4'],
    'blood',
    24,
    true
  ),
  (
    'e0000000-0000-4000-8000-000000000002',
    'd0000000-0000-4000-8000-000000000002',
    'Retired Test',
    'Retired',
    array['legacy'],
    'blood',
    24,
    false
  ),
  (
    'e0000000-0000-4000-8000-000000000003',
    'd0000000-0000-4000-8000-000000000002',
    'Merge Source',
    'Source',
    array['source'],
    'blood',
    24,
    true
  ),
  (
    'e0000000-0000-4000-8000-000000000004',
    'd0000000-0000-4000-8000-000000000002',
    'Merge Target',
    'Target',
    array['target'],
    'blood',
    24,
    true
  ),
  (
    'e0000000-0000-4000-8000-000000000005',
    'd0000000-0000-4000-8000-000000000002',
    'Extra Test',
    'Extra',
    array['extra'],
    'blood',
    24,
    true
  );

insert into ctx (key, id) values
  ('thyroid', 'e0000000-0000-4000-8000-000000000001'),
  ('retired', 'e0000000-0000-4000-8000-000000000002'),
  ('merge-source', 'e0000000-0000-4000-8000-000000000003'),
  ('merge-target', 'e0000000-0000-4000-8000-000000000004'),
  ('extra', 'e0000000-0000-4000-8000-000000000005');

-- Lab B offers one canonical test; Lab C is a draft with an offer.
insert into public.laboratory_tests (laboratory_id, diagnostic_test_id, price_paise)
values
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'e0000000-0000-4000-8000-000000000001',
    40000
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    (select id from ctx where key = 'bulk-01'),
    9000
  );

-- -----------------------------------------------------------------------------
-- RPC surface
-- -----------------------------------------------------------------------------
select ok(
  has_function_privilege('authenticated', 'public.bulk_upsert_lab_tests(uuid, jsonb)', 'EXECUTE'),
  'authenticated members may call the bulk price RPC'
);

select ok(
  not has_function_privilege('anon', 'public.bulk_upsert_lab_tests(uuid, jsonb)', 'EXECUTE'),
  'anonymous visitors cannot call the bulk price RPC'
);

select ok(
  has_function_privilege('anon', 'public.search_diagnostic_tests(text, integer)', 'EXECUTE'),
  'the canonical search is readable by anonymous visitors'
);

-- -----------------------------------------------------------------------------
-- Authorisation and input shape
-- -----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated","aal":"aal2"}';

select throws_ok(
  $$ select public.bulk_upsert_lab_tests(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(jsonb_build_object('diagnostic_test_id', gen_random_uuid(), 'price_paise', 100))
     ) $$,
  'P0001',
  'FORBIDDEN',
  'a patient cannot write a laboratory price book'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal2"}';

select throws_ok(
  $$ select public.bulk_upsert_lab_tests(
       'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
       jsonb_build_array(jsonb_build_object('diagnostic_test_id', gen_random_uuid(), 'price_paise', 100))
     ) $$,
  'P0001',
  'FORBIDDEN',
  'a manager cannot write another laboratory''s price book'
);

select throws_ok(
  $$ select public.bulk_upsert_lab_tests('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '[]'::jsonb) $$,
  'P0001',
  'VALIDATION_FAILED: there is nothing to save',
  'an empty batch is rejected'
);

-- -----------------------------------------------------------------------------
-- The 50-row bulk update
-- -----------------------------------------------------------------------------
select is(
  public.bulk_upsert_lab_tests(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (
      select jsonb_agg(
        jsonb_build_object(
          'diagnostic_test_id', c.id,
          'price_paise', 10000 + c.n,
          'list_price_paise', 12000 + c.n,
          'report_tat_hours', 24
        )
      )
      from ctx c
      where c.key like 'bulk-%'
    )
  ),
  50,
  'a 50-row bulk price update succeeds in one call'
);

select is(
  (
    select count(*)::int
    from public.laboratory_tests
    where laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  50,
  'all fifty price rows exist'
);

select is(
  (
    select price_paise
    from public.laboratory_tests
    where laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and diagnostic_test_id = (select id from ctx where key = 'bulk-01')
  ),
  10001::bigint,
  'the price is stored exactly as sent'
);

-- -----------------------------------------------------------------------------
-- Atomic rollback
-- -----------------------------------------------------------------------------
select throws_ok(
  $$ select public.bulk_upsert_lab_tests(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(
         jsonb_build_object(
           'diagnostic_test_id', (select id from ctx where key = 'bulk-01'),
           'price_paise', 99999
         ),
         jsonb_build_object(
           'diagnostic_test_id', (select id from ctx where key = 'bulk-02'),
           'price_paise', 88888
         ),
         jsonb_build_object(
           'diagnostic_test_id', (select id from ctx where key = 'bulk-03'),
           'price_paise', 0
         )
       )
     ) $$,
  'P0001',
  'VALIDATION_FAILED: price must be between 1 paise and 1,00,000 rupees',
  'one invalid row rejects the whole batch'
);

select is(
  (
    select count(*)::int
    from public.laboratory_tests
    where laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  50,
  'a rejected batch inserts nothing'
);

select is(
  (
    select price_paise
    from public.laboratory_tests
    where laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and diagnostic_test_id = (select id from ctx where key = 'bulk-02')
  ),
  10002::bigint,
  'a rejected batch does not change an earlier row'
);

-- -----------------------------------------------------------------------------
-- Row validation
-- -----------------------------------------------------------------------------
select throws_ok(
  $$ select public.bulk_upsert_lab_tests(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(
         jsonb_build_object(
           'diagnostic_test_id', (select id from ctx where key = 'bulk-04'),
           'price_paise', 100
         ),
         jsonb_build_object(
           'diagnostic_test_id', (select id from ctx where key = 'bulk-04'),
           'price_paise', 200
         )
       )
     ) $$,
  'P0001',
  'VALIDATION_FAILED: the same test appears more than once',
  'a duplicated test id is rejected'
);

select throws_ok(
  $$ select public.bulk_upsert_lab_tests(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(
         jsonb_build_object(
           'diagnostic_test_id', (select id from ctx where key = 'bulk-05'),
           'price_paise', 5000,
           'list_price_paise', 4000
         )
       )
     ) $$,
  'P0001',
  'VALIDATION_FAILED: the list price cannot be lower than the selling price',
  'the list price cannot undercut the selling price'
);

select throws_like(
  $$ select public.bulk_upsert_lab_tests(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       jsonb_build_array(
         jsonb_build_object(
           'diagnostic_test_id', (select id from ctx where key = 'retired'),
           'price_paise', 5000
         )
       )
     ) $$,
  'VALIDATION_FAILED: test % is not in the active catalogue',
  'a deactivated canonical test cannot be added to a price book'
);

-- -----------------------------------------------------------------------------
-- Price change audit
-- -----------------------------------------------------------------------------
select is(
  public.bulk_upsert_lab_tests(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    jsonb_build_array(
      jsonb_build_object(
        'diagnostic_test_id', (select id from ctx where key = 'bulk-01'),
        'price_paise', 25000,
        'list_price_paise', 30000,
        'report_tat_hours', 12
      )
    )
  ),
  1,
  'a single-row price update succeeds'
);

reset role;

select is(
  (
    select count(*)::int
    from public.audit_logs
    where action = 'lab_test.price_changed'
      and entity_id = (
        select lt.id
        from public.laboratory_tests lt
        where lt.laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
          and lt.diagnostic_test_id = (select id from ctx where key = 'bulk-01')
      )
      and (before ->> 'price_paise')::bigint = 10001
      and (after ->> 'price_paise')::bigint = 25000
  ),
  1,
  'a price change is audited with the old and the new amount'
);

set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal2"}';

-- -----------------------------------------------------------------------------
-- Packages
-- -----------------------------------------------------------------------------
insert into ctx (key, id)
select
  'package',
  public.save_test_package(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    null,
    jsonb_build_object(
      'name', 'Basic Panel',
      'description', 'Two common tests',
      'price_paise', 18000,
      'list_price_paise', 24000,
      'test_ids', jsonb_build_array(
        (select id from ctx where key = 'bulk-01'),
        (select id from ctx where key = 'bulk-02')
      )
    )
  );

select is(
  (select count(*)::int from public.package_tests where package_id = (select id from ctx where key = 'package')),
  2,
  'the package stores both selected tests'
);

reset role;

select is(
  (
    select count(*)::int
    from public.audit_logs
    where action = 'package.created'
      and entity_id = (select id from ctx where key = 'package')
      and after ->> 'name' = 'Basic Panel'
  ),
  1,
  'package creation is audited'
);

set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal2"}';

select throws_ok(
  $$ select public.save_test_package(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       null,
       jsonb_build_object(
         'name', 'Bad Panel',
         'price_paise', 10000,
         'test_ids', jsonb_build_array(
           (select id from ctx where key = 'extra')
         )
       )
     ) $$,
  'P0001',
  'VALIDATION_FAILED: this laboratory does not offer one of the selected tests',
  'a package cannot include a test the laboratory does not offer'
);

select throws_ok(
  $$ select public.save_test_package(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       null,
       jsonb_build_object(
         'name', 'Cross Panel',
         'price_paise', 10000,
         'test_ids', jsonb_build_array(
           (select id from ctx where key = 'thyroid')
         )
       )
     ) $$,
  'P0001',
  'VALIDATION_FAILED: this laboratory does not offer one of the selected tests',
  'a package cannot include another laboratory''s offer'
);

select throws_ok(
  $$ select public.save_test_package(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       null,
       jsonb_build_object(
         'name', 'Bad Price Panel',
         'price_paise', 20000,
         'list_price_paise', 19000,
         'test_ids', jsonb_build_array(
           (select id from ctx where key = 'bulk-01')
         )
       )
     ) $$,
  'P0001',
  'VALIDATION_FAILED: the list price must be at least the package price and at most 1,00,000 rupees',
  'a package list price cannot undercut its price'
);

select is(
  public.save_test_package(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from ctx where key = 'package'),
    jsonb_build_object(
      'name', 'Basic Panel',
      'price_paise', 18000,
      'list_price_paise', 24000,
      'test_ids', jsonb_build_array(
        (select id from ctx where key = 'merge-source')
      )
    )
  ),
  (select id from ctx where key = 'package'),
  'updating a package keeps its id'
);

select is(
  (
    select count(*)::int
    from public.package_tests
    where package_id = (select id from ctx where key = 'package')
  ),
  1,
  'updating a package replaces the item set instead of appending'
);

-- -----------------------------------------------------------------------------
-- Deletion, tenancy and the composite FK
-- -----------------------------------------------------------------------------
select throws_ok(
  $$ select public.delete_lab_test(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       (
         select lt.id
         from public.laboratory_tests lt
         where lt.laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
           and lt.diagnostic_test_id = (select id from ctx where key = 'merge-source')
       )
     ) $$,
  'P0001',
  'CONFLICT: this test is used by a package; remove it from the package or mark it unavailable instead',
  'a price row used by a package cannot be deleted'
);

select lives_ok(
  $$ select public.delete_lab_test(
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       (
         select lt.id
         from public.laboratory_tests lt
         where lt.laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
           and lt.diagnostic_test_id = (select id from ctx where key = 'bulk-03')
       )
     ) $$,
  'an unreferenced price row can be removed'
);

select is(
  (
    select count(*)::int
    from public.laboratory_tests
    where laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and diagnostic_test_id = (select id from ctx where key = 'bulk-03')
  ),
  0,
  'the removed price row is gone'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal2"}';

select throws_ok(
  $$ select public.delete_lab_test(
       'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
       (
         select lt.id
         from public.laboratory_tests lt
         where lt.laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
           and lt.diagnostic_test_id = (select id from ctx where key = 'bulk-04')
       )
     ) $$,
  'P0001',
  'NOT_FOUND: that price row does not belong to this laboratory',
  'a manager cannot delete another laboratory''s price row'
);

reset role;

select throws_ok(
  $$ insert into public.package_tests (package_id, laboratory_id, diagnostic_test_id)
     values (
       (select id from ctx where key = 'package'),
       'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
       (select id from ctx where key = 'thyroid')
     ) $$,
  '23503',
  'the composite foreign key refuses a cross-laboratory package item'
);

-- -----------------------------------------------------------------------------
-- Public read models and RLS
-- -----------------------------------------------------------------------------
set local role anon;
set local "request.jwt.claims" = '{"role":"anon"}';

select ok(
  (
    select count(*) > 0
    from public.v_public_lab_tests
    where laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  'anonymous visitors see a verified laboratory''s available prices'
);

select ok(
  (
    select test_count > 0
    from public.v_public_laboratory_cards
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  'the public laboratory card aggregates the available test count'
);

select is(
  (
    select count(*)::int
    from public.v_public_laboratory_cards
    where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  ),
  0,
  'a draft laboratory has no public card'
);

reset role;
update public.laboratories
   set status = 'suspended', suspended_at = now()
 where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
reset role;

select is(
  (
    select count(*)::int
    from public.v_public_lab_tests
    where laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  0,
  'a suspended laboratory disappears from the public price view'
);

reset role;
update public.laboratories
   set status = 'verified', suspended_at = null
 where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.laboratory_tests
   set is_available = false
 where laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
   and diagnostic_test_id = (select id from ctx where key = 'bulk-49');
reset role;

select is(
  (
    select count(*)::int
    from public.v_public_lab_tests v
    where v.laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and v.diagnostic_test_id = (select id from ctx where key = 'bulk-49')
  ),
  0,
  'an unavailable price row is hidden from the public view'
);

set local role anon;
set local "request.jwt.claims" = '{"role":"anon"}';

select is(
  (
    select count(*)::int
    from public.laboratory_tests
    where laboratory_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  ),
  0,
  'anonymous visitors cannot read a draft laboratory''s price rows directly'
);

select ok(
  exists (
    select 1 from public.diagnostic_tests
    where id = (select id from ctx where key = 'thyroid')
  ),
  'anonymous visitors can read an active canonical test'
);

select is(
  (
    select count(*)::int from public.diagnostic_tests
    where id = (select id from ctx where key = 'retired')
  ),
  0,
  'anonymous visitors cannot read a deactivated canonical test'
);

-- -----------------------------------------------------------------------------
-- Admin catalog writes
-- -----------------------------------------------------------------------------
reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal2"}';

select throws_ok(
  $$ insert into public.test_categories (name) values ('Immunology') $$,
  '42501',
  'a laboratory owner cannot create a canonical category'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","aal":"aal2"}';

select lives_ok(
  $$ insert into public.test_categories (name, sort_order) values ('Immunology', 30) $$,
  'an admin can create a canonical category'
);

select is(
  (
    with inserted as (
      insert into public.diagnostic_tests (category_id, name, sample_type, report_tat_hours)
      values (
        (select id from public.test_categories where name = 'Immunology'),
        'Vitamin D',
        'blood',
        48
      )
      returning slug
    )
    select slug::text from inserted
  ),
  'vitamin-d',
  'an admin can create a canonical test and its slug is generated'
);

reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal2"}';

select is(
  (
    with updated as (
      update public.diagnostic_tests
         set name = 'Hijacked Test'
       where id = (select id from ctx where key = 'thyroid')
      returning 1
    )
    select count(*)::int from updated
  ),
  0,
  'a laboratory owner cannot edit the canonical catalog'
);

-- -----------------------------------------------------------------------------
-- Merge
-- -----------------------------------------------------------------------------
reset role;
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal2"}';

select throws_ok(
  $$ select public.merge_diagnostic_tests(
       (select id from ctx where key = 'merge-source'),
       (select id from ctx where key = 'merge-target')
     ) $$,
  'P0001',
  'FORBIDDEN',
  'a laboratory owner cannot merge canonical tests'
);

reset role;
insert into public.laboratory_tests (laboratory_id, diagnostic_test_id, price_paise)
values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from ctx where key = 'merge-source'),
    30000
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from ctx where key = 'merge-target'),
    35000
  );

set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","aal":"aal2"}';

select lives_ok(
  $$ select public.merge_diagnostic_tests(
       (select id from ctx where key = 'merge-source'),
       (select id from ctx where key = 'merge-target')
     ) $$,
  'an admin can merge a duplicate canonical test'
);

reset role;

select is(
  (
    select is_active from public.diagnostic_tests
    where id = (select id from ctx where key = 'merge-source')
  ),
  false,
  'the merged source test is deactivated'
);

select is(
  (
    select count(*)::int
    from public.package_tests
    where package_id = (select id from ctx where key = 'package')
      and diagnostic_test_id = (select id from ctx where key = 'merge-target')
  ),
  1,
  'the package item moved from the source to the target test'
);

select is(
  (
    select count(*)::int
    from public.laboratory_tests
    where laboratory_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and diagnostic_test_id = (select id from ctx where key = 'merge-source')
  ),
  0,
  'the duplicate source offer is removed from the laboratory'
);

-- -----------------------------------------------------------------------------
-- Canonical search
-- -----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" =
  '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","aal":"aal2"}';

select ok(
  exists (
    select 1
    from public.search_diagnostic_tests('thyroid', 10)
    where id = (select id from ctx where key = 'thyroid')
  ),
  'canonical search finds a test by name'
);

select is(
  (
    select count(*)::int
    from public.search_diagnostic_tests('legacy', 10)
    where id = (select id from ctx where key = 'retired')
  ),
  0,
  'canonical search excludes a deactivated test even when an alias matches'
);

select * from finish();

rollback;
