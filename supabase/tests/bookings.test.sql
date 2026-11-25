-- =============================================================================
-- pgTAP: booking engine (M6 gate)
-- =============================================================================
-- Covers the signed-off gate:
--   * full happy path (create → confirm → complete) with frozen prices;
--   * illegal transition rejected, including a direct status UPDATE;
--   * a second confirm is rejected after the first wins the row lock;
--   * duplicate client_request_id returns one booking;
--   * manipulated client prices are ignored;
--   * home collection outside the radius is rejected, inside it is priced;
--   * pending booking expiry;
--   * patient cancellation after the configured cutoff is blocked;
--   * RLS allow/deny for patient, lab member, other patient and anon.
-- Concurrent sessions are represented by two sequential confirms: the row lock
-- and state matrix make the second fail with CONFLICT rather than overwrite.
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

create or replace function tests.as_user(p_id uuid)
returns void
language plpgsql
as $$
begin
  reset role;
  execute format('set local role %I', 'authenticated');
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', p_id::text,
      'role', 'authenticated',
      'aal', 'aal2'
    )::text,
    true
  );
end;
$$;

create or replace function tests.as_unauthenticated()
returns void
language plpgsql
as $$
begin
  reset role;
  execute format('set local role %I', 'authenticated');
  perform set_config(
    'request.jwt.claims',
    '{"role":"authenticated","aal":"aal2"}'::text,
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

create or replace function tests.as_postgres()
returns void
language plpgsql
as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '{"role":"postgres"}'::text, true);
end;
$$;

create or replace function tests.make_booking(
  p_patient uuid,
  p_request uuid,
  p_collection text default 'walk_in',
  p_slot text default '09:00',
  p_item_type text default 'test',
  p_item_id uuid default 'c0000000-0000-4000-8000-000000000002'::uuid,
  p_lat double precision default 22.7200,
  p_lng double precision default 75.8580,
  p_item_extra jsonb default '{}'::jsonb,
  p_extra jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
as $$
declare
  v_item jsonb := case
    when p_item_type = 'test' then jsonb_build_object(
      'item_type', 'test',
      'test_id', p_item_id,
      'quantity', 1
    )
    else jsonb_build_object(
      'item_type', 'package',
      'package_id', p_item_id,
      'quantity', 1
    )
  end;
  v_payload jsonb;
begin
  v_payload := jsonb_build_object(
    'laboratory_id', 'a0000000-0000-4000-8000-000000000001'::uuid,
    'client_request_id', p_request,
    'collection_type', p_collection,
    'scheduled_date', ((now() at time zone 'Asia/Kolkata')::date + 2)::text,
    'scheduled_slot', p_slot,
    'patient_name', 'Test Patient',
    'patient_phone', '+919876500123',
    'patient_email', 'patient@example.com',
    'items', jsonb_build_array(v_item || p_item_extra)
  ) || p_extra;

  if p_collection = 'home_collection' then
    v_payload := v_payload || jsonb_build_object(
      'address_line', '12 Test Street',
      'address_locality', 'Scheme 78',
      'address_city', 'Indore',
      'address_pincode', '452001',
      'address_latitude', p_lat,
      'address_longitude', p_lng
    );
  end if;

  return public.create_booking(v_payload);
end;
$$;

grant execute on function tests.create_auth_user(uuid, text, jsonb, boolean) to authenticated;
grant execute on function tests.as_user(uuid) to authenticated;
grant execute on function tests.as_unauthenticated() to authenticated;
grant execute on function tests.as_anon() to authenticated;
grant execute on function tests.as_postgres() to authenticated;
grant execute on function tests.make_booking(uuid, uuid, text, text, text, uuid, double precision, double precision, jsonb, jsonb) to authenticated;

select plan(49);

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
  '10000000-0000-4000-8000-000000000001',
  'patient@example.com',
  '{"full_name":"Ravi Patient","phone":"+919876500123","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '10000000-0000-4000-8000-000000000002',
  'other-patient@example.com',
  '{"full_name":"Other Patient","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '10000000-0000-4000-8000-000000000003',
  'unverified@example.com',
  '{"full_name":"Unverified Patient","consent_version":"2026-01"}'::jsonb,
  false
);
select tests.create_auth_user(
  '10000000-0000-4000-8000-000000000010',
  'owner@example.com',
  '{"full_name":"Lab Owner","phone":"+919876500010","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '10000000-0000-4000-8000-000000000011',
  'staff@example.com',
  '{"full_name":"Lab Staff","consent_version":"2026-01"}'::jsonb
);
select tests.create_auth_user(
  '10000000-0000-4000-8000-000000000012',
  'other-member@example.com',
  '{"full_name":"Other Lab Member","consent_version":"2026-01"}'::jsonb
);

