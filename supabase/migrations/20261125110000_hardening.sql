-- M8 hardening: shared rate limiting and the remaining database audit gaps.
--
-- The security plan documented a `private.rate_limit()` helper, but M6 implemented
-- the booking limit inline and M7 shipped reviews/complaints without a daily cap.
-- This migration adds one atomic, race-free helper and applies it through BEFORE
-- INSERT triggers, so the cap holds even if a future write path bypasses the RPC.
--
-- It also audits role grants and account erasure. Per-document signed-URL views
-- cannot be audited here: the storage API serves them without a SQL row read.

begin;

-- -----------------------------------------------------------------------------
-- 1. Shared rate limiter
-- -----------------------------------------------------------------------------

create table if not exists private.rate_limit_counters (
  scope        text        not null,
  subject      uuid        not null,
  window_start timestamptz not null,
  hits         integer     not null default 1 check (hits > 0),
  primary key (scope, subject)
);

comment on table private.rate_limit_counters is
  'One sliding-window counter per (scope, user). Internal only; no client grants.';

revoke all on table private.rate_limit_counters from public;

create or replace function private.rate_limit(
  p_scope text,
  p_limit integer,
  p_window interval
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_row private.rate_limit_counters;
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if p_scope is null or btrim(p_scope) = ''
     or p_limit is null or p_limit < 1
     or p_window is null or p_window <= interval '0' then
    raise exception 'VALIDATION_FAILED: invalid rate limit';
  end if;

  -- The upsert takes a row lock, so concurrent calls cannot both read the same
  -- old count. Rejected calls still increment the counter: a caller spamming a
  -- rejected action must not get unlimited attempts.
  insert into private.rate_limit_counters (scope, subject, window_start, hits)
  values (p_scope, auth.uid(), v_now, 1)
  on conflict (scope, subject) do update
     set window_start = case
           when private.rate_limit_counters.window_start <= v_now - p_window
             then v_now
           else private.rate_limit_counters.window_start
         end,
         hits = case
           when private.rate_limit_counters.window_start <= v_now - p_window
             then 1
           else private.rate_limit_counters.hits + 1
         end
  returning * into v_row;

  if v_row.hits > p_limit then
    raise exception 'RATE_LIMITED: %', p_scope;
  end if;
end;
$$;

comment on function private.rate_limit(text, integer, interval) is
  'Atomic per-user sliding-window cap. Raises RATE_LIMITED with the scope in the message.';

revoke all on function private.rate_limit(text, integer, interval) from public;

create or replace function private.rate_limit_patient_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Maintenance/service writes have no JWT subject and are not patient abuse.
  if auth.uid() is null then
    return new;
  end if;

  if tg_table_name = 'reviews' then
    perform private.rate_limit('review.submit', 5, interval '1 day');
  elsif tg_table_name = 'complaints' then
    perform private.rate_limit('complaint.submit', 3, interval '1 day');
  end if;

  return new;
end;
$$;

revoke all on function private.rate_limit_patient_write() from public;

drop trigger if exists reviews_rate_limit on public.reviews;
create trigger reviews_rate_limit
  before insert on public.reviews
  for each row execute function private.rate_limit_patient_write();

drop trigger if exists complaints_rate_limit on public.complaints;
create trigger complaints_rate_limit
  before insert on public.complaints
  for each row execute function private.rate_limit_patient_write();

-- -----------------------------------------------------------------------------
-- 2. Audit writer: system actors have no role
-- -----------------------------------------------------------------------------
-- `write_audit()` previously labelled every unauthenticated write as 'patient',
-- which misattributed signup triggers and scheduled jobs. Null is honest.

create or replace function private.write_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_before jsonb,
  p_after jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, before, after)
  values (
    auth.uid(),
    case
      when auth.uid() is null then null
      when private.is_admin() then 'admin'::public.app_role
      when private.has_role('lab_owner'::public.app_role) then 'lab_owner'::public.app_role
      when private.has_role('lab_staff'::public.app_role) then 'lab_staff'::public.app_role
      else 'patient'::public.app_role
    end,
    p_action,
    p_entity_type,
    p_entity_id,
    p_before,
    p_after
  );
$$;

-- -----------------------------------------------------------------------------
-- 3. Role grants and revocations
-- -----------------------------------------------------------------------------
-- Client roles have no write grants on user_roles; these rows come from the
-- signup trigger and from superuser/admin provisioning. Auditing at the table
-- level means a future provisioning path cannot skip the record.

create or replace function private.audit_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(
      'role.grant', 'user', new.user_id, null,
      jsonb_build_object('role', new.role::text)
    );
    return new;
  end if;

  perform private.write_audit(
    'role.revoke', 'user', old.user_id,
    jsonb_build_object('role', old.role::text), null
  );
  return old;
end;
$$;

revoke all on function private.audit_role_change() from public;

drop trigger if exists user_roles_audit on public.user_roles;
create trigger user_roles_audit
  after insert or delete on public.user_roles
  for each row execute function private.audit_role_change();

-- -----------------------------------------------------------------------------
-- 4. Account erasure
-- -----------------------------------------------------------------------------
-- A profile's deleted_at is set only by delete_my_account(). The audit row is
-- written by a trigger so the RPC cannot be changed without losing the record.

create or replace function private.audit_account_erasure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.deleted_at is null and new.deleted_at is not null then
    perform private.write_audit(
      'account.erase', 'profile', new.id,
      jsonb_build_object('deleted_at', null),
      jsonb_build_object('deleted_at', new.deleted_at)
    );
  end if;
  return new;
end;
$$;

revoke all on function private.audit_account_erasure() from public;

drop trigger if exists profiles_audit_erasure on public.profiles;
create trigger profiles_audit_erasure
  after update of deleted_at on public.profiles
  for each row execute function private.audit_account_erasure();

comment on function private.audit_role_change() is
  'Appends role.grant / role.revoke audit rows whenever user_roles changes.';

comment on function private.audit_account_erasure() is
  'Appends an account.erase audit row when a profile transitions to deleted.';

commit;
