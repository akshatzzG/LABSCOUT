-- =============================================================================
-- 0003_account_lifecycle — verified-email gate and account erasure
-- =============================================================================
-- ADR-011: accounts are anonymised, never hard-deleted, so bookings keep a
-- referential anchor and the 3-year financial trace survives.
--
-- ADR-014: erasure is a SECURITY DEFINER RPC rather than an Edge Function.
-- The operation must be atomic across `public` and `auth`, and SQL can do it
-- without introducing a service-role key into the request path.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Gate used by every RPC that creates patient-visible records (bookings,
-- reviews, complaints). Kept in the internal schema: clients must not be able
-- to call it directly, only the RPCs that wrap it.
-- -----------------------------------------------------------------------------
create or replace function private.require_verified_email()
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

  if not private.is_email_verified() then
    raise exception 'EMAIL_UNVERIFIED';
  end if;
end;
$$;

comment on function private.require_verified_email() is
  'Raises AUTH_REQUIRED / EMAIL_UNVERIFIED. Call at the top of any RPC that writes patient data.';

revoke all on function private.require_verified_email() from public;
grant execute on function private.require_verified_email() to authenticated;

-- -----------------------------------------------------------------------------
-- Account erasure
-- -----------------------------------------------------------------------------
-- What is destroyed: name, phone, city, avatar reference, sign-in credentials,
-- sessions and MFA factors. What is kept: the profile row (id, consent evidence,
-- timestamps) so bookings remain attributable without identifying the person.
--
-- The email address is replaced with a per-user tombstone and the address is
-- released for a future registration. Because `auth.users.email` is freed,
-- re-signup with the same address works; the new account has a new id.
--
-- A still-valid access token (max 1h) can continue to read the caller's own
-- empty profile until it expires. Every session is revoked here so no refresh
-- token survives.
-- -----------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tombstone extensions.citext;
  v_deleted_at timestamptz;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  select p.deleted_at
    into v_deleted_at
    from public.profiles p
   where p.id = v_uid
     for update;

  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if v_deleted_at is not null then
    raise exception 'CONFLICT: account is already deleted';
  end if;

  v_tombstone := 'deleted+' || v_uid::text || '@deleted.invalid';

  -- 1. Credentials: free the address, block future sign-in, clear pending
  --    email-change state. The profiles trigger mirrors the new address.
  update auth.users
     set email = v_tombstone,
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         banned_until = 'infinity',
         updated_at = now()
   where id = v_uid;

  -- 2. The email identity is what GoTrue resolves sign-ins against, so it must
  --    point at the tombstone too. `identity_data.email` is the generated source
  --    of `auth.identities.email`.
  update auth.identities
     set provider_id = v_tombstone,
         identity_data = coalesce(identity_data, '{}'::jsonb)
           || jsonb_build_object('email', v_tombstone, 'email_verified', false),
         updated_at = now()
   where user_id = v_uid
     and provider = 'email';

  -- 3. Revoke every session (refresh tokens cascade) and MFA secrets.
  delete from auth.sessions where user_id = v_uid;
  delete from auth.mfa_factors where user_id = v_uid;

  -- 4. Scrub the profile. Consent evidence and timestamps stay.
  update public.profiles
     set full_name = 'Deleted user',
         phone = null,
         avatar_path = null,
         preferred_city = null,
         deleted_at = v_deleted_at
   where id = v_uid;
end;
$$;

comment on function public.delete_my_account() is
  'Irreversibly anonymises the caller''s account and revokes all sessions (ADR-011, ADR-014).';

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
