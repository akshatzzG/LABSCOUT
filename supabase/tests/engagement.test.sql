-- =============================================================================
-- pgTAP: M7 engagement gate
-- =============================================================================
-- Covers:
--   * a review is impossible before completion, one per booking, and moderation
--     recomputes the denormalised rating on the laboratory;
--   * complaints are tenant-scoped, admin triage needs AAL2, and closing needs
--     a written resolution that notifies the complainant;
--   * staff invites target existing verified accounts; the last owner cannot be
--     deactivated; a member of Lab B cannot read Lab A's bookings;
--   * every dashboard reads real rows and denies non-members and anon;
--   * inbox read state is owned by the patient.
-- =============================================================================

create extension if not exists pgtap with schema extensions;

begin;

create schema if not exists tests;

set local search_path to public, extensions, tests;

grant usage on schema extensions, tests to authenticated, anon;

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
    raw_app_meta_data, raw_user_meta_data, last_sign_in_at, created_at, updated_at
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
    now(),
    now()
  );
  return p_id;
end;
$$;

create or replace function tests.as_user(p_id uuid, p_aal text default 'aal2')
returns void
language plpgsql
as $$
begin
  reset role;
  execute format('set local role %I', 'authenticated');
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', p_id::text, 'role', 'authenticated', 'aal', p_aal)::text,
    true
  );
end;
$$;

create or replace function tests.as_anon()
returns void
language plpgsql
as $$
begin
  reset role;
  execute format('set local role %I', 'anon');
  perform set_config('request.jwt.claims', '{"role":"anon"}'::text, true);
end;
$$;

grant execute on function tests.create_auth_user(uuid, text, jsonb, boolean) to authenticated;
grant execute on function tests.as_user(uuid, text) to authenticated;
grant execute on function tests.as_anon() to authenticated;

select plan(61);

create temp table ctx (
  key text primary key,
  id uuid,
  n integer
) on commit drop;

grant select, insert, update, delete on ctx to authenticated;

-- -----------------------------------------------------------------------------
-- Fixtures
-- -----------------------------------------------------------------------------
select tests.create_auth_user(
  '20000000-0000-4000-8000-000000000001',
  'eng-patient@example.com',
  '{"full_name":"Eng Patient","phone":"+919876500001","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '20000000-0000-4000-8000-000000000002',
  'eng-other@example.com',
  '{"full_name":"Eng Other","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '20000000-0000-4000-8000-000000000010',
  'eng-owner@example.com',
  '{"full_name":"Eng Owner","phone":"+919876500010","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '20000000-0000-4000-8000-000000000011',
  'eng-invitee@example.com',
  '{"full_name":"Eng Invitee","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '20000000-0000-4000-8000-000000000012',
  'eng-other-member@example.com',
  '{"full_name":"Eng Other Member","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '20000000-0000-4000-8000-000000000020',
  'eng-admin@example.com',
  '{"full_name":"Eng Admin","consent_version":"2026-01"}'::jsonb
);

insert into public.user_roles (user_id, role)
values
  ('20000000-0000-4000-8000-000000000010', 'lab_owner'),
  ('20000000-0000-4000-8000-000000000012', 'lab_staff'),
  ('20000000-0000-4000-8000-000000000020', 'admin')
on conflict (user_id, role) do nothing;

insert into public.test_categories (id, name, description, sort_order)
values ('e1000000-0000-4000-8000-000000000001', 'Eng Hematology', 'Engagement test category', 10)
on conflict (id) do nothing;

insert into public.diagnostic_tests (
  id, category_id, name, short_name, aliases, sample_type, report_tat_hours
)
values (
  'e1000000-0000-4000-8000-000000000002',
  'e1000000-0000-4000-8000-000000000001',
  'Engagement CBC',
  'CBC',
  array['cbc'],
  'Blood',
  24
)
on conflict (id) do nothing;

insert into public.laboratories (
  id, slug, name, phone, email, status, created_by, verified_at
)
values
  (
    'e0000000-0000-4000-8000-000000000001',
    'engagement-lab-a',
    'Engagement Lab A',
    '9876500010',
    'eng-a@example.com',
    'verified',
    '20000000-0000-4000-8000-000000000010',
    now()
  ),
  (
    'e0000000-0000-4000-8000-000000000002',
    'engagement-lab-b',
    'Engagement Lab B',
    '9876500011',
    'eng-b@example.com',
    'verified',
    '20000000-0000-4000-8000-000000000012',
    now()
  )
on conflict (id) do nothing;