insert into public.user_roles (user_id, role)
values
  ('10000000-0000-4000-8000-000000000010', 'lab_owner'),
  ('10000000-0000-4000-8000-000000000011', 'lab_staff'),
  ('10000000-0000-4000-8000-000000000012', 'lab_staff')
on conflict (user_id, role) do nothing;

insert into public.test_categories (id, name, description, sort_order)
values ('c0000000-0000-4000-8000-000000000001', 'Hematology', 'Booking test category', 10)
on conflict (id) do nothing;

insert into public.diagnostic_tests (
  id, category_id, name, short_name, aliases, sample_type, report_tat_hours
)
values (
  'c0000000-0000-4000-8000-000000000002',
  'c0000000-0000-4000-8000-000000000001',
  'Complete Blood Count (CBC)',
  'CBC',
  array['cbc', 'blood count'],
  'Blood',
  24
)
on conflict (id) do nothing;

insert into public.laboratories (
  id, slug, name, phone, email, status, created_by, verified_at,
  home_collection_available, home_collection_fee_paise,
  home_collection_radius_km, daily_home_collection_capacity
)
values
  (
    'a0000000-0000-4000-8000-000000000001',
    'booking-lab-a',
    'Booking Laboratory A',
    '9876500010',
    'lab-a@example.com',
    'verified',
    '10000000-0000-4000-8000-000000000010',
    now(),
    true,
    5000,
    5.00,
    2
  ),
  (
    'a0000000-0000-4000-8000-000000000002',
    'booking-lab-b',
    'Booking Laboratory B',
    '9876500011',
    'lab-b@example.com',
    'draft',
    '10000000-0000-4000-8000-000000000012',
    null,
    false,
    0,
    null,
    null
  )
on conflict (id) do nothing;

insert into public.laboratory_addresses (
  laboratory_id, line1, locality, city, pincode, latitude, longitude, is_primary
)
values
  (
    'a0000000-0000-4000-8000-000000000001',
    '1 Main Road', 'Scheme 78', 'Indore', '452001', 22.7196, 75.8577, true
  ),
  (
    'a0000000-0000-4000-8000-000000000002',
    '2 Side Road', 'Rau', 'Indore', '453331', 22.7000, 75.8500, true
  )
on conflict do nothing;

insert into public.lab_operating_hours (
  laboratory_id, day_of_week, opens_at, closes_at, is_closed
)
select
  'a0000000-0000-4000-8000-000000000001'::uuid,
  day,
  time '07:00',
  time '19:00',
  false
from generate_series(0, 6) as day
on conflict (laboratory_id, day_of_week) do nothing;

insert into public.laboratory_members (laboratory_id, user_id, role, is_active)
values
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000010', 'owner', true),
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000011', 'staff', true),
  ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000012', 'owner', true)
on conflict (laboratory_id, user_id) do nothing;

insert into public.laboratory_tests (
  id, laboratory_id, diagnostic_test_id, price_paise, is_available, home_collection_available
)
values (
  'd0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000001',
  'c0000000-0000-4000-8000-000000000002',
  19900,
  true,
  true
)
on conflict (id) do nothing;

