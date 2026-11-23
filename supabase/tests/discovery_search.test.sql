-- =============================================================================
-- pgTAP: public discovery, search and price comparison (M5 gate)
-- =============================================================================
-- Covers:
--   * typo-tolerant canonical test search, including aliases;
--   * price comparison ordered to the paise, with exact min/max boundaries;
--   * locality, pincode and home-collection filters;
--   * straight-line distance sort only when coordinates are supplied;
--   * lab directory search excluding unverified and suspended laboratories;
--   * total_count for pagination and the search functions staying invoker-rights;
--   * public packages and price rows never leaking a draft laboratory.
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

select plan(46);

-- -----------------------------------------------------------------------------
-- Fixtures
-- -----------------------------------------------------------------------------
select tests.create_auth_user(
  '11111111-1111-4111-8111-111111111111',
  'discovery-owner@example.com',
  '{"full_name":"Discovery Owner","consent_version":"2026-01"}'::jsonb
);

insert into public.user_roles (user_id, role)
values ('11111111-1111-4111-8111-111111111111', 'lab_owner')
on conflict (user_id, role) do nothing;

insert into public.laboratories (
  id, slug, name, description, phone, email, status, rating_avg, rating_count,
  home_collection_available, home_collection_fee_paise, created_by, verified_at
)
values
  (
    'a0000000-0000-4000-8000-00000000000a',
    'demo-diagnostics',
    'Demo Diagnostics',
    'A verified laboratory in Vijay Nagar.',
    '9876500011',
    'demo@example.com',
    'verified',
    4.60,
    18,
    true,
    5000,
    '11111111-1111-4111-8111-111111111111',
    now()
  ),
  (
    'b0000000-0000-4000-8000-00000000000b',
    'city-care-pathology',
    'City Care Pathology',
    'Walk-in pathology near Palasia.',
    '9876500012',
    'city@example.com',
    'verified',
    4.80,
    9,
    false,
    0,
    '11111111-1111-4111-8111-111111111111',
    now()
  ),
  (
    'c0000000-0000-4000-8000-00000000000c',
    'draft-diagnostics',
    'Draft Diagnostics',
    'Still waiting for verification.',
    '9876500013',
    'draft@example.com',
    'draft',
    0,
    0,
    false,
    0,
    '11111111-1111-4111-8111-111111111111',
    null
  ),
  (
    'd0000000-0000-4000-8000-00000000000d',
    'suspended-diagnostics',
    'Suspended Diagnostics',
    'Suspended after review.',
    '9876500014',
    'suspended@example.com',
    'suspended',
    0,
    0,
    false,
    0,
    '11111111-1111-4111-8111-111111111111',
    now()
  );

insert into public.laboratory_members (laboratory_id, user_id, role)
values
  ('a0000000-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111', 'owner'),
  ('b0000000-0000-4000-8000-00000000000b', '11111111-1111-4111-8111-111111111111', 'owner');

insert into public.laboratory_addresses (
  laboratory_id, line1, locality, city, state, pincode, latitude, longitude, is_primary
)
values
  (
    'a0000000-0000-4000-8000-00000000000a',
    '1 Main Road',
    'Vijay Nagar',
    'Indore',
    'Madhya Pradesh',
    '452010',
    22.7533,
    75.8937,
    true
  ),
  (
    'b0000000-0000-4000-8000-00000000000b',
    '2 Main Road',
    'Palasia',
    'Indore',
    'Madhya Pradesh',
    '452001',
    22.7196,
    75.8577,
    true
  );

insert into public.test_categories (id, slug, name, sort_order)
values
  ('e0000000-0000-4000-8000-000000000001', 'hematology', 'Hematology', 10),
  ('e0000000-0000-4000-8000-000000000002', 'biochemistry', 'Biochemistry', 20);

