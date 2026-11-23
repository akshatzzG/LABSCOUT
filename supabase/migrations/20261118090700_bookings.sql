-- =============================================================================
-- 20261118090700_bookings — booking engine, state machine and notifications
-- =============================================================================
-- Design notes (DATABASE_SCHEMA.md §4.10–4.12, §5–6, ADR-003/005/010):
--   * Booking writes never go through PostgREST INSERT/UPDATE. Clients call
--     SECURITY DEFINER RPCs; RLS only grants SELECT.
--   * Prices are recomputed from the database on every create. Client-sent
--     amounts are never read, so a manipulated payload cannot change the total.
--   * A booking item is an immutable snapshot. The state machine is encoded in
--     one function; a trigger rejects any direct status write that did not come
--     from that function.
--   * Notifications and the outbox are created in this migration, ahead of the
--     original M7 plan, because the status transition trigger must enqueue in
--     the same transaction. Reviews and complaints remain in M7.
--   * All times are stored as timestamptz. Date/slot semantics use Asia/Kolkata.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Platform settings used by the booking rules
-- -----------------------------------------------------------------------------
create table public.app_settings (
  key        text primary key,
  value      jsonb not null,
  is_public  boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value, is_public)
values ('booking', '{"sla_hours":24,"cutoff_hours":4}'::jsonb, true)
on conflict (key) do nothing;

alter table public.app_settings enable row level security;

create policy app_settings_public_read on public.app_settings
  for select to anon, authenticated
  using (is_public);

create policy app_settings_admin_write on public.app_settings
  for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

revoke all on table public.app_settings from anon, authenticated;
grant select on table public.app_settings to anon, authenticated;
grant insert, update on table public.app_settings to authenticated;

comment on table public.app_settings is
  'Platform configuration. Public keys are anonymously readable; writes are admin-only via RLS.';

-- -----------------------------------------------------------------------------
-- Notification inbox and transactional email outbox (ADR-010)
-- -----------------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  type       text not null check (char_length(type) between 3 and 80),
  title      text not null check (char_length(title) between 1 and 200),
  body       text not null check (char_length(body) between 1 and 2000),
  data       jsonb not null default '{}'::jsonb,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.notification_outbox (
  id              bigint generated always as identity primary key,
  notification_id uuid references public.notifications (id) on delete cascade,
  channel         public.notification_channel not null,
  recipient       extensions.citext not null,
  subject         text,
  payload         jsonb not null default '{}'::jsonb,
  status          public.outbox_status not null default 'pending',
  attempts        smallint not null default 0,
  last_error      text,
  scheduled_at    timestamptz not null default now(),
  sent_at         timestamptz,
  created_at      timestamptz not null default now()
);

create index outbox_pending_idx
  on public.notification_outbox (scheduled_at)
  where status in ('pending', 'failed');

alter table public.notifications enable row level security;
alter table public.notification_outbox enable row level security;

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Deliberately no policy on notification_outbox: only the service role drains it.
revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;

revoke all on table public.notification_outbox from anon, authenticated;

comment on table public.notifications is
  'Patient/lab in-app inbox. Realtime filter is user_id=eq.{uid}; RLS remains the authority.';
comment on table public.notification_outbox is
  'Transactional email queue. Service role only; never exposed to client roles.';

