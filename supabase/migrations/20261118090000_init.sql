-- =============================================================================
-- 0001_init — extensions, internal schema, shared enum types, helpers
-- =============================================================================
-- Everything here is forward-only. To change an enum value, add a migration.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Internal helpers. Not exposed by PostgREST (see supabase/config.toml schemas),
-- so nothing here is callable over the API even though roles hold USAGE.
create schema if not exists private;
revoke all on schema private from public;

comment on schema private is
  'Internal helper functions. Never exposed through PostgREST.';

-- -----------------------------------------------------------------------------
-- Enum types
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('patient', 'lab_owner', 'lab_staff', 'admin');
create type public.lab_member_role as enum ('owner', 'manager', 'staff');

create type public.laboratory_status as enum (
  'draft',
  'pending_verification',
  'verified',
  'rejected',
  'suspended',
  'archived'
);

create type public.verification_status as enum (
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'changes_requested'
);

create type public.document_type as enum (
  'clinical_establishment_registration',
  'nabl_certificate',
  'gst_certificate',
  'owner_id_proof',
  'lab_license',
  'other'
);

create type public.booking_status as enum (
  'pending',
  'confirmed',
  'completed',
  'rejected',
  'cancelled',
  'no_show',
  'expired'
);

create type public.collection_type as enum ('walk_in', 'home_collection');
create type public.payment_status as enum ('unpaid', 'paid', 'refunded', 'waived');
create type public.item_type as enum ('test', 'package');
create type public.notification_channel as enum ('in_app', 'email');
create type public.outbox_status as enum ('pending', 'processing', 'sent', 'failed', 'dead');
create type public.complaint_status as enum ('open', 'under_review', 'resolved', 'dismissed');

-- -----------------------------------------------------------------------------
-- Shared trigger helpers
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function private.set_updated_at() is
  'BEFORE UPDATE trigger: keeps updated_at authoritative on the server.';

-- -----------------------------------------------------------------------------
-- Health probe
-- -----------------------------------------------------------------------------
-- Deliberately returns no application data. Used by uptime monitors and by the
-- design-system page to prove the browser → PostgREST → Postgres path works.
create or replace function public.health_check()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('status', 'ok', 'time', now());
$$;

comment on function public.health_check() is
  'Public liveness probe. Returns no application data.';

revoke all on function public.health_check() from public;
grant execute on function public.health_check() to anon, authenticated;