insert into public.laboratory_addresses (
  laboratory_id, line1, locality, city, pincode, latitude, longitude, is_primary
)
values
  (
    'e0000000-0000-4000-8000-000000000001',
    '1 Main Road', 'Scheme 78', 'Indore', '452001', 22.7196, 75.8577, true
  ),
  (
    'e0000000-0000-4000-8000-000000000002',
    '2 Side Road', 'Rau', 'Indore', '453331', 22.7000, 75.8500, true
  )
on conflict do nothing;

insert into public.lab_operating_hours (
  laboratory_id, day_of_week, opens_at, closes_at, is_closed
)
select 'e0000000-0000-4000-8000-000000000001'::uuid, day, time '07:00', time '19:00', false
from generate_series(0, 6) as day
on conflict (laboratory_id, day_of_week) do nothing;

insert into public.laboratory_members (laboratory_id, user_id, role, is_active)
values
  ('e0000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000010', 'owner', true),
  ('e0000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000012', 'owner', true)
on conflict (laboratory_id, user_id) do nothing;

insert into public.laboratory_tests (
  id, laboratory_id, diagnostic_test_id, price_paise, is_available, home_collection_available
)
values (
  'e2000000-0000-4000-8000-000000000001',
  'e0000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000002',
  19900,
  true,
  false
)
on conflict (id) do nothing;

-- One pending and one completed booking for the patient.
select tests.as_user('20000000-0000-4000-8000-000000000001');

insert into ctx (key, id)
select 'pending', (public.create_booking(jsonb_build_object(
  'laboratory_id', 'e0000000-0000-4000-8000-000000000001',
  'client_request_id', 'e3000000-0000-4000-8000-000000000001'::uuid,
  'collection_type', 'walk_in',
  'scheduled_date', ((now() at time zone 'Asia/Kolkata')::date + 2)::text,
  'scheduled_slot', '09:00',
  'patient_name', 'Eng Patient',
  'patient_phone', '+919876500001',
  'patient_email', 'eng-patient@example.com',
  'items', jsonb_build_array(jsonb_build_object(
    'item_type', 'test',
    'test_id', 'e1000000-0000-4000-8000-000000000002',
    'quantity', 1
  ))
)) ->> 'booking_id')::uuid;

insert into ctx (key, id)
select 'completed', (public.create_booking(jsonb_build_object(
  'laboratory_id', 'e0000000-0000-4000-8000-000000000001',
  'client_request_id', 'e3000000-0000-4000-8000-000000000002'::uuid,
  'collection_type', 'walk_in',
  'scheduled_date', ((now() at time zone 'Asia/Kolkata')::date + 2)::text,
  'scheduled_slot', '10:00',
  'patient_name', 'Eng Patient',
  'patient_phone', '+919876500001',
  'patient_email', 'eng-patient@example.com',
  'items', jsonb_build_array(jsonb_build_object(
    'item_type', 'test',
    'test_id', 'e1000000-0000-4000-8000-000000000002',
    'quantity', 1
  ))
)) ->> 'booking_id')::uuid;

select tests.as_user('20000000-0000-4000-8000-000000000010');

select lives_ok(
  format('select public.transition_booking(%L::uuid, ''confirmed''::public.booking_status)',
         (select id from ctx where key = 'completed')),
  'owner confirms the booking before completion'
);
select lives_ok(
  format('select public.transition_booking(%L::uuid, ''completed''::public.booking_status)',
         (select id from ctx where key = 'completed')),
  'owner completes the booking'
);

-- -----------------------------------------------------------------------------
-- 1. Reviews
-- -----------------------------------------------------------------------------
select tests.as_user('20000000-0000-4000-8000-000000000001');

select throws_ok(
  format('select public.submit_review(%L::uuid, 5, ''Great service'')',
         (select id from ctx where key = 'pending')),
  'P0001',
  'VALIDATION_FAILED: a review can only be submitted after completion',
  'review before completion is rejected'
);

insert into ctx (key, id)
select 'review', public.submit_review(
  (select id from ctx where key = 'completed'), 5, 'Prompt and professional.'
);

select throws_ok(
  format('select public.submit_review(%L::uuid, 4, null)',
         (select id from ctx where key = 'completed')),
  'P0001',
  'CONFLICT: a review already exists for this booking',
  'a booking can only be reviewed once'
);

select throws_ok(
  'select public.submit_review((select id from ctx where key = ''completed''), 9, null)',
  'P0001',
  'VALIDATION_FAILED: rating must be between 1 and 5',
  'rating is validated in the database'
);

