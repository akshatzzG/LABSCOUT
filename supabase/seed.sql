-- Local development seed.
--
-- Two confirmed identities with roles, so the laboratory and admin surfaces can
-- be exercised (and `e2e/labs.spec.ts` can run) without hand-writing SQL after
-- every `db reset`:
--
--   owner@labscout.test   / labscout-owner-2026    (lab_owner)
--   admin@labscout.test   / labscout-admin-2026    (admin)
--   patient@labscout.test / labscout-patient-2026  (patient)
--
-- These are throwaway local credentials. The seed never runs against a hosted
-- project, and nothing in the application depends on these rows existing.
--
-- Canonical test catalogue for local development and the catalog E2E spec.
-- Idempotent: the slug trigger generates a stable slug from the name.

insert into public.test_categories (name, description, sort_order)
values
  ('Hematology', 'Blood counts and cell morphology.', 10),
  ('Biochemistry', 'Chemistry, liver, kidney and metabolic panels.', 20),
  ('Hormones', 'Thyroid and endocrine tests.', 30),
  ('Vitamins', 'Vitamin and micronutrient levels.', 40),
  ('Clinical Pathology', 'Urine, stool and routine microscopy.', 50)
on conflict (slug) do nothing;

insert into public.diagnostic_tests (
  category_id, name, short_name, aliases, sample_type, fasting_required,
  fasting_hours, report_tat_hours
)
select
  c.id,
  t.name,
  t.short_name,
  t.aliases,
  t.sample_type,
  t.fasting_required,
  t.fasting_hours,
  t.report_tat_hours
from (
  values
    ('Hematology', 'Complete Blood Count (CBC)', 'CBC', array['cbc', 'blood count', 'haemogram'], 'Blood', false, null::smallint, 24),
    ('Hormones', 'Thyroid Profile', 'Thyroid', array['thyroid', 'tsh', 't3', 't4'], 'Blood', false, null, 24),
    ('Biochemistry', 'Fasting Blood Sugar', 'FBS', array['fasting sugar', 'glucose'], 'Blood', true, 8::smallint, 12),
    ('Biochemistry', 'Lipid Profile', 'Lipid', array['cholesterol', 'lipid'], 'Blood', true, 12::smallint, 24),
    ('Vitamins', 'Vitamin D', 'Vit D', array['25 oh vitamin d', 'vitamin d3'], 'Blood', false, null, 48),
    ('Biochemistry', 'HbA1c', 'HbA1c', array['glycated haemoglobin', 'a1c'], 'Blood', false, null, 24),
    ('Biochemistry', 'Liver Function Test', 'LFT', array['liver', 'hepatic'], 'Blood', false, null, 24),
    ('Biochemistry', 'Kidney Function Test', 'KFT', array['renal', 'kidney'], 'Blood', false, null, 24),
    ('Clinical Pathology', 'Urine Routine', 'Urine', array['urine routine', 'urinalysis'], 'Urine', false, null, 12),
    ('Biochemistry', 'C-Reactive Protein', 'CRP', array['crp', 'inflammation'], 'Blood', false, null, 24)
) as t(category, name, short_name, aliases, sample_type, fasting_required, fasting_hours, report_tat_hours)
join public.test_categories c on c.name = t.category
on conflict do nothing;

do $$
declare
  v_owner constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  v_admin constant uuid := 'bbbbbbbb-0000-4000-8000-000000000001';
  v_patient constant uuid := 'cccccccc-0000-4000-8000-000000000001';
  v_owner_email constant text := 'owner@labscout.test';
  v_admin_email constant text := 'admin@labscout.test';
  v_patient_email constant text := 'patient@labscout.test';