-- Service-role-only outbox operations. PostgREST cannot do `for update skip
-- locked`, so the drain function claims a batch through an RPC and then sends
-- outside the database transaction.
create or replace function private.claim_outbox(p_limit integer default 20)
returns table (
  id bigint,
  recipient text,
  subject text,
  body text,
  notification_type text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
begin
  return query
  with claimed as (
    select o.id, o.notification_id
    from public.notification_outbox o
    where o.status in ('pending', 'failed')
      and o.scheduled_at <= now()
    order by o.scheduled_at, o.id
    for update skip locked
    limit v_limit
  )
  update public.notification_outbox o
  set status = 'processing',
      attempts = o.attempts + 1
  from claimed c
  join public.notifications n on n.id = c.notification_id
  where o.id = c.id
  returning
    o.id,
    o.recipient::text,
    o.subject,
    n.body,
    n.type;
end;
$$;

create or replace function private.mark_outbox_sent(
  p_id bigint,
  p_provider_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notification_outbox o
  set status = 'sent',
      sent_at = now(),
      last_error = null,
      payload = case
        when p_provider_id is null then o.payload
        else o.payload || jsonb_build_object('provider_id', p_provider_id)
      end
  where o.id = p_id and o.status = 'processing';
end;
$$;

create or replace function private.mark_outbox_failed(p_id bigint, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notification_outbox o
  set status = case when o.attempts >= 5 then 'dead' else 'failed' end,
      last_error = left(coalesce(p_error, 'delivery failed'), 1000),
      scheduled_at = now() + make_interval(mins => least(o.attempts * 5, 60))
  where o.id = p_id and o.status = 'processing';
end;
$$;

-- Public-schema wrappers exist only because PostgREST exposes the public schema.
-- Client roles have no EXECUTE grant; the drain Edge Function authenticates with
-- the service-role key and is the only caller.
create or replace function public.claim_notification_outbox(p_limit integer default 20)
returns table (
  id bigint,
  recipient text,
  subject text,
  body text,
  notification_type text
)
language sql
security definer
set search_path = ''
as $$
  select * from private.claim_outbox(p_limit);
$$;

create or replace function public.mark_notification_outbox_sent(
  p_id bigint,
  p_provider_id text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.mark_outbox_sent(p_id, p_provider_id);
$$;

create or replace function public.mark_notification_outbox_failed(p_id bigint, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.mark_outbox_failed(p_id, p_error);
$$;

-- -----------------------------------------------------------------------------
-- Booking records
-- -----------------------------------------------------------------------------
create sequence public.booking_number_seq as bigint increment by 1 no cycle;

create table public.bookings (
  id                uuid primary key default gen_random_uuid(),
  booking_number    text not null unique,
  patient_id        uuid not null references public.profiles (id) on delete restrict,
  laboratory_id     uuid not null references public.laboratories (id) on delete restrict,
  status            public.booking_status not null default 'pending',
  collection_type   public.collection_type not null,

  scheduled_date    date not null,
  scheduled_slot    text not null check (
    scheduled_slot ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ),

  patient_name      text not null check (char_length(patient_name) between 2 and 120),
  patient_phone     text not null check (patient_phone ~ '^\+?[0-9]{10,15}$'),
  patient_email     extensions.citext,

  address_line      text,
  address_locality  text,
  address_city      text,
  address_pincode   text check (address_pincode ~ '^[1-9][0-9]{5}$'),
  address_latitude  double precision check (
    address_latitude is null or address_latitude between -90 and 90
  ),
  address_longitude double precision check (
    address_longitude is null or address_longitude between -180 and 180
  ),

  notes             text check (notes is null or char_length(notes) <= 1000),

  subtotal_paise            bigint not null check (subtotal_paise >= 0),
  discount_paise            bigint not null default 0 check (discount_paise >= 0),
  home_collection_fee_paise bigint not null default 0 check (home_collection_fee_paise >= 0),
  total_paise               bigint not null check (total_paise >= 0),

  payment_mode   text not null default 'pay_at_lab' check (payment_mode in ('pay_at_lab')),
  payment_status public.payment_status not null default 'unpaid',

  client_request_id  uuid not null,
  cancellation_reason text check (
    cancellation_reason is null or char_length(cancellation_reason) <= 1000
  ),
  cancelled_by       uuid references public.profiles (id) on delete set null,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  confirmed_at timestamptz,
  completed_at timestamptz,
  closed_at    timestamptz,

  unique (patient_id, client_request_id),
  constraint home_collection_requires_address check (
    collection_type <> 'home_collection'
    or (
      address_line is not null
      and address_locality is not null
      and address_pincode is not null
      and address_latitude is not null
      and address_longitude is not null
    )
  ),
  constraint total_math check (
    total_paise = subtotal_paise - discount_paise + home_collection_fee_paise
  ),
  constraint cancelled_needs_reason check (
    status <> 'cancelled'
    or (cancellation_reason is not null and cancelled_by is not null)
  )
);

create index bookings_patient_idx on public.bookings (patient_id, created_at desc);
create index bookings_lab_status_idx on public.bookings (laboratory_id, status, scheduled_date);
create index bookings_open_idx on public.bookings (laboratory_id, created_at)
  where status in ('pending', 'confirmed');
create index bookings_expiry_idx on public.bookings (created_at) where status = 'pending';

comment on table public.bookings is
  'Patient booking with a frozen price snapshot. Status is writable only through transition_booking().';

create table public.booking_items (
  id                 uuid primary key default gen_random_uuid(),
  booking_id         uuid not null references public.bookings (id) on delete cascade,
  item_type          public.item_type not null,
  diagnostic_test_id uuid references public.diagnostic_tests (id) on delete set null,
  package_id         uuid references public.test_packages (id) on delete set null,
  name_snapshot      text not null check (char_length(name_snapshot) between 2 and 200),
  unit_price_paise   bigint not null check (unit_price_paise > 0),
  quantity           smallint not null default 1 check (quantity between 1 and 10),
  line_total_paise   bigint not null check (line_total_paise = unit_price_paise * quantity),
  constraint item_reference_matches_type check (
    (item_type = 'test' and diagnostic_test_id is not null and package_id is null)
    or (item_type = 'package' and package_id is not null and diagnostic_test_id is null)
  )
);

create index booking_items_booking_idx on public.booking_items (booking_id);
create index booking_items_test_idx on public.booking_items (diagnostic_test_id);

comment on table public.booking_items is
  'Write-once price snapshot. No UPDATE/DELETE grant exists for client roles.';

create table public.booking_status_history (
  id          bigint generated always as identity primary key,
  booking_id  uuid not null references public.bookings (id) on delete cascade,
  from_status public.booking_status,
  to_status   public.booking_status not null,
  actor_id    uuid references public.profiles (id) on delete set null,
  actor_kind  text not null check (
    actor_kind in ('patient', 'lab_member', 'admin', 'system')
  ),
  reason      text check (reason is null or char_length(reason) <= 1000),
  created_at  timestamptz not null default now()
);

create index booking_history_booking_idx
  on public.booking_status_history (booking_id, created_at);

comment on table public.booking_status_history is
  'Append-only audit of every state change; also the trigger source for notifications.';

-- -----------------------------------------------------------------------------
-- Internal helpers
-- -----------------------------------------------------------------------------
create or replace function private.parse_smallint(p_value text, p_field text)
returns smallint
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_value is null then
    return null;
  end if;
  return p_value::smallint;
exception
  when others then
    raise exception 'VALIDATION_FAILED: % must be a whole number', p_field;
end;
$$;

create or replace function private.parse_double(p_value text, p_field text)
returns double precision
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_value is null then
    return null;
  end if;
  return p_value::double precision;
exception
  when others then
    raise exception 'VALIDATION_FAILED: % must be a number', p_field;
end;
$$;

create or replace function private.booking_config()
returns table (sla_hours integer, cutoff_hours integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(
      (select (value ->> 'sla_hours')::integer from public.app_settings where key = 'booking'),
      24
    ) as sla_hours,
    coalesce(
      (select (value ->> 'cutoff_hours')::integer from public.app_settings where key = 'booking'),
      4
    ) as cutoff_hours;
$$;

create or replace function private.booking_slot_start(p_date date, p_slot text)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (p_date + p_slot::time) at time zone 'Asia/Kolkata';
$$;

create or replace function private.booking_distance_km(
  p_lat1 double precision,
  p_lng1 double precision,
  p_lat2 double precision,
  p_lng2 double precision
)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 2 * 6371.0 * asin(
    least(
      1.0,
      sqrt(
        power(sin(radians(p_lat2 - p_lat1) / 2.0), 2)
        + cos(radians(p_lat1)) * cos(radians(p_lat2))
          * power(sin(radians(p_lng2 - p_lng1) / 2.0), 2)
      )
    )
  );
$$;

-- 0 = Sunday, matching lab_operating_hours.day_of_week and Postgres extract(dow).
create or replace function private.is_booking_slot_valid(
  p_lab uuid,
  p_date date,
  p_slot text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_open        time;
  v_close       time;
  v_closed      boolean;
  v_slot        time := p_slot::time;
begin
  if right(p_slot, 2) <> '00' then
    return false;
  end if;

  select h.opens_at, h.closes_at, h.is_closed
    into v_open, v_close, v_closed
  from public.lab_operating_hours h
  where h.laboratory_id = p_lab
    and h.day_of_week = extract(dow from p_date)::smallint;

  if not found or coalesce(v_closed, false) then
    return false;
  end if;

  return v_slot >= v_open and (v_slot + interval '1 hour') <= v_close;
end;
$$;

-- -----------------------------------------------------------------------------
-- Notification enqueueing (ADR-010)
-- -----------------------------------------------------------------------------
create or replace function private.queue_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_data jsonb,
  p_send_email boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_notification_id uuid;
  v_email extensions.citext;
begin
  insert into public.notifications (user_id, type, title, body, data)
  values (p_user_id, p_type, p_title, p_body, coalesce(p_data, '{}'::jsonb))
  returning id into v_notification_id;

  if p_send_email then
    select p.email into v_email
    from public.profiles p
    where p.id = p_user_id and p.deleted_at is null;

    if v_email is not null then
      insert into public.notification_outbox (
        notification_id, channel, recipient, subject, payload
      )
      values (
        v_notification_id,
        'email',
        v_email,
        p_title,
        jsonb_build_object(
          'notification_id', v_notification_id,
          'type', p_type
        )
      );
    end if;
  end if;
end;
$$;

create or replace function private.enqueue_booking_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking  public.bookings%rowtype;
  v_lab_name text;
  v_data     jsonb;
  v_when     text;
  v_reason   text;
  v_member   uuid;
begin
  select * into v_booking from public.bookings where id = new.booking_id;
  select l.name into v_lab_name from public.laboratories l where l.id = v_booking.laboratory_id;

  v_data := jsonb_build_object(
    'booking_id', v_booking.id,
    'laboratory_id', v_booking.laboratory_id
  );
  v_when := to_char(v_booking.scheduled_date, 'DD Mon YYYY') || ' ' || v_booking.scheduled_slot;
  v_reason := trim(coalesce(new.reason, ''));

  if new.from_status is null and new.to_status = 'pending' then
    perform private.queue_notification(
      v_booking.patient_id,
      'booking.created',
      'Booking request received',
      'Your request ' || v_booking.booking_number || ' with ' || v_lab_name || ' is awaiting confirmation.',
      v_data
    );

    for v_member in
      select distinct m.user_id
      from public.laboratory_members m
      join public.profiles p on p.id = m.user_id
      where m.laboratory_id = v_booking.laboratory_id
        and m.is_active
        and p.deleted_at is null
    loop
      perform private.queue_notification(
        v_member,
        'booking.created',
        'New booking request',
        'Booking ' || v_booking.booking_number || ' is waiting for confirmation.',
        v_data
      );
    end loop;

  elsif new.to_status = 'confirmed' then
    perform private.queue_notification(
      v_booking.patient_id,
      'booking.confirmed',
      'Booking confirmed',
      'Booking ' || v_booking.booking_number || ' with ' || v_lab_name || ' is confirmed for ' || v_when || '.',
      v_data
    );

  elsif new.to_status = 'rejected' then
    perform private.queue_notification(
      v_booking.patient_id,
      'booking.rejected',
      'Booking rejected',
      'Booking ' || v_booking.booking_number || ' was rejected. Reason: ' || v_reason,
      v_data
    );

  elsif new.to_status = 'cancelled' and new.actor_kind = 'patient' then
    for v_member in
      select distinct m.user_id
      from public.laboratory_members m
      join public.profiles p on p.id = m.user_id
      where m.laboratory_id = v_booking.laboratory_id
        and m.is_active
        and p.deleted_at is null
    loop
      perform private.queue_notification(
        v_member,
        'booking.cancelled',
        'Booking cancelled by patient',
        'Booking ' || v_booking.booking_number || ' was cancelled by the patient.',
        v_data
      );
    end loop;

  elsif new.to_status = 'cancelled' then
    perform private.queue_notification(
      v_booking.patient_id,
      'booking.cancelled',
      'Booking cancelled',
      'Booking ' || v_booking.booking_number || ' was cancelled. Reason: ' || v_reason,
      v_data
    );

  elsif new.to_status = 'completed' then
    perform private.queue_notification(
      v_booking.patient_id,
      'booking.completed',
      'Booking completed',
      'Booking ' || v_booking.booking_number || ' with ' || v_lab_name || ' is complete.',
      v_data
    );

  elsif new.to_status = 'expired' then
    perform private.queue_notification(
      v_booking.patient_id,
      'booking.expired',
      'Booking request expired',
      'Booking ' || v_booking.booking_number || ' was not confirmed in time. Please try another laboratory.',
      v_data,
      false
    );

  elsif new.to_status = 'no_show' then
    perform private.queue_notification(
      v_booking.patient_id,
      'booking.no_show',
      'Booking marked as no-show',
      'Booking ' || v_booking.booking_number || ' was marked as a no-show by the laboratory.',
      v_data,
      false
    );
  end if;

  return new;
end;
$$;

create trigger booking_status_enqueue_notification
  after insert on public.booking_status_history
  for each row execute function private.enqueue_booking_notification();

-- -----------------------------------------------------------------------------
-- Status guard: direct UPDATE is impossible without the transition flag
-- -----------------------------------------------------------------------------
create or replace function private.guard_booking_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and coalesce(current_setting('labscout.transition', true), '') <> '1' then
    raise exception 'FORBIDDEN: booking status can only be changed through transition_booking()';
  end if;
  return new;
end;
$$;

create trigger bookings_guard_status
  before update of status on public.bookings
  for each row execute function private.guard_booking_status();

create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- State machine
-- -----------------------------------------------------------------------------
create or replace function private.transition_booking_locked(
  p_booking_id uuid,
  p_next public.booking_status,
  p_reason text default null,
  p_system boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking     public.bookings%rowtype;
  v_uid         uuid := auth.uid();
  v_actor_kind  text;
  v_actor_id    uuid;
  v_lab_role    public.lab_member_role;
  v_sla_hours   integer;
  v_cutoff_hours integer;
  v_slot_start  timestamptz;
  v_lab_status  public.laboratory_status;
  v_suspended   timestamptz;
  v_archived    timestamptz;
  v_before      jsonb;
  v_now         timestamptz := now();
  v_reason      text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'NOT_FOUND: booking does not exist';
  end if;

  if v_reason is not null and char_length(v_reason) > 1000 then
    raise exception 'VALIDATION_FAILED: reason is too long';
  end if;

  if p_system then
    v_actor_kind := 'system';
    v_actor_id := null;
  else
    if v_uid is null then
      raise exception 'AUTH_REQUIRED';
    end if;
    if not private.is_email_verified() then
      raise exception 'EMAIL_UNVERIFIED';
    end if;

    if v_booking.patient_id = v_uid then
      v_actor_kind := 'patient';
      v_actor_id := v_uid;
    else
      select m.role into v_lab_role
      from public.laboratory_members m
      where m.laboratory_id = v_booking.laboratory_id
        and m.user_id = v_uid
        and m.is_active;

      if found then
        v_actor_kind := 'lab_member';
        v_actor_id := v_uid;
      elsif private.is_admin() then
        v_actor_kind := 'admin';
        v_actor_id := v_uid;
      else
        raise exception 'FORBIDDEN';
      end if;
    end if;
  end if;

  select sla_hours, cutoff_hours into v_sla_hours, v_cutoff_hours
  from private.booking_config();
  v_slot_start := private.booking_slot_start(v_booking.scheduled_date, v_booking.scheduled_slot);

  if p_next = v_booking.status then
    raise exception 'CONFLICT: booking is already %', p_next;
  end if;

  if v_booking.status = 'pending' and p_next = 'confirmed' then
    if v_actor_kind <> 'lab_member' then
      raise exception 'CONFLICT: only the laboratory can confirm this booking';
    end if;

    select l.status, l.suspended_at, l.archived_at
      into v_lab_status, v_suspended, v_archived
    from public.laboratories l where l.id = v_booking.laboratory_id;

    if v_lab_status <> 'verified' or v_suspended is not null or v_archived is not null then
      raise exception 'CONFLICT: laboratory cannot accept bookings';
    end if;

  elsif v_booking.status = 'pending' and p_next = 'rejected' then
    if v_actor_kind <> 'lab_member' then
      raise exception 'CONFLICT: only the laboratory can reject this booking';
    end if;
    if v_reason is null or char_length(v_reason) < 10 then
      raise exception 'VALIDATION_FAILED: rejection reason must be at least 10 characters';
    end if;

  elsif v_booking.status = 'pending' and p_next = 'cancelled' then
    if v_actor_kind <> 'patient' then
      raise exception 'CONFLICT: only the patient can cancel a pending booking';
    end if;

  elsif v_booking.status = 'pending' and p_next = 'expired' then
    if not p_system then
      raise exception 'CONFLICT: only the system can expire a booking';
    end if;
    if v_now <= v_booking.created_at + make_interval(hours => v_sla_hours) then
      raise exception 'CONFLICT: booking has not reached its expiry time';
    end if;

  elsif v_booking.status = 'confirmed' and p_next = 'completed' then
    if v_actor_kind <> 'lab_member' then
      raise exception 'CONFLICT: only the laboratory can complete this booking';
    end if;

  elsif v_booking.status = 'confirmed' and p_next = 'cancelled' then
    if v_actor_kind = 'patient' then
      if v_now >= v_slot_start - make_interval(hours => v_cutoff_hours) then
        raise exception 'CONFLICT: the cancellation window has closed';
      end if;
    elsif v_actor_kind = 'lab_member' then
      if v_lab_role not in ('owner', 'manager') then
        raise exception 'CONFLICT: only an owner or manager can cancel a confirmed booking';
      end if;
      if v_reason is null or char_length(v_reason) < 10 then
        raise exception 'VALIDATION_FAILED: cancellation reason must be at least 10 characters';
      end if;
    else
      raise exception 'CONFLICT: this actor cannot cancel a confirmed booking';
    end if;

  elsif v_booking.status = 'confirmed' and p_next = 'no_show' then
    if v_actor_kind <> 'lab_member' then
      raise exception 'CONFLICT: only the laboratory can mark a no-show';
    end if;
    if v_now < v_slot_start then
      raise exception 'CONFLICT: a no-show cannot be recorded before the scheduled slot';
    end if;

  else
    raise exception 'CONFLICT: transition from % to % is not allowed', v_booking.status, p_next;
  end if;

  v_before := jsonb_build_object('status', v_booking.status);

  perform set_config('labscout.transition', '1', true);
  update public.bookings b
  set status = p_next,
      confirmed_at = case when p_next = 'confirmed' then v_now else b.confirmed_at end,
      completed_at = case when p_next = 'completed' then v_now else b.completed_at end,
      closed_at = case
        when p_next in ('rejected', 'cancelled', 'no_show', 'expired', 'completed') then v_now
        else b.closed_at
      end,
      cancellation_reason = case when p_next = 'cancelled' then v_reason else b.cancellation_reason end,
      cancelled_by = case when p_next = 'cancelled' then v_actor_id else b.cancelled_by end
  where b.id = p_booking_id;
  perform set_config('labscout.transition', '', true);

  insert into public.booking_status_history (
    booking_id, from_status, to_status, actor_id, actor_kind, reason
  )
  values (
    p_booking_id, v_booking.status, p_next, v_actor_id, v_actor_kind, v_reason
  );

  if p_system then
    insert into public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, before, after
    )
    values (
      null, null, 'booking.status_changed', 'booking', p_booking_id,
      v_before,
      jsonb_build_object('status', p_next, 'reason', v_reason, 'actor_kind', 'system')
    );
  else
    perform private.write_audit(
      'booking.status_changed',
      'booking',
      p_booking_id,
      v_before,
      jsonb_build_object('status', p_next, 'actor_kind', v_actor_kind)
    );
  end if;

  return jsonb_build_object(
    'booking_id', p_booking_id,
    'booking_number', v_booking.booking_number,
    'status', p_next,
    'actor_kind', v_actor_kind
  );
end;
$$;

create or replace function public.transition_booking(
  p_booking_id uuid,
  p_next public.booking_status,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.transition_booking_locked(p_booking_id, p_next, p_reason, false);
end;
$$;

create or replace function public.expire_stale_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sla_hours integer;
  v_booking_id uuid;
  v_count integer := 0;
begin
  select sla_hours into v_sla_hours from private.booking_config();

  for v_booking_id in
    select b.id
    from public.bookings b
    where b.status = 'pending'
      and b.created_at < now() - make_interval(hours => v_sla_hours)
    order by b.created_at
  loop
    perform private.transition_booking_locked(v_booking_id, 'expired', null, true);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Booking creation
-- -----------------------------------------------------------------------------
create or replace function public.create_booking(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_patient_id       uuid := auth.uid();
  v_lab_id           uuid;
  v_client_request_id uuid;
  v_collection_text  text;
  v_collection       public.collection_type;
  v_date             date;
  v_slot             text;
  v_today            date;
  v_slot_start       timestamptz;
  v_lab              public.laboratories%rowtype;
  v_lab_address      public.laboratory_addresses%rowtype;
  v_item             jsonb;
  v_item_type_text   text;
  v_item_type        public.item_type;
  v_test_id          uuid;
  v_package_id       uuid;
  v_quantity         smallint;
  v_unit_price       bigint;
  v_item_name        text;
  v_home_collection_ok boolean;
  v_subtotal         bigint := 0;
  v_fee              bigint := 0;
  v_total            bigint;
  v_patient_name     text;
  v_patient_phone    text;
  v_patient_email    extensions.citext;
  v_address_line     text;
  v_address_locality text;
  v_address_city     text;
  v_address_pincode  text;
  v_lat              double precision;
  v_lng              double precision;
  v_notes            text;
  v_distance         double precision;
  v_booking_id       uuid;
  v_booking_number   text;
begin
  perform private.require_verified_email();

  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'VALIDATION_FAILED: booking payload must be an object';
  end if;

  v_lab_id := private.try_uuid(p_payload ->> 'laboratory_id');
  v_client_request_id := private.try_uuid(p_payload ->> 'client_request_id');
  if v_lab_id is null or v_client_request_id is null then
    raise exception 'VALIDATION_FAILED: laboratory_id and client_request_id must be UUIDs';
  end if;

  v_collection_text := p_payload ->> 'collection_type';
  if v_collection_text not in ('walk_in', 'home_collection') then
    raise exception 'VALIDATION_FAILED: collection_type must be walk_in or home_collection';
  end if;
  v_collection := v_collection_text::public.collection_type;

  begin
    v_date := (p_payload ->> 'scheduled_date')::date;
  exception
    when others then
      raise exception 'VALIDATION_FAILED: scheduled_date must be YYYY-MM-DD';
  end;

  v_slot := p_payload ->> 'scheduled_slot';
  if v_slot is null or v_slot !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'VALIDATION_FAILED: scheduled_slot must be HH:MM';
  end if;

  v_patient_name := nullif(btrim(coalesce(p_payload ->> 'patient_name', '')), '');
  v_patient_phone := nullif(btrim(coalesce(p_payload ->> 'patient_phone', '')), '');
  if v_patient_name is null or char_length(v_patient_name) not between 2 and 120 then
    raise exception 'VALIDATION_FAILED: patient_name is required';
  end if;
  if v_patient_phone is null or v_patient_phone !~ '^\+?[0-9]{10,15}$' then
    raise exception 'VALIDATION_FAILED: patient_phone is invalid';
  end if;

  v_patient_email := nullif(btrim(coalesce(p_payload ->> 'patient_email', '')), '')::extensions.citext;
  if v_patient_email is not null
     and v_patient_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'VALIDATION_FAILED: patient_email is invalid';
  end if;
  if v_patient_email is null then
    select p.email into v_patient_email from public.profiles p where p.id = v_patient_id;
  end if;

  v_address_line := nullif(btrim(coalesce(p_payload ->> 'address_line', '')), '');
  v_address_locality := nullif(btrim(coalesce(p_payload ->> 'address_locality', '')), '');
  v_address_city := nullif(btrim(coalesce(p_payload ->> 'address_city', '')), '');
  if v_address_city is null then
    v_address_city := 'Indore';
  end if;
  v_address_pincode := nullif(btrim(coalesce(p_payload ->> 'address_pincode', '')), '');
  v_lat := private.parse_double(p_payload ->> 'address_latitude', 'address_latitude');
  v_lng := private.parse_double(p_payload ->> 'address_longitude', 'address_longitude');
  v_notes := nullif(btrim(coalesce(p_payload ->> 'notes', '')), '');

  if v_notes is not null and char_length(v_notes) > 1000 then
    raise exception 'VALIDATION_FAILED: notes are too long';
  end if;
  if v_collection = 'home_collection' then
    if v_address_line is null or v_address_locality is null or v_address_pincode is null
       or v_lat is null or v_lng is null then
      raise exception 'VALIDATION_FAILED: home collection needs a full address and coordinates';
    end if;
    if v_address_pincode !~ '^[1-9][0-9]{5}$' then
      raise exception 'VALIDATION_FAILED: address_pincode is invalid';
    end if;
    if v_lat not between -90 and 90 or v_lng not between -180 and 180 then
      raise exception 'VALIDATION_FAILED: address coordinates are invalid';
    end if;
  end if;

  if jsonb_typeof(p_payload -> 'items') <> 'array'
     or jsonb_array_length(p_payload -> 'items') = 0
     or jsonb_array_length(p_payload -> 'items') > 50 then
    raise exception 'VALIDATION_FAILED: items must contain between 1 and 50 entries';
  end if;

  -- Serialise creates per patient. The unique constraint is the final guard;
  -- the advisory lock also makes the hourly rate limit race-free.
  perform pg_advisory_xact_lock(hashtextextended('booking-patient:' || v_patient_id::text, 0));

  select b.id, b.booking_number, b.total_paise
    into v_booking_id, v_booking_number, v_total
  from public.bookings b
  where b.patient_id = v_patient_id and b.client_request_id = v_client_request_id;

  if found then
    return jsonb_build_object(
      'booking_id', v_booking_id,
      'booking_number', v_booking_number,
      'total_paise', v_total,
      'duplicate', true
    );
  end if;

  if (select count(*) from public.bookings b
      where b.patient_id = v_patient_id and b.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'RATE_LIMITED: at most 10 booking requests per hour';
  end if;

  select * into v_lab from public.laboratories l where l.id = v_lab_id;
  if not found
     or v_lab.status <> 'verified'
     or v_lab.suspended_at is not null
     or v_lab.archived_at is not null then
    raise exception 'NOT_FOUND: laboratory is not accepting bookings';
  end if;

  v_today := (now() at time zone 'Asia/Kolkata')::date;
  if v_date < v_today or v_date > v_today + 30 then
    raise exception 'VALIDATION_FAILED: scheduled_date must be within the next 30 days';
  end if;

  v_slot_start := private.booking_slot_start(v_date, v_slot);
  if v_slot_start <= now() then
    raise exception 'VALIDATION_FAILED: scheduled slot is in the past';
  end if;
  if not private.is_booking_slot_valid(v_lab_id, v_date, v_slot) then
    raise exception 'VALIDATION_FAILED: selected slot is outside laboratory hours';
  end if;

  if v_collection = 'home_collection' then
    if not v_lab.home_collection_available then
      raise exception 'VALIDATION_FAILED: laboratory does not offer home collection';
    end if;
    if v_lab.home_collection_radius_km is null then
      raise exception 'VALIDATION_FAILED: home collection radius is not configured';
    end if;

    select * into v_lab_address
    from public.laboratory_addresses a
    where a.laboratory_id = v_lab_id and a.is_primary;

    if not found or v_lab_address.latitude is null or v_lab_address.longitude is null then
      raise exception 'VALIDATION_FAILED: laboratory has no geocoded collection address';
    end if;

    v_distance := private.booking_distance_km(
      v_lab_address.latitude, v_lab_address.longitude, v_lat, v_lng
    );
    if v_distance > v_lab.home_collection_radius_km::double precision then
      raise exception 'VALIDATION_FAILED: address is outside the home collection radius';
    end if;

    -- Serialise capacity per lab/date so two simultaneous requests cannot both
    -- take the last home-collection seat.
    perform pg_advisory_xact_lock(
      hashtextextended('booking-home:' || v_lab_id::text || ':' || v_date::text, 0)
    );

    if v_lab.daily_home_collection_capacity is not null
       and (select count(*) from public.bookings b
            where b.laboratory_id = v_lab_id
              and b.collection_type = 'home_collection'
              and b.scheduled_date = v_date
              and b.status in ('pending', 'confirmed'))
           >= v_lab.daily_home_collection_capacity then
      raise exception 'CONFLICT: home collection is full for this date';
    end if;

    v_fee := v_lab.home_collection_fee_paise;
  end if;

  for v_item in select value from jsonb_array_elements(p_payload -> 'items') loop
    v_item_type_text := v_item ->> 'item_type';
    if v_item_type_text not in ('test', 'package') then
      raise exception 'VALIDATION_FAILED: item_type must be test or package';
    end if;
    v_item_type := v_item_type_text::public.item_type;

    v_quantity := coalesce(
      private.parse_smallint(v_item ->> 'quantity', 'quantity'),
      1
    );
    if v_quantity not between 1 and 10 then
      raise exception 'VALIDATION_FAILED: quantity must be between 1 and 10';
    end if;

    if v_item_type = 'test' then
      v_test_id := coalesce(
        private.try_uuid(v_item ->> 'test_id'),
        private.try_uuid(v_item ->> 'diagnostic_test_id')
      );
      if v_test_id is null then
        raise exception 'VALIDATION_FAILED: a test item needs a test_id';
      end if;

      select dt.name, lt.price_paise, lt.home_collection_available
        into v_item_name, v_unit_price, v_home_collection_ok
      from public.laboratory_tests lt
      join public.diagnostic_tests dt on dt.id = lt.diagnostic_test_id
      join public.test_categories tc on tc.id = dt.category_id
      where lt.laboratory_id = v_lab_id
        and lt.diagnostic_test_id = v_test_id
        and lt.is_available
        and dt.is_active
        and tc.is_active
      for share of lt;

      if not found then
        raise exception 'NOT_FOUND: test is not available at this laboratory';
      end if;

    else
      v_package_id := private.try_uuid(v_item ->> 'package_id');
      if v_package_id is null then
        raise exception 'VALIDATION_FAILED: a package item needs a package_id';
      end if;

      select p.name, p.price_paise, p.home_collection_available
        into v_item_name, v_unit_price, v_home_collection_ok
      from public.test_packages p
      where p.id = v_package_id
        and p.laboratory_id = v_lab_id
        and p.is_active
      for share of p;

      if not found then
        raise exception 'NOT_FOUND: package is not available at this laboratory';
      end if;

      if not exists (select 1 from public.package_tests pt where pt.package_id = v_package_id) then
        raise exception 'NOT_FOUND: package has no tests';
      end if;
      if exists (
        select 1
        from public.package_tests pt
        join public.laboratory_tests lt
          on lt.laboratory_id = pt.laboratory_id
         and lt.diagnostic_test_id = pt.diagnostic_test_id
        join public.diagnostic_tests dt on dt.id = pt.diagnostic_test_id
        join public.test_categories tc on tc.id = dt.category_id
        where pt.package_id = v_package_id
          and (not lt.is_available or not dt.is_active or not tc.is_active)
      ) then
        raise exception 'NOT_FOUND: package contains a test that is no longer offered';
      end if;
    end if;

    if v_collection = 'home_collection' and not v_home_collection_ok then
      raise exception 'VALIDATION_FAILED: an item is not available for home collection';
    end if;
    if v_unit_price is null or v_unit_price <= 0 then
      raise exception 'VALIDATION_FAILED: item has no valid price';
    end if;

    v_subtotal := v_subtotal + v_unit_price::bigint * v_quantity::bigint;
  end loop;

  v_total := v_subtotal + v_fee;

  v_booking_number := 'LS-'
    || to_char(now() at time zone 'Asia/Kolkata', 'YYMM')
    || '-'
    || lpad(nextval('public.booking_number_seq')::text, 6, '0');

  insert into public.bookings (
    booking_number, patient_id, laboratory_id, status, collection_type,
    scheduled_date, scheduled_slot,
    patient_name, patient_phone, patient_email,
    address_line, address_locality, address_city, address_pincode,
    address_latitude, address_longitude, notes,
    subtotal_paise, discount_paise, home_collection_fee_paise, total_paise,
    client_request_id
  )
  values (
    v_booking_number, v_patient_id, v_lab_id, 'pending', v_collection,
    v_date, v_slot,
    v_patient_name, v_patient_phone, v_patient_email,
    case when v_collection = 'home_collection' then v_address_line end,
    case when v_collection = 'home_collection' then v_address_locality end,
    case when v_collection = 'home_collection' then coalesce(v_address_city, 'Indore') end,
    case when v_collection = 'home_collection' then v_address_pincode end,
    case when v_collection = 'home_collection' then v_lat end,
    case when v_collection = 'home_collection' then v_lng end,
    v_notes,
    v_subtotal, 0, v_fee, v_total,
    v_client_request_id
  )
  returning id into v_booking_id;

  -- Recompute inside the same locked transaction; no client amount is trusted.
  for v_item in select value from jsonb_array_elements(p_payload -> 'items') loop
    v_item_type_text := v_item ->> 'item_type';
    v_item_type := v_item_type_text::public.item_type;
    v_quantity := coalesce(
      private.parse_smallint(v_item ->> 'quantity', 'quantity'),
      1
    );

    if v_item_type = 'test' then
      v_test_id := coalesce(
        private.try_uuid(v_item ->> 'test_id'),
        private.try_uuid(v_item ->> 'diagnostic_test_id')
      );
      select dt.name, lt.price_paise
        into v_item_name, v_unit_price
      from public.laboratory_tests lt
      join public.diagnostic_tests dt on dt.id = lt.diagnostic_test_id
      where lt.laboratory_id = v_lab_id and lt.diagnostic_test_id = v_test_id;

      insert into public.booking_items (
        booking_id, item_type, diagnostic_test_id, name_snapshot,
        unit_price_paise, quantity, line_total_paise
      )
      values (
        v_booking_id, 'test', v_test_id, v_item_name,
        v_unit_price, v_quantity, v_unit_price::bigint * v_quantity::bigint
      );

    else
      v_package_id := private.try_uuid(v_item ->> 'package_id');
      select p.name, p.price_paise
        into v_item_name, v_unit_price
      from public.test_packages p
      where p.id = v_package_id and p.laboratory_id = v_lab_id;

      insert into public.booking_items (
        booking_id, item_type, package_id, name_snapshot,
        unit_price_paise, quantity, line_total_paise
      )
      values (
        v_booking_id, 'package', v_package_id, v_item_name,
        v_unit_price, v_quantity, v_unit_price::bigint * v_quantity::bigint
      );
    end if;
  end loop;

  insert into public.booking_status_history (
    booking_id, from_status, to_status, actor_id, actor_kind
  )
  values (v_booking_id, null, 'pending', v_patient_id, 'patient');

  perform private.write_audit(
    'booking.created',
    'booking',
    v_booking_id,
    null,
    jsonb_build_object(
      'booking_number', v_booking_number,
      'laboratory_id', v_lab_id,
      'total_paise', v_total
    )
  );

  return jsonb_build_object(
    'booking_id', v_booking_id,
    'booking_number', v_booking_number,
    'total_paise', v_total,
    'duplicate', false
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS and grants
-- -----------------------------------------------------------------------------
alter table public.bookings enable row level security;
alter table public.booking_items enable row level security;
alter table public.booking_status_history enable row level security;

create policy bookings_patient_read on public.bookings
  for select to authenticated
  using (patient_id = (select auth.uid()));

create policy bookings_lab_read on public.bookings
  for select to authenticated
  using (private.is_lab_member(laboratory_id));

create policy bookings_admin_read on public.bookings
  for select to authenticated
  using (private.is_admin());

create policy booking_items_patient_read on public.booking_items
  for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.patient_id = (select auth.uid())
    )
  );

create policy booking_items_lab_read on public.booking_items
  for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id and private.is_lab_member(b.laboratory_id)
    )
  );

create policy booking_items_admin_read on public.booking_items
  for select to authenticated
  using (private.is_admin());

create policy booking_history_patient_read on public.booking_status_history
  for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.patient_id = (select auth.uid())
    )
  );

create policy booking_history_lab_read on public.booking_status_history
  for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
      where b.id = booking_id and private.is_lab_member(b.laboratory_id)
    )
  );

create policy booking_history_admin_read on public.booking_status_history
  for select to authenticated
  using (private.is_admin());

revoke all on table public.bookings from anon, authenticated;
revoke all on table public.booking_items from anon, authenticated;
revoke all on table public.booking_status_history from anon, authenticated;

grant select on table public.bookings to authenticated;
grant select on table public.booking_items to authenticated;
grant select on table public.booking_status_history to authenticated;

revoke all on function public.create_booking(jsonb) from public, anon;
revoke all on function public.transition_booking(uuid, public.booking_status, text) from public, anon;
revoke all on function public.expire_stale_bookings() from public, anon, authenticated;
revoke all on function private.guard_booking_status() from public;
revoke all on function private.enqueue_booking_notification() from public;
revoke all on function private.queue_notification(uuid, text, text, text, jsonb, boolean) from public;
revoke all on function private.transition_booking_locked(uuid, public.booking_status, text, boolean) from public;
revoke all on function private.claim_outbox(integer) from public, anon, authenticated;
revoke all on function private.mark_outbox_sent(bigint, text) from public, anon, authenticated;
revoke all on function private.mark_outbox_failed(bigint, text) from public, anon, authenticated;
revoke all on function public.claim_notification_outbox(integer) from public, anon, authenticated;
revoke all on function public.mark_notification_outbox_sent(bigint, text) from public, anon, authenticated;
revoke all on function public.mark_notification_outbox_failed(bigint, text) from public, anon, authenticated;

grant execute on function public.create_booking(jsonb) to authenticated;
grant execute on function public.transition_booking(uuid, public.booking_status, text) to authenticated;
grant execute on function public.expire_stale_bookings() to service_role;
grant execute on function private.claim_outbox(integer) to service_role;
grant execute on function private.mark_outbox_sent(bigint, text) to service_role;
grant execute on function private.mark_outbox_failed(bigint, text) to service_role;
grant execute on function public.claim_notification_outbox(integer) to service_role;
grant execute on function public.mark_notification_outbox_sent(bigint, text) to service_role;
grant execute on function public.mark_notification_outbox_failed(bigint, text) to service_role;

comment on function public.create_booking(jsonb) is
  'Validates, prices and inserts a booking atomically. Client prices are ignored; unique on (patient, client_request_id) makes retries safe.';
comment on function public.transition_booking(uuid, public.booking_status, text) is
  'The only client path for booking state changes. Locks the row, checks the actor matrix and appends history.';
comment on function public.expire_stale_bookings() is
  'System-only sweep. Pending bookings older than app_settings.booking.sla_hours become expired.';

-- -----------------------------------------------------------------------------
-- Scheduled sweep
-- -----------------------------------------------------------------------------
-- pg_cron is optional in local environments. When it is available the sweep runs
-- every 15 minutes; otherwise an external scheduler can call the same RPC with
-- the service role. No client role can invoke it.
do $$
begin
  begin
    create extension if not exists pg_cron with schema extensions;
  exception
    when others then
      raise notice 'pg_cron unavailable; expire_stale_bookings() must be called by an external scheduler';
  end;

  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and not exists (
       select 1 from extensions.cron.job
       where jobname = 'labscout-expire-stale-bookings'
     ) then
    perform extensions.cron.schedule(
      'labscout-expire-stale-bookings',
      '*/15 * * * *',
      'select public.expire_stale_bookings();'
    );
  end if;
end $$;