insert into public.test_packages (
  id, laboratory_id, name, price_paise, is_active, home_collection_available
)
values (
  'e0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000001',
  'Booking Health Check',
  49900,
  true,
  true
)
on conflict (id) do nothing;

insert into public.package_tests (package_id, laboratory_id, diagnostic_test_id)
values (
  'e0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000001',
  'c0000000-0000-4000-8000-000000000002'
)
on conflict do nothing;

-- -----------------------------------------------------------------------------
-- 1. Full happy path
-- -----------------------------------------------------------------------------
select tests.as_user('10000000-0000-4000-8000-000000000001');

insert into ctx (key, id, n)
select
  'happy',
  (r ->> 'booking_id')::uuid,
  (r ->> 'total_paise')::integer
from (
  select tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000011'
  ) as r
) s;

select is(
  (select n from ctx where key = 'happy'),
  19900,
  'create_booking recomputes the test price in integer paise'
);

select is(
  (select status::text from public.bookings where id = (select id from ctx where key = 'happy')),
  'pending',
  'a new booking starts pending'
);

select is(
  (select unit_price_paise::int from public.booking_items
   where booking_id = (select id from ctx where key = 'happy')),
  19900,
  'booking item freezes the database price'
);

select is(
  (select count(*)::int from public.booking_status_history
   where booking_id = (select id from ctx where key = 'happy')),
  1,
  'creation appends one history row'
);

select is(
  (select count(*)::int from public.notifications
   where user_id = '10000000-0000-4000-8000-000000000001'
     and type = 'booking.created'
     and data ->> 'booking_id' = (select id from ctx where key = 'happy')::text),
  1,
  'creation notifies the patient'
);

select is(
  (select count(*)::int from public.notification_outbox o
   join public.notifications n on n.id = o.notification_id
   where n.type = 'booking.created'
     and n.data ->> 'booking_id' = (select id from ctx where key = 'happy')::text),
  3,
  'creation enqueues patient and both lab member emails in the outbox'
);

select tests.as_user('10000000-0000-4000-8000-000000000010');

select lives_ok(
  format(
    'select public.transition_booking(%L::uuid, ''confirmed''::public.booking_status)',
    (select id from ctx where key = 'happy')
  ),
  'lab owner confirms the booking'
);

select is(
  (select status::text from public.bookings where id = (select id from ctx where key = 'happy')),
  'confirmed',
  'confirmed status is persisted'
);

select is(
  (select count(*)::int from public.notifications
   where user_id = '10000000-0000-4000-8000-000000000001'
     and type = 'booking.confirmed'
     and data ->> 'booking_id' = (select id from ctx where key = 'happy')::text),
  1,
  'confirmation notifies the patient'
);

select lives_ok(
  format(
    'select public.transition_booking(%L::uuid, ''completed''::public.booking_status)',
    (select id from ctx where key = 'happy')
  ),
  'lab owner completes the booking'
);

select is(
  (select status::text from public.bookings where id = (select id from ctx where key = 'happy')),
  'completed',
  'full lifecycle reaches completed'
);

-- -----------------------------------------------------------------------------
-- 2. Illegal transition and direct status write
-- -----------------------------------------------------------------------------
select tests.as_user('10000000-0000-4000-8000-000000000001');

select throws_ok(
  format(
    'select public.transition_booking(%L::uuid, ''confirmed''::public.booking_status)',
    (select id from ctx where key = 'happy')
  ),
  'P0001',
  'CONFLICT',
  'a patient cannot confirm a completed booking'
);

select tests.as_postgres();

select throws_ok(
  format(
    'update public.bookings set status = ''pending'' where id = %L',
    (select id from ctx where key = 'happy')
  ),
  'P0001',
  'FORBIDDEN: booking status can only be changed through transition_booking()',
  'a direct status UPDATE bypassing the RPC is blocked by the trigger'
);