insert into public.diagnostic_tests (
  id, category_id, name, short_name, aliases, description, sample_type,
  fasting_required, fasting_hours, report_tat_hours, is_active
)
values
  (
    'f0000000-0000-4000-8000-000000000001',
    'e0000000-0000-4000-8000-000000000001',
    'Complete Blood Count (CBC)',
    'CBC',
    array['CBC', 'Hemogram', 'Complete Blood Count'],
    'A routine blood count.',
    'blood',
    false,
    null,
    24,
    true
  ),
  (
    'f0000000-0000-4000-8000-000000000002',
    'e0000000-0000-4000-8000-000000000001',
    'HbA1c',
    'HbA1c',
    array['Glycated Hemoglobin', 'A1c'],
    'Average blood glucose over the previous months.',
    'blood',
    false,
    null,
    24,
    true
  ),
  (
    'f0000000-0000-4000-8000-000000000003',
    'e0000000-0000-4000-8000-000000000002',
    'Lipid Profile',
    'Lipid',
    array['Cholesterol Panel'],
    'Cholesterol and triglyceride panel.',
    'blood',
    true,
    12,
    24,
    true
  ),
  (
    'f0000000-0000-4000-8000-000000000004',
    'e0000000-0000-4000-8000-000000000002',
    'Vitamin D',
    '25-OH Vitamin D',
    array['Vitamin D3'],
    'Vitamin D level.',
    'blood',
    false,
    null,
    48,
    true
  ),
  (
    'f0000000-0000-4000-8000-000000000005',
    'e0000000-0000-4000-8000-000000000001',
    'Inactive Test',
    'INACTIVE',
    array['Withdrawn Test'],
    'Deactivated by an administrator.',
    'blood',
    false,
    null,
    24,
    false
  );

insert into public.laboratory_tests (
  laboratory_id, diagnostic_test_id, price_paise, list_price_paise,
  is_available, home_collection_available, report_tat_hours, updated_by
)
values
  (
    'a0000000-0000-4000-8000-00000000000a',
    'f0000000-0000-4000-8000-000000000001',
    45050,
    60000,
    true,
    true,
    24,
    '11111111-1111-4111-8111-111111111111'
  ),
  (
    'b0000000-0000-4000-8000-00000000000b',
    'f0000000-0000-4000-8000-000000000001',
    52000,
    65000,
    true,
    false,
    24,
    '11111111-1111-4111-8111-111111111111'
  ),
  (
    'c0000000-0000-4000-8000-00000000000c',
    'f0000000-0000-4000-8000-000000000001',
    10000,
    null,
    true,
    false,
    24,
    '11111111-1111-4111-8111-111111111111'
  ),
  (
    'd0000000-0000-4000-8000-00000000000d',
    'f0000000-0000-4000-8000-000000000001',
    11000,
    null,
    true,
    false,
    24,
    '11111111-1111-4111-8111-111111111111'
  ),
  (
    'a0000000-0000-4000-8000-00000000000a',
    'f0000000-0000-4000-8000-000000000002',
    55000,
    70000,
    true,
    true,
    24,
    '11111111-1111-4111-8111-111111111111'
  ),
  (
    'a0000000-0000-4000-8000-00000000000a',
    'f0000000-0000-4000-8000-000000000003',
    70000,
    85000,
    true,
    true,
    24,
    '11111111-1111-4111-8111-111111111111'
  ),
  (
    'a0000000-0000-4000-8000-00000000000a',
    'f0000000-0000-4000-8000-000000000005',
    1000,
    null,
    true,
    true,
    24,
    '11111111-1111-4111-8111-111111111111'
  );

insert into public.test_packages (
  id, laboratory_id, name, description, price_paise, list_price_paise, is_active
)
values
  (
    'aa000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-00000000000a',
    'Basic Health Check',
    'CBC and lipid profile.',
    100000,
    115050,
    true
  ),
  (
    'cc000000-0000-4000-8000-000000000001',
    'c0000000-0000-4000-8000-00000000000c',
    'Draft Package',
    'Must never be public.',
    90000,
    100000,
    true
  );

