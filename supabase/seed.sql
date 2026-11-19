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
-- Canonical test catalogue and price seed data arrives with M4.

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