-- -----------------------------------------------------------------------------
-- 3. Duplicate submit
-- -----------------------------------------------------------------------------
select tests.as_user('10000000-0000-4000-8000-000000000001');

insert into ctx (key, id, n)
select
  'dup',
  (r ->> 'booking_id')::uuid,
  case when r ->> 'duplicate' = 'true' then 1 else 0 end
from (
  select tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000012'
  ) as r
) s;

select is(
  (select n from ctx where key = 'dup'),
  0,
  'first submit is not a duplicate'
);

select is(
  (select (tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000012'
  ) ->> 'duplicate'))::boolean,
  true,
  'retry with the same client_request_id is idempotent'
);

select is(
  (select count(*)::int from public.bookings
   where patient_id = '10000000-0000-4000-8000-000000000001'
     and client_request_id = 'd0000000-0000-4000-8000-000000000012'),
  1,
  'duplicate retry creates exactly one booking'
);

-- -----------------------------------------------------------------------------
-- 4. Manipulated price is ignored
-- -----------------------------------------------------------------------------
insert into ctx (key, id, n)
select
  'price',
  (r ->> 'booking_id')::uuid,
  (r ->> 'total_paise')::integer
from (
  select tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000013',
    p_item_extra => '{"price_paise":1,"unit_price_paise":1,"line_total_paise":1}'::jsonb,
    p_extra => '{"total_paise":1,"subtotal_paise":1}'::jsonb
  ) as r
) s;

select is(
  (select n from ctx where key = 'price'),
  19900,
  'client-submitted prices never affect the total'
);

select is(
  (select unit_price_paise::int from public.booking_items
   where booking_id = (select id from ctx where key = 'price')),
  19900,
  'snapshot keeps the authoritative price'
);

-- Package path verifies the second supported item type.
insert into ctx (key, id, n)
select
  'package',
  (r ->> 'booking_id')::uuid,
  (r ->> 'total_paise')::integer
from (
  select tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000014',
    p_item_type => 'package',
    p_item_id => 'e0000000-0000-4000-8000-000000000001'::uuid
  ) as r
) s;

select is(
  (select n from ctx where key = 'package'),
  49900,
  'package bookings use the database package price'
);

-- -----------------------------------------------------------------------------
-- 5. Home collection radius and fee
-- -----------------------------------------------------------------------------
select throws_ok(
  format(
    'select tests.make_booking(%L::uuid, %L::uuid, %L, %L, %L, %L::uuid, %s, %s)',
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000015',
    'home_collection',
    '09:00',
    'test',
    'c0000000-0000-4000-8000-000000000002',
    23.2500,
    77.4000
  ),
  'P0001',
  'VALIDATION_FAILED',
  'home collection outside the radius is rejected'
);

insert into ctx (key, id, n)
select
  'home',
  (r ->> 'booking_id')::uuid,
  (r ->> 'total_paise')::integer
from (
  select tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000016',
    p_collection => 'home_collection'
  ) as r
) s;

select is(
  (select n from ctx where key = 'home'),
  24900,
  'home collection adds the lab fee in paise'
);

select is(
  (select home_collection_fee_paise::int from public.bookings
   where id = (select id from ctx where key = 'home')),
  5000,
  'home collection fee is snapshotted separately'
);

-- -----------------------------------------------------------------------------
-- 6. Pending expiry
-- -----------------------------------------------------------------------------
insert into ctx (key, id, n)
select
  'expired',
  (r ->> 'booking_id')::uuid,
  0
from (
  select tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000017'
  ) as r
) s;

select tests.as_postgres();

select lives_ok(
  format(
    'update public.bookings set created_at = now() - interval ''26 hours'' where id = %L',
    (select id from ctx where key = 'expired')
  ),
  'age the pending booking past the 24 hour SLA'
);