insert into public.package_tests (package_id, laboratory_id, diagnostic_test_id)
values
  (
    'aa000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-00000000000a',
    'f0000000-0000-4000-8000-000000000001'
  ),
  (
    'aa000000-0000-4000-8000-000000000001',
    'a0000000-0000-4000-8000-00000000000a',
    'f0000000-0000-4000-8000-000000000003'
  ),
  (
    'cc000000-0000-4000-8000-000000000001',
    'c0000000-0000-4000-8000-00000000000c',
    'f0000000-0000-4000-8000-000000000001'
  );

grant usage on schema extensions to anon;

-- -----------------------------------------------------------------------------
-- Anonymous public surface
-- -----------------------------------------------------------------------------
set local role anon;
set local "request.jwt.claims" = '{"role":"anon"}';

-- 1-3: the search surface is callable, but only through invoker-rights functions.
select ok(
  has_function_privilege(
    'anon',
    'public.search_test_summaries(text,uuid,integer,integer)',
    'EXECUTE'
  ),
  'anonymous visitors can execute search_test_summaries'
);

select ok(
  has_function_privilege(
    'anon',
    'public.search_test_offers(text,uuid,text,bigint,bigint,boolean,text,double precision,double precision,integer,integer)',
    'EXECUTE'
  ),
  'anonymous visitors can execute search_test_offers'
);

select ok(
  has_function_privilege(
    'anon',
    'public.search_laboratories(text,text,boolean,text,double precision,double precision,integer,integer)',
    'EXECUTE'
  ),
  'anonymous visitors can execute search_laboratories'
);

-- 4-6: security invoker, never definer.
select is(
  (
    select not prosecdef
    from pg_proc
    where oid = 'public.search_test_summaries(text,uuid,integer,integer)'::regprocedure
  ),
  true,
  'search_test_summaries is security invoker'
);

select is(
  (
    select not prosecdef
    from pg_proc
    where oid = 'public.search_test_offers(text,uuid,text,bigint,bigint,boolean,text,double precision,double precision,integer,integer)'::regprocedure
  ),
  true,
  'search_test_offers is security invoker'
);

select is(
  (
    select not prosecdef
    from pg_proc
    where oid = 'public.search_laboratories(text,text,boolean,text,double precision,double precision,integer,integer)'::regprocedure
  ),
  true,
  'search_laboratories is security invoker'
);

-- 7-8: read models opt into invoker rights as well.
select is(
  (
    select option_value
    from pg_class c
    cross join lateral pg_options_to_table(c.reloptions) o(option_name, option_value)
    where c.oid = 'public.v_public_test_summaries'::regclass
      and o.option_name = 'security_invoker'
  ),
  'true',
  'v_public_test_summaries is security invoker'
);

select is(
  (
    select option_value
    from pg_class c
    cross join lateral pg_options_to_table(c.reloptions) o(option_name, option_value)
    where c.oid = 'public.v_public_laboratory_cards'::regclass
      and o.option_name = 'security_invoker'
  ),
  'true',
  'v_public_laboratory_cards is security invoker'
);

-- 9-10: typo tolerance and aliases.
select ok(
  exists (
    select 1
    from public.search_test_summaries('cbc', null, 20, 0)
    where test_name = 'Complete Blood Count (CBC)'
  ),
  'an abbreviation searches the canonical test through its aliases'
);

select ok(
  exists (
    select 1
    from public.search_test_summaries('complet blood count', null, 20, 0)
    where test_name = 'Complete Blood Count (CBC)'
  ),
  'a misspelled query still finds the canonical test'
);

-- 11: a test with no verified offer is not in the public directory.
select is(
  (
    select count(*)::int
    from public.search_test_summaries('vitamin d', null, 20, 0)
    where test_name = 'Vitamin D'
  ),
  0,
  'a canonical test with no verified offer is absent from the directory'
);

-- 12: category filter.
select is(
  (
    select count(*)::int
    from public.search_test_summaries(null, 'e0000000-0000-4000-8000-000000000001', 20, 0)
  ),
  2,
  'category filter returns only active haematology tests with an offer'
);