begin
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, confirmation_token, recovery_token,
    email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  values
    (
      v_owner,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      v_owner_email,
      extensions.crypt('labscout-owner-2026', extensions.gen_salt('bf')),
      now(), '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'full_name', 'Demo Laboratory Owner',
        'phone', '+919876500010',
        'consent_version', '2026-01'
      ),
      now(), now()
    ),
    (
      v_admin,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      v_admin_email,
      extensions.crypt('labscout-admin-2026', extensions.gen_salt('bf')),
      now(), '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'full_name', 'Demo Platform Admin',
        'consent_version', '2026-01'
      ),
      now(), now()
    ),
    (
      v_patient,
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      v_patient_email,
      extensions.crypt('labscout-patient-2026', extensions.gen_salt('bf')),
      now(), '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'full_name', 'Demo Patient',
        'phone', '+919876500030',
        'consent_version', '2026-01'
      ),
      now(), now()
    ),
    (
      'bbbbbbbb-0000-4000-8000-000000000002',
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'admin-labs@labscout.test',
      extensions.crypt('labscout-admin-2026', extensions.gen_salt('bf')),
      now(), '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', 'E2E Labs Admin', 'consent_version', '2026-01'),
      now(), now()
    ),
    (
      'bbbbbbbb-0000-4000-8000-000000000003',
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'admin-catalog@labscout.test',
      extensions.crypt('labscout-admin-2026', extensions.gen_salt('bf')),
      now(), '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', 'E2E Catalog Admin', 'consent_version', '2026-01'),
      now(), now()
    ),
    (
      'bbbbbbbb-0000-4000-8000-000000000004',
      '00000000-0000-0000-0000-000000000000',
      'authenticated',
      'authenticated',
      'admin-engagement@labscout.test',
      extensions.crypt('labscout-admin-2026', extensions.gen_salt('bf')),
      now(), '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', 'E2E Engagement Admin', 'consent_version', '2026-01'),
      now(), now()
    )
  on conflict (id) do nothing;

  insert into auth.identities (
    id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  )
  values
    (
      gen_random_uuid(),
      v_owner,
      v_owner,
      jsonb_build_object('sub', v_owner::text, 'email', v_owner_email),
      'email',
      now(), now(), now()
    ),
    (
      gen_random_uuid(),
      v_admin,
      v_admin,
      jsonb_build_object('sub', v_admin::text, 'email', v_admin_email),
      'email',
      now(), now(), now()
    ),
    (
      gen_random_uuid(),
      v_patient,
      v_patient,
      jsonb_build_object('sub', v_patient::text, 'email', v_patient_email),
      'email',
      now(), now(), now()
    ),
    (
      gen_random_uuid(),
      'bbbbbbbb-0000-4000-8000-000000000002',
      'bbbbbbbb-0000-4000-8000-000000000002',
      jsonb_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'email', 'admin-labs@labscout.test'),
      'email',
      now(), now(), now()
    ),
    (
      gen_random_uuid(),
      'bbbbbbbb-0000-4000-8000-000000000003',
      'bbbbbbbb-0000-4000-8000-000000000003',
      jsonb_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000003', 'email', 'admin-catalog@labscout.test'),
      'email',
      now(), now(), now()
    ),
    (
      gen_random_uuid(),
      'bbbbbbbb-0000-4000-8000-000000000004',
      'bbbbbbbb-0000-4000-8000-000000000004',
      jsonb_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000004', 'email', 'admin-engagement@labscout.test'),
      'email',
      now(), now(), now()
    )
  on conflict (provider_id, provider) do nothing;

  insert into public.user_roles (user_id, role)
  values
    (v_owner, 'lab_owner'),
    (v_admin, 'admin'),
    ('bbbbbbbb-0000-4000-8000-000000000002', 'admin'),
    ('bbbbbbbb-0000-4000-8000-000000000003', 'admin'),
    ('bbbbbbbb-0000-4000-8000-000000000004', 'admin')
  on conflict (user_id, role) do nothing;
end;
$$;