select lives_ok(
  'select public.expire_stale_bookings()',
  'expiry sweep runs'
);

select is(
  (select status::text from public.bookings where id = (select id from ctx where key = 'expired')),
  'expired',
  'stale pending booking becomes expired'
);

select is(
  (select count(*)::int from public.notifications
   where type = 'booking.expired'
     and data ->> 'booking_id' = (select id from ctx where key = 'expired')::text),
  1,
  'expiry creates an in-app notification without email'
);

-- -----------------------------------------------------------------------------
-- 7. Cancellation cutoff
-- -----------------------------------------------------------------------------
select tests.as_postgres();

update public.app_settings
set value = jsonb_set(value, '{cutoff_hours}', '999'::jsonb)
where key = 'booking';

select tests.as_user('10000000-0000-4000-8000-000000000001');

insert into ctx (key, id, n)
select
  'cutoff',
  (r ->> 'booking_id')::uuid,
  0
from (
  select tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000018'
  ) as r
) s;

select tests.as_user('10000000-0000-4000-8000-000000000010');

select lives_ok(
  format(
    'select public.transition_booking(%L::uuid, ''confirmed''::public.booking_status)',
    (select id from ctx where key = 'cutoff')
  ),
  'lab confirms the booking used for the cutoff test'
);

select tests.as_user('10000000-0000-4000-8000-000000000001');

select throws_ok(
  format(
    'select public.transition_booking(%L::uuid, ''cancelled''::public.booking_status)',
    (select id from ctx where key = 'cutoff')
  ),
  'P0001',
  'CONFLICT',
  'patient cannot cancel after the configured cutoff'
);

-- Pending cancellation remains available to the patient.
select lives_ok(
  format(
    'select public.transition_booking(%L::uuid, ''cancelled''::public.booking_status)',
    (select id from ctx where key = 'dup')
  ),
  'patient can cancel a pending booking'
);

select is(
  (select status::text from public.bookings where id = (select id from ctx where key = 'dup')),
  'cancelled',
  'pending cancellation is persisted'
);

select tests.as_postgres();

update public.app_settings
set value = jsonb_set(value, '{cutoff_hours}', '4'::jsonb)
where key = 'booking';

-- -----------------------------------------------------------------------------
-- 8. Confirm race: first wins, second is rejected
-- -----------------------------------------------------------------------------
select tests.as_user('10000000-0000-4000-8000-000000000001');

insert into ctx (key, id, n)
select
  'race',
  (r ->> 'booking_id')::uuid,
  0
from (
  select tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000019'
  ) as r
) s;

select tests.as_user('10000000-0000-4000-8000-000000000010');

select lives_ok(
  format(
    'select public.transition_booking(%L::uuid, ''confirmed''::public.booking_status)',
    (select id from ctx where key = 'race')
  ),
  'first confirm wins the row lock'
);

select throws_ok(
  format(
    'select public.transition_booking(%L::uuid, ''confirmed''::public.booking_status)',
    (select id from ctx where key = 'race')
  ),
  'P0001',
  'CONFLICT',
  'second confirm is rejected instead of overwriting state'
);

select is(
  (select count(*)::int from public.booking_status_history
   where booking_id = (select id from ctx where key = 'race')
     and to_status = 'confirmed'),
  1,
  'only one confirmation is recorded'
);

-- -----------------------------------------------------------------------------
-- 9. Rejection reason and daily home capacity
-- -----------------------------------------------------------------------------
select tests.as_user('10000000-0000-4000-8000-000000000001');

insert into ctx (key, id, n)
select
  'reject',
  (r ->> 'booking_id')::uuid,
  0
from (
  select tests.make_booking(
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000020'
  ) as r
) s;

select tests.as_user('10000000-0000-4000-8000-000000000010');