-- 13-15: aggregate range and laboratory count.
select is(
  (
    select laboratory_count
    from public.search_test_summaries('cbc', null, 20, 0)
    where test_name = 'Complete Blood Count (CBC)'
  ),
  2,
  'only verified laboratories contribute to the laboratory count'
);

select is(
  (
    select min_price_paise
    from public.search_test_summaries('cbc', null, 20, 0)
    where test_name = 'Complete Blood Count (CBC)'
  ),
  45050::bigint,
  'the minimum price is preserved to the paise'
);

select is(
  (
    select max_price_paise
    from public.search_test_summaries('cbc', null, 20, 0)
    where test_name = 'Complete Blood Count (CBC)'
  ),
  52000::bigint,
  'the maximum price is preserved to the paise'
);

-- 16: pagination count covers the full filtered set, not the page.
select is(
  (
    select total_count
    from public.search_test_summaries(null, null, 1, 0)
    limit 1
  ),
  3::bigint,
  'search_test_summaries reports the total filtered count'
);

-- 17: deactivated canonical tests stay out even if an offer exists.
select ok(
  not exists (
    select 1
    from public.search_test_summaries('inactive', null, 20, 0)
    where test_name = 'Inactive Test'
  ),
  'an inactive canonical test is absent from the public directory'
);

-- 18-21: price comparison order and hiding rules.
select is(
  (select count(*)::int from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'price_asc', null, null, 20, 0)),
  2,
  'draft and suspended laboratory offers are hidden from price comparison'
);

select is(
  (
    select price_paise
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'price_asc', null, null, 20, 0)
    order by price_paise
    limit 1
  ),
  45050::bigint,
  'price ascending starts at ₹450.50, not a rounded rupee amount'
);

select is(
  (
    select laboratory_name
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'price_asc', null, null, 20, 0)
    limit 1
  ),
  'Demo Diagnostics',
  'price ascending returns the cheapest verified offer first'
);

select is(
  (
    select laboratory_name
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'price_desc', null, null, 20, 0)
    limit 1
  ),
  'City Care Pathology',
  'price descending returns the most expensive verified offer first'
);

-- 22-24: exact paise boundaries.
select is(
  (
    select count(*)::int
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, 45050, null, null, 'price_asc', null, null, 20, 0)
  ),
  1,
  'a minimum of 45050 paise includes the ₹450.50 offer'
);

select is(
  (
    select count(*)::int
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, 45051, null, null, 'price_asc', null, null, 20, 0)
  ),
  0,
  'a minimum of 45051 paise excludes the ₹450.50 offer'
);

select is(
  (
    select count(*)::int
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, 45050, null, 'price_asc', null, null, 20, 0)
  ),
  1,
  'a maximum of 45050 paise includes exactly the ₹450.50 offer'
);

-- 25-27: locality, pincode and home-collection filters.
select is(
  (
    select laboratory_name
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', 'Vijay Nagar', null, null, null, 'price_asc', null, null, 20, 0)
  ),
  'Demo Diagnostics',
  'a locality filter matches the primary address area'
);

select is(
  (
    select laboratory_name
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', '452001', null, null, null, 'price_asc', null, null, 20, 0)
  ),
  'City Care Pathology',
  'a pincode filter matches the primary address pincode'
);

select is(
  (
    select count(*)::int
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, true, 'price_asc', null, null, 20, 0)
  ),
  1,
  'home-collection filtering keeps only offers that support it'
);

-- 28-30: distance is computed only from supplied coordinates.
select is(
  (
    select laboratory_name
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'distance', 22.7533, 75.8937, 20, 0)
    limit 1
  ),
  'Demo Diagnostics',
  'distance sort puts the laboratory at the supplied coordinates first'
);

select ok(
  (
    select distance_km < 0.01
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'distance', 22.7533, 75.8937, 20, 0)
    where laboratory_name = 'Demo Diagnostics'
  ),
  'the straight-line distance for coincident coordinates is effectively zero'
);

select ok(
  (
    select distance_km > 1
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'distance', 22.7533, 75.8937, 20, 0)
    where laboratory_name = 'City Care Pathology'
  ),
  'a laboratory across the city has a non-trivial distance'
);