select tests.as_user('20000000-0000-4000-8000-000000000002');
select throws_ok(
  format('select public.submit_review(%L::uuid, 5, ''Not my booking'')',
         (select id from ctx where key = 'completed')),
  'P0001',
  'FORBIDDEN: only the patient on the booking can review it',
  'another patient cannot review someone else''s booking'
);

select is(
  (select rating_avg::text from public.laboratories
    where id = 'e0000000-0000-4000-8000-000000000001'),
  '5.00',
  'rating average is recomputed from the review'
);
select is(
  (select rating_count from public.laboratories
    where id = 'e0000000-0000-4000-8000-000000000001'),
  1,
  'rating count is recomputed from the review'
);

select tests.as_anon();
select is(
  (select count(*)::int from public.reviews r where r.id = (select id from ctx where key = 'review')),
  1,
  'visible review is public'
);
select is(
  (select count(*)::int from public.get_lab_reviews('e0000000-0000-4000-8000-000000000001', 10)),
  1,
  'public review feed returns the visible review'
);

select tests.as_user('20000000-0000-4000-8000-000000000020', 'aal1');
select throws_ok(
  format('select public.moderate_review(%L::uuid, false, %L)',
         (select id from ctx where key = 'review'), 'Offensive content removed'),
  'P0001',
  'MFA_REQUIRED',
  'admin moderation requires aal2'
);

select tests.as_user('20000000-0000-4000-8000-000000000020');
select lives_ok(
  format('select public.moderate_review(%L::uuid, false, %L)',
         (select id from ctx where key = 'review'), 'Offensive content removed'),
  'admin hides a review with a reason'
);
select is(
  (select rating_count from public.laboratories
    where id = 'e0000000-0000-4000-8000-000000000001'),
  0,
  'hiding a review removes it from the aggregate'
);
select tests.as_anon();
select is(
  (select count(*)::int from public.reviews r where r.id = (select id from ctx where key = 'review')),
  0,
  'hidden review is not public'
);
select tests.as_user('20000000-0000-4000-8000-000000000001');
select is(
  (select count(*)::int from public.reviews r where r.id = (select id from ctx where key = 'review')),
  1,
  'author can still see their hidden review'
);

-- -----------------------------------------------------------------------------
-- 2. Complaints
-- -----------------------------------------------------------------------------
select tests.as_user('20000000-0000-4000-8000-000000000001');

insert into ctx (key, id)
select 'complaint', public.submit_complaint(jsonb_build_object(
  'subject', 'Bill did not match quote',
  'description', 'The amount charged at the desk was higher than the published price.',
  'laboratory_id', 'e0000000-0000-4000-8000-000000000001',
  'booking_id', (select id from ctx where key = 'completed')
));

select throws_ok(
  'select public.submit_complaint(jsonb_build_object(''subject'', ''Short'', ''description'', ''Too short''))',
  'P0001',
  'VALIDATION_FAILED: subject must be 5-200 characters',
  'complaint subject is validated'
);

select is(
  (select count(*)::int from public.complaints c where id = (select id from ctx where key = 'complaint')),
  1,
  'patient can read their complaint'
);

select tests.as_user('20000000-0000-4000-8000-000000000010');
select is(
  (select count(*)::int from public.complaints c where id = (select id from ctx where key = 'complaint')),
  1,
  'lab member can see complaints about their lab'
);

select tests.as_user('20000000-0000-4000-8000-000000000012');
select is(
  (select count(*)::int from public.complaints c where id = (select id from ctx where key = 'complaint')),
  0,
  'member of another lab cannot see the complaint'
);

select tests.as_user('20000000-0000-4000-8000-000000000002');
select is(
  (select count(*)::int from public.complaints c where id = (select id from ctx where key = 'complaint')),
  0,
  'unrelated patient cannot see the complaint'
);

select tests.as_anon();
select throws_ok(
  'select count(*) from public.complaints',
  '42501',
  'permission denied',
  'anon has no access to complaints'
);

select tests.as_user('20000000-0000-4000-8000-000000000020', 'aal1');
select throws_ok(
  format('select public.assign_complaint(%L::uuid, %L::uuid)',
         (select id from ctx where key = 'complaint'), '20000000-0000-4000-8000-000000000020'),
  'P0001',
  'MFA_REQUIRED',
  'admin triage requires aal2'
);

