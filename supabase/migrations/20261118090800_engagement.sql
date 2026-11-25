-- M7: engagement, dashboards and admin MFA enforcement.
--
-- Reviews and complaints were deliberately deferred from M6 because their
-- tables did not exist. This migration owns them, plus the read models that
-- make the three portals operational. Every trust-affecting write goes through
-- a SECURITY DEFINER RPC; RLS decides reads; the client never decides policy.
--
-- MFA (PRD FR-A5): private.require_admin() is replaced below with an AAL2
-- assertion. It is the single gate used by the existing admin write RPCs
-- (verification decisions, suspension, catalogue merge) and by the new M7
-- admin RPCs, so one change covers all privileged mutations.

begin;

-- -----------------------------------------------------------------------------
-- 1. MFA enforcement for admin writes
-- -----------------------------------------------------------------------------

create or replace function private.has_admin_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin()
    and coalesce(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal',
      'aal1'
    ) = 'aal2';
$$;

comment on function private.has_admin_mfa() is
  'True only for an admin session whose JWT carries aal2. Read-only admin RLS policies intentionally keep using is_admin().';

create or replace function private.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not private.is_admin() then
    raise exception 'FORBIDDEN';
  end if;

  if not private.has_admin_mfa() then
    raise exception 'MFA_REQUIRED: admin actions require a verified second factor';
  end if;
end;
$$;

revoke all on function private.has_admin_mfa() from public;

-- Admin writes that bypass RPCs (canonical catalogue + app settings) must
-- honour the same second-factor rule. Read policies are untouched.
drop policy if exists test_categories_insert_admin on public.test_categories;
create policy test_categories_insert_admin
  on public.test_categories for insert to authenticated
  with check (private.has_admin_mfa());

drop policy if exists test_categories_update_admin on public.test_categories;
create policy test_categories_update_admin
  on public.test_categories for update to authenticated
  using (private.has_admin_mfa())
  with check (private.has_admin_mfa());

drop policy if exists diagnostic_tests_insert_admin on public.diagnostic_tests;
create policy diagnostic_tests_insert_admin
  on public.diagnostic_tests for insert to authenticated
  with check (private.has_admin_mfa());

drop policy if exists diagnostic_tests_update_admin on public.diagnostic_tests;
create policy diagnostic_tests_update_admin
  on public.diagnostic_tests for update to authenticated
  using (private.has_admin_mfa())
  with check (private.has_admin_mfa());

drop policy if exists app_settings_admin_write on public.app_settings;
create policy app_settings_admin_write
  on public.app_settings for all to authenticated
  using (private.has_admin_mfa())
  with check (private.has_admin_mfa());

-- -----------------------------------------------------------------------------
-- 2. Reviews
-- -----------------------------------------------------------------------------

create table public.reviews (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null unique references public.bookings (id) on delete restrict,
  laboratory_id uuid not null references public.laboratories (id) on delete cascade,
  patient_id    uuid not null references public.profiles (id) on delete cascade,
  rating        smallint not null check (rating between 1 and 5),
  comment       text check (comment is null or char_length(comment) between 1 and 2000),
  is_visible    boolean not null default true,
  moderated_by  uuid references public.profiles (id) on delete set null,
  moderated_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint reviews_moderated_consistent
    check (
      (moderated_by is null and moderated_at is null)
      or (moderated_by is not null and moderated_at is not null)
    )
);

create index reviews_lab_idx
  on public.reviews (laboratory_id, created_at desc)
  where is_visible;
create index reviews_patient_idx on public.reviews (patient_id, created_at desc);

create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function private.set_updated_at();

comment on table public.reviews is
  'One review per completed booking. Writes are RPC-only; visibility is moderated by admins.';

-- Denormalised aggregates used by public search sorting. Recomputed from the
-- source rows on every change: no incremental drift, and no client writes.
create or replace function private.refresh_lab_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lab uuid := coalesce(new.laboratory_id, old.laboratory_id);
  v_avg numeric(3,2);
  v_count integer;