-- 31: pagination total for offers.
select is(
  (
    select total_count
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'price_asc', null, null, 1, 0)
    limit 1
  ),
  2::bigint,
  'search_test_offers reports the total filtered offer count'
);

-- 32-33: rating sort and the no-location fallback.
select is(
  (
    select laboratory_name
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'rating', null, null, 20, 0)
    limit 1
  ),
  'City Care Pathology',
  'rating sort puts the highest-rated laboratory first'
);

select is(
  (
    select laboratory_name
    from public.search_test_offers(null, 'f0000000-0000-4000-8000-000000000001', null, null, null, null, 'distance', null, null, 20, 0)
    limit 1
  ),
  'Demo Diagnostics',
  'distance sort without coordinates falls back to a stable price order'
);

-- 34-36: laboratory directory search.
select is(
  (
    select count(*)::int
    from public.search_laboratories('demo', null, null, 'rating', null, null, 20, 0)
  ),
  1,
  'laboratory search matches a name and excludes non-matching rows'
);

select ok(
  not exists (
    select 1
    from public.search_laboratories(null, null, null, 'name', null, null, 20, 0)
    where name = 'Draft Diagnostics'
  ),
  'a draft laboratory is absent from the public directory'
);

select ok(
  not exists (
    select 1
    from public.search_laboratories(null, null, null, 'name', null, null, 20, 0)
    where name = 'Suspended Diagnostics'
  ),
  'a suspended laboratory is absent from the public directory'
);

-- 37-40: filters and sorts on the directory.
select is(
  (
    select name
    from public.search_laboratories(null, 'Palasia', null, 'name', null, null, 20, 0)
  ),
  'City Care Pathology',
  'a locality filter matches the laboratory address area'
);

select is(
  (
    select name
    from public.search_laboratories(null, null, true, 'name', null, null, 20, 0)
  ),
  'Demo Diagnostics',
  'home-collection filtering returns only supporting laboratories'
);

select is(
  (
    select name
    from public.search_laboratories(null, null, null, 'name', null, null, 20, 0)
    limit 1
  ),
  'City Care Pathology',
  'name sort is alphabetical'
);

select is(
  (
    select name
    from public.search_laboratories(null, null, null, 'distance', 22.7533, 75.8937, 20, 0)
    limit 1
  ),
  'Demo Diagnostics',
  'laboratory distance sort puts the nearest first'
);

-- 41-42: the card aggregate agrees with the public catalogue.
select is(
  (
    select test_count
    from public.v_public_laboratory_cards
    where id = 'a0000000-0000-4000-8000-00000000000a'
  ),
  3,
  'the card counts only active available tests'
);

select is(
  (
    select min_price_paise
    from public.v_public_laboratory_cards
    where id = 'a0000000-0000-4000-8000-00000000000a'
  ),
  45050::bigint,
  'the card minimum ignores an inactive test offer'
);

-- 43-44: package visibility follows the laboratory status.
select ok(
  exists (
    select 1
    from public.test_packages
    where laboratory_id = 'a0000000-0000-4000-8000-00000000000a'
      and name = 'Basic Health Check'
  ),
  'anonymous visitors can read a verified laboratory package'
);

select is(
  (
    select count(*)::int
    from public.test_packages
    where laboratory_id = 'c0000000-0000-4000-8000-00000000000c'
  ),
  0,
  'a draft laboratory package is not readable'
);

-- 45: the public price view hides the same rows as the RPCs.
select is(
  (
    select count(*)::int
    from public.v_public_lab_tests
    where diagnostic_test_id = 'f0000000-0000-4000-8000-000000000001'
  ),
  2,
  'the public price view hides draft and suspended offers'
);

-- 46: suspended laboratories never reach a card.
select ok(
  not exists (
    select 1
    from public.v_public_laboratory_cards
    where id = 'd0000000-0000-4000-8000-00000000000d'
  ),
  'a suspended laboratory has no public card'
);

select * from finish();

rollback;