select tests.as_user('20000000-0000-4000-8000-000000000020');
select lives_ok(
  format('select public.assign_complaint(%L::uuid, %L::uuid)',
         (select id from ctx where key = 'complaint'), '20000000-0000-4000-8000-000000000020'),
  'admin assigns the complaint'
);
select is(
  (select status::text from public.complaints where id = (select id from ctx where key = 'complaint')),
  'under_review',
  'assignment moves an open complaint under review'
);
select throws_ok(
  format('select public.set_complaint_status(%L::uuid, ''resolved''::public.complaint_status, null)',
         (select id from ctx where key = 'complaint')),
  'P0001',
  'VALIDATION_FAILED: closing a complaint requires a resolution of at least 10 characters',
  'closing without a resolution is rejected'
);
select lives_ok(
  format('select public.set_complaint_status(%L::uuid, ''resolved''::public.complaint_status, %L)',
         (select id from ctx where key = 'complaint'), 'Refunded the difference and updated the price book.'),
  'admin resolves the complaint'
);
select is(
  (select status::text from public.complaints where id = (select id from ctx where key = 'complaint')),
  'resolved',
  'resolution is persisted'
);
select ok(
  (select resolved_at is not null from public.complaints where id = (select id from ctx where key = 'complaint')),
  'resolved_at is set'
);
select tests.as_user('20000000-0000-4000-8000-000000000001');
select is(
  (select count(*)::int from public.notifications n
    where n.user_id = '20000000-0000-4000-8000-000000000001'
      and n.type = 'complaint.resolved'),
  1,
  'complainant is notified on resolution'
);

-- -----------------------------------------------------------------------------
-- 3. Staff management and tenancy
-- -----------------------------------------------------------------------------
select tests.as_user('20000000-0000-4000-8000-000000000010');
select lives_ok(
  'select public.invite_lab_member(''e0000000-0000-4000-8000-000000000001''::uuid, ''eng-invitee@example.com'', ''staff''::public.lab_member_role)',
  'owner invites an existing verified user'
);
select is(
  (select role::text from public.laboratory_members
    where laboratory_id = 'e0000000-0000-4000-8000-000000000001'
      and user_id = '20000000-0000-4000-8000-000000000011'),
  'staff',
  'invited user has the requested role'
);
select throws_ok(
  'select public.invite_lab_member(''e0000000-0000-4000-8000-000000000001''::uuid, ''nobody@example.com'', ''staff''::public.lab_member_role)',
  'P0001',
  'VALIDATION_FAILED: no verified LabScout account exists for that email',
  'invitation requires an existing account'
);
select lives_ok(
  'select public.set_lab_member_role(''e0000000-0000-4000-8000-000000000001''::uuid, ''20000000-0000-4000-8000-000000000011''::uuid, ''manager''::public.lab_member_role)',
  'owner promotes staff to manager'
);
select is(
  (select role::text from public.laboratory_members
    where laboratory_id = 'e0000000-0000-4000-8000-000000000001'
      and user_id = '20000000-0000-4000-8000-000000000011'),
  'manager',
  'role change is persisted'
);
select throws_ok(
  'select public.set_lab_member_active(''e0000000-0000-4000-8000-000000000001''::uuid, ''20000000-0000-4000-8000-000000000010''::uuid, false)',
  'P0001',
  'CONFLICT: a laboratory must keep at least one active owner',
  'last active owner cannot be deactivated'
);
select lives_ok(
  'select public.set_lab_member_active(''e0000000-0000-4000-8000-000000000001''::uuid, ''20000000-0000-4000-8000-000000000011''::uuid, false)',
  'owner deactivates a manager'
);
select is(
  (select is_active from public.laboratory_members
    where laboratory_id = 'e0000000-0000-4000-8000-000000000001'
      and user_id = '20000000-0000-4000-8000-000000000011'),
  false,
  'deactivation is persisted'
);

select tests.as_user('20000000-0000-4000-8000-000000000011');
select throws_ok(
  'select public.invite_lab_member(''e0000000-0000-4000-8000-000000000001''::uuid, ''eng-invitee@example.com'', ''staff''::public.lab_member_role)',
  'P0001',
  'FORBIDDEN: only an owner can manage staff',
  'deactivated non-owner cannot manage staff'
);

select tests.as_user('20000000-0000-4000-8000-000000000012');
select is(
  (select count(*)::int from public.bookings b
    where b.laboratory_id = 'e0000000-0000-4000-8000-000000000001'),
  0,
  'member of Lab B cannot read Lab A bookings'
);
select throws_ok(
  'select public.get_lab_dashboard(''e0000000-0000-4000-8000-000000000001''::uuid)',
  'P0001',
  'FORBIDDEN: not a member of this laboratory',
  'member of Lab B cannot open Lab A dashboard'
);