-- -----------------------------------------------------------------------------
-- Discovery fixtures: two verified laboratories, their price books and a
-- package, plus one draft laboratory whose offer must never be public.
-- These rows make local development and `e2e/discovery.spec.ts` useful without
-- hand-writing a price book after every reset.
-- -----------------------------------------------------------------------------
insert into public.laboratories (
  id, slug, name, legal_name, description, status, phone, email, website,
  registration_number, nabl_accredited, established_year,
  home_collection_available, home_collection_fee_paise, home_collection_radius_km,
  daily_home_collection_capacity, rating_avg, rating_count, created_by, verified_at
)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'demo-diagnostics',
    'Demo Diagnostics',
    'Demo Diagnostics Private Limited',
    'A neighbourhood pathology laboratory in Vijay Nagar with same-day reporting for routine panels.',
    'verified',
    '+919876500021',
    'hello@demo-diagnostics.test',
    'https://demo-diagnostics.test',
    'MP/IND/2024/0001',
    true,
    2016,
    true,
    5000,
    12.5,
    25,
    4.60,
    18,
    'aaaaaaaa-0000-4000-8000-000000000001',
    now()
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'city-care-pathology',
    'City Care Pathology',
    'City Care Pathology LLP',
    'Walk-in pathology laboratory near Palasia, open seven days a week.',
    'verified',
    '+919876500022',
    'care@city-care.test',
    null,
    'MP/IND/2023/0042',
    false,
    2020,
    false,
    0,
    null,
    null,
    4.20,
    9,
    'aaaaaaaa-0000-4000-8000-000000000001',
    now()
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    'draft-diagnostics',
    'Draft Diagnostics',
    null,
    'A laboratory that has not completed verification. It must remain unreachable.',
    'draft',
    '+919876500023',
    'draft@example.test',
    null,
    null,
    false,
    2025,
    false,
    0,
    null,
    null,
    0,
    0,
    'aaaaaaaa-0000-4000-8000-000000000001',
    null
  )
on conflict (slug) do update
set name = excluded.name,
    legal_name = excluded.legal_name,
    description = excluded.description,
    status = excluded.status,
    phone = excluded.phone,
    email = excluded.email,
    website = excluded.website,
    registration_number = excluded.registration_number,
    nabl_accredited = excluded.nabl_accredited,
    established_year = excluded.established_year,
    home_collection_available = excluded.home_collection_available,
    home_collection_fee_paise = excluded.home_collection_fee_paise,
    home_collection_radius_km = excluded.home_collection_radius_km,
    daily_home_collection_capacity = excluded.daily_home_collection_capacity,
    rating_avg = excluded.rating_avg,
    rating_count = excluded.rating_count,
    verified_at = excluded.verified_at;

insert into public.laboratory_addresses (
  laboratory_id, label, line1, locality, city, state, pincode, latitude, longitude, is_primary
)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'Main',
    '12 Scheme 54',
    'Vijay Nagar',
    'Indore',
    'Madhya Pradesh',
    '452010',
    22.7533,
    75.8937,
    true
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'Main',
    '44 Old Palasia',
    'Palasia',
    'Indore',
    'Madhya Pradesh',
    '452001',
    22.7196,
    75.8577,
    true
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    'Main',
    '1 Unverified Road',
    'Rau',
    'Indore',
    'Madhya Pradesh',
    '453331',
    null,
    null,
    true
  )
on conflict do nothing;

insert into public.lab_operating_hours (
  laboratory_id, day_of_week, opens_at, closes_at, is_closed
)
select
  lab.id,
  day,
  case when day = 0 then null else time '07:00' end,
  case when day = 0 then null else time '19:00' end,
  day = 0
from (values
  ('11111111-1111-4111-8111-111111111111'::uuid),
  ('22222222-2222-4222-8222-222222222222'::uuid)
) as lab(id)
cross join generate_series(0, 6) as day
on conflict (laboratory_id, day_of_week) do nothing;