begin
  select coalesce(round(avg(r.rating)::numeric, 2), 0), count(*)::int
    into v_avg, v_count
    from public.reviews r
   where r.laboratory_id = v_lab and r.is_visible;

  update public.laboratories l
     set rating_avg = v_avg,
         rating_count = v_count
   where l.id = v_lab;

  return null;
end;
$$;

create trigger reviews_refresh_rating
  after insert or update of rating, is_visible or delete on public.reviews
  for each row execute function private.refresh_lab_rating();

revoke all on function private.refresh_lab_rating() from public;

-- RPC: patient submits a review for their own completed booking.
create or replace function public.submit_review(
  p_booking_id uuid,
  p_rating smallint,
  p_comment text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_review_id uuid;
  v_owner record;
begin
  perform private.require_verified_email();

  if p_booking_id is null or p_rating is null then
    raise exception 'VALIDATION_FAILED: booking and rating are required';
  end if;

  if p_rating < 1 or p_rating > 5 then
    raise exception 'VALIDATION_FAILED: rating must be between 1 and 5';
  end if;

  if p_comment is not null
     and (char_length(btrim(p_comment)) < 1 or char_length(p_comment) > 2000) then
    raise exception 'VALIDATION_FAILED: review comment must be 1-2000 characters';
  end if;

  select * into v_booking
    from public.bookings b
   where b.id = p_booking_id
     and b.patient_id = (select auth.uid())
   for update;

  if not found then
    raise exception 'FORBIDDEN: only the patient on the booking can review it';
  end if;

  if v_booking.status <> 'completed' then
    raise exception 'VALIDATION_FAILED: a review can only be submitted after completion';
  end if;

  if exists (select 1 from public.reviews r where r.booking_id = p_booking_id) then
    raise exception 'CONFLICT: a review already exists for this booking';
  end if;

  insert into public.reviews (booking_id, laboratory_id, patient_id, rating, comment)
  values (p_booking_id, v_booking.laboratory_id, v_booking.patient_id, p_rating,
          nullif(btrim(p_comment), ''))
  returning id into v_review_id;

  perform private.write_audit(
    'review.submit', 'review', v_review_id, null,
    jsonb_build_object(
      'booking_id', p_booking_id,
      'laboratory_id', v_booking.laboratory_id,
      'rating', p_rating
    )
  );

  for v_owner in
    select m.user_id
      from public.laboratory_members m
     where m.laboratory_id = v_booking.laboratory_id
       and m.is_active
       and m.role in ('owner', 'manager')
  loop
    perform private.queue_notification(
      v_owner.user_id, 'review.submitted', 'New patient review',
      'A patient rated your laboratory. Open the lab console to see it.',
      jsonb_build_object('review_id', v_review_id, 'laboratory_id', v_booking.laboratory_id),
      false
    );
  end loop;

  return v_review_id;
end;
$$;

-- RPC: admin moderation toggle. Hiding requires a reason and notifies the author.
create or replace function public.moderate_review(
  p_review_id uuid,
  p_visible boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_review public.reviews;
begin
  perform private.require_admin();

  select * into v_review from public.reviews r where r.id = p_review_id;
  if not found then
    raise exception 'VALIDATION_FAILED: review not found';
  end if;

  if not p_visible and (p_note is null or char_length(btrim(p_note)) < 10) then
    raise exception 'VALIDATION_FAILED: hiding a review requires a reason of at least 10 characters';
  end if;

  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'VALIDATION_FAILED: moderation note must be at most 500 characters';
  end if;

  v_before := jsonb_build_object(
    'is_visible', v_review.is_visible,
    'moderated_by', v_review.moderated_by
  );

  update public.reviews r
     set is_visible = p_visible,
         moderated_by = (select auth.uid()),
         moderated_at = now()
   where r.id = p_review_id;

  v_after := jsonb_build_object('is_visible', p_visible, 'moderated_by', (select auth.uid()));

  perform private.write_audit(
    'review.moderate', 'review', p_review_id, v_before,
    v_after || jsonb_build_object('note', p_note)
  );

  if not p_visible then
    perform private.queue_notification(
      v_review.patient_id, 'review.moderated', 'Your review was hidden',
      'A moderator hid your review. Contact support if you think this is a mistake.',
      jsonb_build_object('review_id', p_review_id),
      true
    );
  end if;
end;
$$;

alter table public.reviews enable row level security;

create policy reviews_select_visible on public.reviews
  for select to anon, authenticated
  using (is_visible);

create policy reviews_select_own on public.reviews
  for select to authenticated
  using (patient_id = (select auth.uid()));

create policy reviews_select_lab on public.reviews
  for select to authenticated
  using (private.is_lab_member(laboratory_id));

revoke all on table public.reviews from anon, authenticated;
grant select on table public.reviews to anon, authenticated;

revoke all on function public.submit_review(uuid, smallint, text) from public, anon;
grant execute on function public.submit_review(uuid, smallint, text) to authenticated;

revoke all on function public.moderate_review(uuid, boolean, text) from public, anon;
grant execute on function public.moderate_review(uuid, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Complaints
-- -----------------------------------------------------------------------------

create table public.complaints (
  id             uuid primary key default gen_random_uuid(),
  complainant_id uuid not null references public.profiles (id) on delete restrict,
  laboratory_id  uuid references public.laboratories (id) on delete set null,
  booking_id     uuid references public.bookings (id) on delete set null,
  subject        text not null check (char_length(subject) between 5 and 200),
  description    text not null check (char_length(description) between 20 and 4000),
  status         public.complaint_status not null default 'open',
  assigned_to    uuid references public.profiles (id) on delete set null,
  resolution     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  resolved_at    timestamptz,
  constraint complaints_resolution_consistent check (
    (status in ('resolved', 'dismissed')
      and resolution is not null
      and char_length(resolution) between 10 and 1000
      and resolved_at is not null)
    or (status in ('open', 'under_review') and resolution is null and resolved_at is null)
  )
);

create index complaints_status_idx on public.complaints (status, created_at);
create index complaints_lab_idx on public.complaints (laboratory_id, created_at desc);
create index complainants_idx on public.complaints (complainant_id, created_at desc);

create trigger complaints_set_updated_at
  before update on public.complaints
  for each row execute function private.set_updated_at();

comment on table public.complaints is
  'Patient complaints. Reads are RLS-scoped; triage and resolution are admin RPCs.';

create or replace function public.submit_complaint(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject text := btrim(coalesce(p_payload ->> 'subject', ''));
  v_description text := btrim(coalesce(p_payload ->> 'description', ''));
  v_lab_id uuid := private.try_uuid(p_payload ->> 'laboratory_id');
  v_booking_id uuid := private.try_uuid(p_payload ->> 'booking_id');
  v_booking public.bookings;
  v_complaint_id uuid;
  v_admin record;
begin
  perform private.require_verified_email();

  if char_length(v_subject) < 5 or char_length(v_subject) > 200 then
    raise exception 'VALIDATION_FAILED: subject must be 5-200 characters';
  end if;

  if char_length(v_description) < 20 or char_length(v_description) > 4000 then
    raise exception 'VALIDATION_FAILED: description must be 20-4000 characters';
  end if;

  if v_booking_id is not null then
    select * into v_booking
      from public.bookings b
     where b.id = v_booking_id and b.patient_id = (select auth.uid());

    if not found then
      raise exception 'FORBIDDEN: only the patient on the booking can complain about it';
    end if;

    if v_lab_id is not null and v_lab_id <> v_booking.laboratory_id then
      raise exception 'VALIDATION_FAILED: laboratory does not match the booking';
    end if;

    v_lab_id := v_booking.laboratory_id;
  end if;

  if v_lab_id is not null
     and not exists (
       select 1 from public.laboratories l
        where l.id = v_lab_id and l.status = 'verified' and l.archived_at is null
     ) then
    raise exception 'VALIDATION_FAILED: complaints can only name a listed laboratory';
  end if;

  insert into public.complaints (complainant_id, laboratory_id, booking_id, subject, description)
  values ((select auth.uid()), v_lab_id, v_booking_id, v_subject, v_description)
  returning id into v_complaint_id;

  perform private.write_audit(
    'complaint.submit', 'complaint', v_complaint_id, null,
    jsonb_build_object('laboratory_id', v_lab_id, 'booking_id', v_booking_id)
  );

  for v_admin in
    select ur.user_id
      from public.user_roles ur
     where ur.role = 'admin'::public.app_role
  loop
    perform private.queue_notification(
      v_admin.user_id, 'complaint.submitted', 'New complaint',
      'A patient submitted a complaint. Review it in the admin console.',
      jsonb_build_object('complaint_id', v_complaint_id),
      false
    );
  end loop;

  return v_complaint_id;
end;
$$;

create or replace function public.assign_complaint(
  p_complaint_id uuid,
  p_assignee uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_complainant uuid;
begin
  perform private.require_admin();

  if not exists (
    select 1 from public.user_roles ur
     where ur.user_id = p_assignee and ur.role = 'admin'::public.app_role
  ) then
    raise exception 'VALIDATION_FAILED: complaints can only be assigned to admins';
  end if;

  select jsonb_build_object('assigned_to', c.assigned_to), c.complainant_id
    into v_before, v_complainant
    from public.complaints c
   where c.id = p_complaint_id;

  if v_before is null then
    raise exception 'VALIDATION_FAILED: complaint not found';
  end if;

  update public.complaints c
     set assigned_to = p_assignee,
         status = case when c.status = 'open' then 'under_review' else c.status end
   where c.id = p_complaint_id;

  v_after := jsonb_build_object('assigned_to', p_assignee);

  perform private.write_audit('complaint.assign', 'complaint', p_complaint_id, v_before, v_after);

  perform private.queue_notification(
    v_complainant, 'complaint.assigned', 'Your complaint is being reviewed',
    'An operations specialist has been assigned to your complaint.',
    jsonb_build_object('complaint_id', p_complaint_id),
    true
  );
end;
$$;

create or replace function public.set_complaint_status(
  p_complaint_id uuid,
  p_status public.complaint_status,
  p_resolution text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_complaint public.complaints;
  v_before jsonb;
  v_after jsonb;
begin
  perform private.require_admin();

  select * into v_complaint from public.complaints c where c.id = p_complaint_id;
  if not found then
    raise exception 'VALIDATION_FAILED: complaint not found';
  end if;

  if v_complaint.status in ('resolved', 'dismissed') then
    raise exception 'CONFLICT: this complaint is already closed';
  end if;

  if p_status is null or p_status = v_complaint.status then
    raise exception 'VALIDATION_FAILED: choose a different status';
  end if;

  if p_status in ('resolved', 'dismissed')
     and (p_resolution is null or char_length(btrim(p_resolution)) < 10) then
    raise exception 'VALIDATION_FAILED: closing a complaint requires a resolution of at least 10 characters';
  end if;

  if p_status = 'under_review' and p_resolution is not null then
    raise exception 'VALIDATION_FAILED: a resolution can only be set when closing a complaint';
  end if;

  v_before := jsonb_build_object(
    'status', v_complaint.status,
    'resolution', v_complaint.resolution,
    'resolved_at', v_complaint.resolved_at
  );

  update public.complaints c
     set status = p_status,
         resolution = case when p_status in ('resolved', 'dismissed') then btrim(p_resolution) else null end,
         resolved_at = case when p_status in ('resolved', 'dismissed') then now() else null end
   where c.id = p_complaint_id;

  v_after := jsonb_build_object('status', p_status, 'resolution', btrim(p_resolution));

  perform private.write_audit('complaint.status', 'complaint', p_complaint_id, v_before, v_after);

  perform private.queue_notification(
    v_complaint.complainant_id,
    case when p_status in ('resolved', 'dismissed') then 'complaint.resolved' else 'complaint.update' end,
    case when p_status in ('resolved', 'dismissed') then 'Your complaint was closed' else 'Your complaint is being reviewed' end,
    left(coalesce(btrim(p_resolution), 'The operations team updated your complaint.'), 2000),
    jsonb_build_object('complaint_id', p_complaint_id, 'status', p_status::text),
    true
  );
end;
$$;

alter table public.complaints enable row level security;

create policy complaints_select_own on public.complaints
  for select to authenticated
  using (complainant_id = (select auth.uid()));

create policy complaints_select_lab on public.complaints
  for select to authenticated
  using (
    laboratory_id is not null
    and private.is_lab_member(laboratory_id)
  );

create policy complaints_select_admin on public.complaints
  for select to authenticated
  using (private.is_admin());

revoke all on table public.complaints from anon, authenticated;
grant select on table public.complaints to authenticated;

revoke all on function public.submit_complaint(jsonb) from public, anon;
grant execute on function public.submit_complaint(jsonb) to authenticated;
revoke all on function public.assign_complaint(uuid, uuid) from public, anon;
grant execute on function public.assign_complaint(uuid, uuid) to authenticated;
revoke all on function public.set_complaint_status(uuid, public.complaint_status, text) from public, anon;
grant execute on function public.set_complaint_status(uuid, public.complaint_status, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Staff management (owner-only; last owner is protected by an M3 trigger)
-- -----------------------------------------------------------------------------

create or replace function public.invite_lab_member(
  p_lab uuid,
  p_email text,
  p_role public.lab_member_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  perform private.require_verified_email();

  if not private.is_lab_member(p_lab, array['owner']::public.lab_member_role[]) then
    raise exception 'FORBIDDEN: only an owner can manage staff';
  end if;

  if p_role not in ('manager', 'staff') then
    raise exception 'VALIDATION_FAILED: invitations can only grant manager or staff';
  end if;

  if p_email is null or char_length(btrim(p_email)) < 5 or char_length(p_email) > 254 then
    raise exception 'VALIDATION_FAILED: enter a valid email address';
  end if;

  select u.id into v_user_id
    from auth.users u
   where u.email = btrim(p_email)::extensions.citext
     and u.email_confirmed_at is not null;

  if v_user_id is null
     or not exists (
       select 1 from public.profiles pr where pr.id = v_user_id and pr.deleted_at is null
     ) then
    raise exception 'VALIDATION_FAILED: no verified LabScout account exists for that email';
  end if;

  if exists (
    select 1 from public.laboratory_members m
     where m.laboratory_id = p_lab and m.user_id = v_user_id
  ) then
    raise exception 'CONFLICT: this user is already a member of the laboratory';
  end if;

  insert into public.laboratory_members (laboratory_id, user_id, role, invited_by)
  values (p_lab, v_user_id, p_role, (select auth.uid()));

  perform private.write_audit(
    'staff.invite', 'laboratory', p_lab, null,
    jsonb_build_object('user_id', v_user_id, 'role', p_role::text)
  );

  perform private.queue_notification(
    v_user_id, 'staff.invited', 'You were added to a laboratory',
    'A laboratory owner added you to their console. Open your lab dashboard for details.',
    jsonb_build_object('laboratory_id', p_lab, 'role', p_role::text),
    true
  );
end;
$$;

create or replace function public.set_lab_member_role(
  p_lab uuid,
  p_user uuid,
  p_role public.lab_member_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before public.lab_member_role;
  v_lab_name text;
begin
  if not private.is_lab_member(p_lab, array['owner']::public.lab_member_role[]) then
    raise exception 'FORBIDDEN: only an owner can manage staff';
  end if;

  select m.role into v_before
    from public.laboratory_members m
   where m.laboratory_id = p_lab and m.user_id = p_user;

  if not found then
    raise exception 'VALIDATION_FAILED: user is not a member of this laboratory';
  end if;

  if p_role = 'owner' then
    raise exception 'VALIDATION_FAILED: ownership transfer is not available in MVP';
  end if;

  if v_before is distinct from p_role then
    update public.laboratory_members m
       set role = p_role
     where m.laboratory_id = p_lab and m.user_id = p_user;

    select l.name into v_lab_name from public.laboratories l where l.id = p_lab;

    perform private.write_audit(
      'staff.role', 'laboratory', p_lab,
      jsonb_build_object('user_id', p_user, 'role', v_before::text),
      jsonb_build_object('user_id', p_user, 'role', p_role::text)
    );

    perform private.queue_notification(
      p_user, 'staff.role', 'Your lab role changed',
      format('Your role at %s is now %s.', coalesce(v_lab_name, 'a laboratory'), p_role::text),
      jsonb_build_object('laboratory_id', p_lab, 'role', p_role::text),
      true
    );
  end if;
end;
$$;

create or replace function public.set_lab_member_active(
  p_lab uuid,
  p_user uuid,
  p_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_lab_member(p_lab, array['owner']::public.lab_member_role[]) then
    raise exception 'FORBIDDEN: only an owner can manage staff';
  end if;

  if not exists (
    select 1 from public.laboratory_members m
     where m.laboratory_id = p_lab and m.user_id = p_user
  ) then
    raise exception 'VALIDATION_FAILED: user is not a member of this laboratory';
  end if;

  -- The M3 trigger rejects deactivating the last active owner.
  update public.laboratory_members m
     set is_active = p_active
   where m.laboratory_id = p_lab and m.user_id = p_user;

  perform private.write_audit(
    'staff.active', 'laboratory', p_lab,
    jsonb_build_object('user_id', p_user),
    jsonb_build_object('user_id', p_user, 'is_active', p_active)
  );

  perform private.queue_notification(
    p_user,
    case when p_active then 'staff.reactivated' else 'staff.deactivated' end,
    case when p_active then 'Lab access restored' else 'Lab access removed' end,
    'An owner changed your access to a laboratory console.',
    jsonb_build_object('laboratory_id', p_lab, 'is_active', p_active),
    true
  );
end;
$$;

revoke all on function public.invite_lab_member(uuid, text, public.lab_member_role) from public, anon;
grant execute on function public.invite_lab_member(uuid, text, public.lab_member_role) to authenticated;
revoke all on function public.set_lab_member_role(uuid, uuid, public.lab_member_role) from public, anon;
grant execute on function public.set_lab_member_role(uuid, uuid, public.lab_member_role) to authenticated;
revoke all on function public.set_lab_member_active(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_lab_member_active(uuid, uuid, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Notification centre
-- -----------------------------------------------------------------------------

create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  update public.notifications n
     set read_at = now()
   where n.user_id = (select auth.uid()) and n.read_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- Realtime respects RLS: the client subscribes with user_id=eq.{uid}.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 6. Dashboard aggregates (real queries; no materialised mock rows)
-- -----------------------------------------------------------------------------

create or replace function public.get_patient_dashboard()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  return jsonb_build_object(
    'upcoming_count', (
      select count(*)::int from public.bookings b
       where b.patient_id = (select auth.uid())
         and b.status in ('pending', 'confirmed')
         and b.scheduled_date >= current_date
    ),
    'past_count', (
      select count(*)::int from public.bookings b
       where b.patient_id = (select auth.uid())
         and b.status not in ('pending', 'confirmed')
    ),
    'reviewable_count', (
      select count(*)::int from public.bookings b
       where b.patient_id = (select auth.uid())
         and b.status = 'completed'
         and not exists (select 1 from public.reviews r where r.booking_id = b.id)
    ),
    'unread_count', (
      select count(*)::int from public.notifications n
       where n.user_id = (select auth.uid()) and n.read_at is null
    ),
    'open_complaints', (
      select count(*)::int from public.complaints c
       where c.complainant_id = (select auth.uid())
         and c.status in ('open', 'under_review')
    ),
    'next_booking', (
      select jsonb_build_object(
        'id', b.id,
        'booking_number', b.booking_number,
        'status', b.status::text,
        'scheduled_date', b.scheduled_date,
        'scheduled_slot', b.scheduled_slot,
        'laboratory_name', coalesce(l.name, 'Laboratory unavailable')
      )
        from public.bookings b
        left join public.laboratories l on l.id = b.laboratory_id
       where b.patient_id = (select auth.uid())
         and b.status in ('pending', 'confirmed')
         and b.scheduled_date >= current_date
       order by b.scheduled_date, b.scheduled_slot
       limit 1
    )
  );
end;
$$;

create or replace function public.get_lab_dashboard(p_lab uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not private.is_lab_member(p_lab) then
    raise exception 'FORBIDDEN: not a member of this laboratory';
  end if;

  return jsonb_build_object(
    'today_count', (
      select count(*)::int from public.bookings b
       where b.laboratory_id = p_lab
         and b.scheduled_date = (now() at time zone 'Asia/Kolkata')::date
    ),
    'pending_count', (
      select count(*)::int from public.bookings b
       where b.laboratory_id = p_lab and b.status = 'pending'
    ),
    'avg_response_hours', (
      select coalesce(
        round(avg(extract(epoch from h.created_at - b.created_at) / 3600.0)::numeric, 1),
        0
      )
        from public.booking_status_history h
        join public.bookings b on b.id = h.booking_id
       where b.laboratory_id = p_lab
         and h.from_status = 'pending'
         and h.to_status = 'confirmed'
         and h.created_at >= now() - interval '30 days'
    ),
    'stale_price_count', (
      select count(*)::int from public.laboratory_tests lt
       where lt.laboratory_id = p_lab
         and lt.is_available
         and lt.updated_at < now() - interval '30 days'
    ),
    'open_complaints', (
      select count(*)::int from public.complaints c
       where c.laboratory_id = p_lab and c.status in ('open', 'under_review')
    ),
    'unread_reviews', (
      select count(*)::int from public.reviews r
       where r.laboratory_id = p_lab and r.is_visible and r.created_at >= now() - interval '7 days'
    ),
    'volume_30d', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'date', d::date,
            'bookings', coalesce(v.n, 0),
            'estimated_revenue_paise', coalesce(v.revenue, 0)
          ) order by d
        ),
        '[]'::jsonb
      )
        from generate_series(
               (current_date - interval '29 days')::date,
               current_date,
               interval '1 day'
             ) as d
        left join (
          select b.created_at::date as day,
                 count(*)::int as n,
                 sum(case when b.status in ('confirmed', 'completed') then b.total_paise else 0 end)::bigint as revenue
            from public.bookings b
           where b.laboratory_id = p_lab
             and b.created_at >= now() - interval '30 days'
           group by 1
        ) v on v.day = d::date
    )
  );
end;
$$;

create or replace function public.get_admin_dashboard()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not private.is_admin() then
    raise exception 'FORBIDDEN: admin only';
  end if;

  return jsonb_build_object(
    'labs_by_status', (
      select coalesce(jsonb_object_agg(x.status, x.n), '{}'::jsonb)
        from (
          select l.status::text as status, count(*)::int as n
            from public.laboratories l
           group by 1
        ) x
    ),
    'booking_funnel', (
      select coalesce(jsonb_object_agg(x.status, x.n), '{}'::jsonb)
        from (
          select b.status::text as status, count(*)::int as n
            from public.bookings b
           group by 1
        ) x
    ),
    'verification_queue', (
      select count(*)::int from public.laboratory_verifications v
       where v.status in ('submitted', 'under_review')
    ),
    'open_complaints', (
      select count(*)::int from public.complaints c
       where c.status in ('open', 'under_review')
    ),
    'complaints_over_sla', (
      select count(*)::int from public.complaints c
       where c.status in ('open', 'under_review')
         and c.created_at < now() - interval '24 hours'
    ),
    'reviews_pending_moderation', (
      select count(*)::int from public.reviews r where not r.is_visible
    )
  );
end;
$$;

-- Public, verified-lab reviews. No patient PII: the author is labelled only.
create or replace function public.get_lab_reviews(p_lab uuid, p_limit integer default 10)
returns table (
  id uuid,
  rating smallint,
  comment text,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.id, r.rating, r.comment, r.created_at
    from public.reviews r
   where r.laboratory_id = p_lab
     and r.is_visible
     and exists (
       select 1 from public.laboratories l
        where l.id = p_lab and l.status = 'verified' and l.archived_at is null
     )
   order by r.created_at desc
   limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

revoke all on function public.get_patient_dashboard() from public, anon;
grant execute on function public.get_patient_dashboard() to authenticated;
revoke all on function public.get_lab_dashboard(uuid) from public, anon;
grant execute on function public.get_lab_dashboard(uuid) to authenticated;
revoke all on function public.get_admin_dashboard() from public, anon;
grant execute on function public.get_admin_dashboard() to authenticated;
revoke all on function public.get_lab_reviews(uuid, integer) from public;
grant execute on function public.get_lab_reviews(uuid, integer) to anon, authenticated;

commit;