select tests.as_anon();
select throws_ok(
  'select public.get_lab_dashboard(''e0000000-0000-4000-8000-000000000001''::uuid)',
  'P0001',
  'AUTH_REQUIRED',
  'anon cannot open a lab dashboard'
);

-- -----------------------------------------------------------------------------
-- 4. Dashboards and notification centre
-- -----------------------------------------------------------------------------
select tests.as_user('20000000-0000-4000-8000-000000000001');
select is(
  (select (public.get_patient_dashboard() ->> 'upcoming_count')::int),
  1,
  'patient dashboard counts the upcoming booking'
);
select is(
  (select (public.get_patient_dashboard() ->> 'reviewable_count')::int),
  0,
  'completed and reviewed booking is not reviewable'
);
select ok(
  (select (public.get_patient_dashboard() ->> 'unread_count')::int) > 0,
  'patient has unread notifications'
);

select tests.as_user('20000000-0000-4000-8000-000000000010');
select is(
  (select (public.get_lab_dashboard('e0000000-0000-4000-8000-000000000001') ->> 'pending_count')::int),
  1,
  'lab dashboard reads the pending queue'
);
select is(
  jsonb_array_length((select public.get_lab_dashboard('e0000000-0000-4000-8000-000000000001') -> 'volume_30d')),
  30,
  'lab dashboard returns 30 real daily buckets'
);
select is(
  (select (public.get_lab_dashboard('e0000000-0000-4000-8000-000000000001') ->> 'stale_price_count')::int),
  0,
  'fresh price book has no stale offers'
);
select ok(
  (select (public.get_lab_dashboard('e0000000-0000-4000-8000-000000000001') ->> 'avg_response_hours')::numeric) >= 0,
  'response-time metric is numeric'
);

select tests.as_user('20000000-0000-4000-8000-000000000020');
select is(
  (select public.get_admin_dashboard() -> 'labs_by_status' ->> 'verified')::int,
  2,
  'admin dashboard counts labs by real status'
);
select is(
  (select (public.get_admin_dashboard() ->> 'open_complaints')::int),
  0,
  'resolved complaint is excluded from the open queue'
);
select is(
  (select (public.get_admin_dashboard() ->> 'verification_queue')::int),
  0,
  'verification queue depth is read from real rows'
);

select tests.as_user('20000000-0000-4000-8000-000000000001');
select ok(
  (select public.mark_all_notifications_read()) > 0,
  'mark-all-read reports the number of updated rows'
);
select is(
  (select (public.get_patient_dashboard() ->> 'unread_count')::int),
  0,
  'inbox unread count drops to zero'
);

-- -----------------------------------------------------------------------------
-- 12. M8 hardening: shared limiter and the last audit gaps
-- -----------------------------------------------------------------------------
-- Superuser can call the internal helpers directly; the JWT claims set by the
-- previous tests.as_user call remain in force, so auth.uid() is patient 1.
reset role;

select lives_ok(
  $sql$ select private.rate_limit('hardening.probe', 2, interval '1 hour') $sql$,
  'first rate-limit probe is allowed'
);
select lives_ok(
  $sql$ select private.rate_limit('hardening.probe', 2, interval '1 hour') $sql$,
  'second rate-limit probe is allowed'
);
select throws_ok(
  $sql$ select private.rate_limit('hardening.probe', 2, interval '1 hour') $sql$,
  'P0001',
  'RATE_LIMITED: hardening.probe',
  'third rate-limit probe is rejected'
);

select ok(
  exists (
    select 1 from private.rate_limit_counters
     where scope = 'review.submit'
       and subject = '20000000-0000-4000-8000-000000000001'
  ),
  'review submission passes through the shared limiter'
);
select ok(
  exists (
    select 1 from private.rate_limit_counters
     where scope = 'complaint.submit'
       and subject = '20000000-0000-4000-8000-000000000001'
  ),
  'complaint submission passes through the shared limiter'
);
select ok(
  exists (
    select 1 from public.audit_logs
     where action = 'role.grant'
       and entity_id = '20000000-0000-4000-8000-000000000001'
       and after ->> 'role' = 'patient'
  ),
  'the signup role grant is audited'
);

select tests.create_auth_user(
  '20000000-0000-4000-8000-000000000099',
  'erase-hardening@labscout.test'
);
select tests.as_user('20000000-0000-4000-8000-000000000099');
select lives_ok(
  'select public.delete_my_account()',
  'account erasure still succeeds'
);
select ok(
  exists (
    select 1 from public.audit_logs
     where action = 'account.erase'
       and entity_id = '20000000-0000-4000-8000-000000000099'
  ),
  'account erasure writes an audit row'
);

select * from finish();

rollback;
