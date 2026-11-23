-- Local development seed.
--
-- Two confirmed identities with roles, so the laboratory and admin surfaces can
-- be exercised (and `e2e/labs.spec.ts` can run) without hand-writing SQL after
-- every `db reset`:
--
--   owner@labscout.test  / labscout-owner-2026   (lab_owner)
--   admin@labscout.test  / labscout-admin-2026   (admin)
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
  v_owner_email constant text := 'owner@labscout.test';
  v_admin_email constant text := 'admin@labscout.test';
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
    )
  on conflict (provider_id, provider) do nothing;

  insert into public.user_roles (user_id, role)
  values
    (v_owner, 'lab_owner'),
    (v_admin, 'admin')
  on conflict (user_id, role) do nothing;
end;
$$;