insert into public.laboratory_members (laboratory_id, user_id, role, is_active)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-0000-4000-8000-000000000001',
    'owner',
    true
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'aaaaaaaa-0000-4000-8000-000000000001',
    'owner',
    true
  )
on conflict (laboratory_id, user_id) do update
set role = excluded.role,
    is_active = excluded.is_active;

insert into public.laboratory_tests (
  laboratory_id, diagnostic_test_id, price_paise, list_price_paise,
  is_available, home_collection_available, report_tat_hours, updated_by
)
select
  l.id,
  dt.id,
  v.price_paise,
  v.list_price_paise,
  true,
  v.home_collection,
  v.report_tat_hours,
  'aaaaaaaa-0000-4000-8000-000000000001'
from (values
  ('demo-diagnostics', 'Complete Blood Count (CBC)', 45050, 60000, true, 24),
  ('demo-diagnostics', 'Thyroid Profile', 50000, 65000, true, 24),
  ('demo-diagnostics', 'Lipid Profile', 70000, 85000, true, 24),
  ('demo-diagnostics', 'HbA1c', 55000, 70000, true, 24),
  ('demo-diagnostics', 'Vitamin D', 90000, 120000, true, 48),
  ('city-care-pathology', 'Complete Blood Count (CBC)', 52000, 65000, false, 24),
  ('city-care-pathology', 'Thyroid Profile', 43000, 55000, false, 24),
  ('city-care-pathology', 'Lipid Profile', 68000, 80000, false, 24),
  ('city-care-pathology', 'Fasting Blood Sugar', 25000, 30000, false, 12)
) as v(lab_slug, test_name, price_paise, list_price_paise, home_collection, report_tat_hours)
join public.laboratories l on l.slug = v.lab_slug
join public.diagnostic_tests dt on dt.name = v.test_name
on conflict (laboratory_id, diagnostic_test_id) do update
set price_paise = excluded.price_paise,
    list_price_paise = excluded.list_price_paise,
    is_available = excluded.is_available,
    home_collection_available = excluded.home_collection_available,
    report_tat_hours = excluded.report_tat_hours,
    updated_by = excluded.updated_by;

insert into public.test_packages (
  id, laboratory_id, name, description, price_paise, list_price_paise,
  is_active, home_collection_available
)
values (
  '44444444-4444-4444-8444-444444444444',
  '11111111-1111-4111-8111-111111111111',
  'Basic Health Check',
  'Complete blood count, thyroid profile and lipid profile in one visit.',
  140000,
  165000,
  true,
  true
)
on conflict (laboratory_id, name) do update
set description = excluded.description,
    price_paise = excluded.price_paise,
    list_price_paise = excluded.list_price_paise,
    is_active = excluded.is_active,
    home_collection_available = excluded.home_collection_available;

insert into public.package_tests (package_id, laboratory_id, diagnostic_test_id)
select
  p.id,
  p.laboratory_id,
  dt.id
from public.test_packages p
join (values
  ('Basic Health Check', 'Complete Blood Count (CBC)'),
  ('Basic Health Check', 'Thyroid Profile'),
  ('Basic Health Check', 'Lipid Profile')
) as v(package_name, test_name) on p.name = v.package_name
join public.diagnostic_tests dt on dt.name = v.test_name
where p.laboratory_id = '11111111-1111-4111-8111-111111111111'
on conflict do nothing;

-- The draft laboratory has a price row on purpose: the public views and the
-- search RPCs must hide it because the laboratory is not verified.
insert into public.laboratory_tests (
  laboratory_id, diagnostic_test_id, price_paise, is_available, updated_by
)
select
  '33333333-3333-4333-8333-333333333333',
  dt.id,
  10000,
  true,
  'aaaaaaaa-0000-4000-8000-000000000001'
from public.diagnostic_tests dt
where dt.name = 'Complete Blood Count (CBC)'
on conflict (laboratory_id, diagnostic_test_id) do update
set price_paise = excluded.price_paise,
    is_available = excluded.is_available;