select throws_ok(
  format(
    'select public.transition_booking(%L::uuid, ''rejected''::public.booking_status, ''short'')',
    (select id from ctx where key = 'reject')
  ),
  'P0001',
  'VALIDATION_FAILED',
  'rejection requires a substantive reason'
);

select lives_ok(
  format(
    'select public.transition_booking(%L::uuid, ''rejected''::public.booking_status, %L)',
    (select id from ctx where key = 'reject'),
    'Lab is closed for calibration on that date.'
  ),
  'rejection with a reason succeeds'
);

select is(
  (select status::text from public.bookings where id = (select id from ctx where key = 'reject')),
  'rejected',
  'rejected status is persisted'
);

select tests.as_postgres();

-- One earlier home booking is still pending on this date, so capacity 2 leaves
-- exactly one seat for the first new request.
update public.laboratories
set daily_home_collection_capacity = 2
where id = 'a0000000-0000-4000-8000-000000000001';

select tests.as_user('10000000-0000-4000-8000-000000000001');

select lives_ok(
  format(
    'select tests.make_booking(%L::uuid, %L::uuid, %L)',
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000021',
    'home_collection'
  ),
  'first home booking takes the only seat'
);

select throws_ok(
  format(
    'select tests.make_booking(%L::uuid, %L::uuid, %L)',
    '10000000-0000-4000-8000-000000000001',
    'd0000000-0000-4000-8000-000000000022',
    'home_collection'
  ),
  'P0001',
  'CONFLICT',
  'second home booking on the same date is rejected'
);

-- -----------------------------------------------------------------------------
-- 10. RLS allow and deny
-- -----------------------------------------------------------------------------
select tests.as_user('10000000-0000-4000-8000-000000000001');

select is(
  (select count(*)::int from public.bookings where id = (select id from ctx where key = 'happy')),
  1,
  'patient can read their own booking'
);

select is(
  (select count(*)::int from public.booking_items
   where booking_id = (select id from ctx where key = 'happy')),
  1,
  'patient can read their own booking items'
);

select tests.as_user('10000000-0000-4000-8000-000000000002');

select is(
  (select count(*)::int from public.bookings where id = (select id from ctx where key = 'happy')),
  0,
  'another patient cannot read the booking'
);

select is(
  (select count(*)::int from public.booking_items
   where booking_id = (select id from ctx where key = 'happy')),
  0,
  'another patient cannot read the booking items'
);

select tests.as_user('10000000-0000-4000-8000-000000000010');

select is(
  (select count(*)::int from public.bookings where id = (select id from ctx where key = 'happy')),
  1,
  'lab owner can read their lab booking'
);

select is(
  (select count(*)::int from public.booking_status_history
   where booking_id = (select id from ctx where key = 'happy')),
  3,
  'lab owner can read the booking timeline'
);

select tests.as_user('10000000-0000-4000-8000-000000000012');

select is(
  (select count(*)::int from public.bookings where id = (select id from ctx where key = 'happy')),
  0,
  'member of another lab cannot read the booking'
);

select tests.as_anon();

select throws_ok(
  format(
    'select count(*) from public.bookings where id = %L',
    (select id from ctx where key = 'happy')
  ),
  '42501',
  'anonymous users have no booking table grant'
);

select throws_ok(
  'select count(*) from public.notification_outbox',
  '42501',
  'client roles cannot read the notification outbox'
);

-- -----------------------------------------------------------------------------
-- 11. Authentication gates
-- -----------------------------------------------------------------------------
select tests.as_unauthenticated();

select throws_ok(
  'select public.create_booking(''{}''::jsonb)',
  'P0001',
  'AUTH_REQUIRED',
  'create_booking requires a session'
);

select tests.as_user('10000000-0000-4000-8000-000000000003');

select throws_ok(
  'select public.create_booking(''{}''::jsonb)',
  'P0001',
  'EMAIL_UNVERIFIED',
  'create_booking requires a verified email'
);

select tests.as_postgres();

select * from finish();

rollback;
