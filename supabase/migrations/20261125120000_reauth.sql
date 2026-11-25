-- M8 hardening: require a fresh password sign-in before account erasure.
--
-- ADR-014 made erasure a definer RPC so no service key enters the request path.
-- A stolen refresh token could still call that RPC, so the gate is now checked
-- in Postgres: the JWT's `session_id` must name a live session created in the
-- last five minutes. GoTrue issues a new session on signInWithPassword, so the
-- UI proves password knowledge before the RPC. Tokens without a session claim
-- (internal/test callers) fall back to auth.users.last_sign_in_at; attackers
-- cannot mint such tokens because only GoTrue signs them.

begin;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid             uuid := auth.uid();
  v_deleted_at      timestamptz;
  v_claims          jsonb;
  v_session_id      uuid;
  v_reauth_at        timestamptz;
  v_tombstone       extensions.citext;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  -- An erased account is a conflict regardless of session freshness; keep the
  -- original, more useful error for a legitimate double-click.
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

  v_claims := coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb
  );

  if v_claims ? 'session_id' then
    begin
      v_session_id := nullif(v_claims ->> 'session_id', '')::uuid;
    exception when others then
      v_session_id := null;
    end;

    if v_session_id is null then
      raise exception 'REAUTH_REQUIRED: sign in again with your password to delete this account';
    end if;

    select s.created_at
      into v_reauth_at
      from auth.sessions s
     where s.id = v_session_id
       and s.user_id = v_uid;

    -- A session claim that does not resolve to this user's live session is a
    -- failed reauthentication, not a reason to fall back to a weaker signal.
    if not found then
      raise exception 'REAUTH_REQUIRED: sign in again with your password to delete this account';
    end if;
  else
    select u.last_sign_in_at
      into v_reauth_at
      from auth.users u
     where u.id = v_uid;
  end if;

  if v_reauth_at is null or v_reauth_at < now() - interval '5 minutes' then
    raise exception 'REAUTH_REQUIRED: sign in again with your password to delete this account';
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

  -- 2. GoTrue resolves sign-ins through the email identity, so it must point at
  --    the tombstone too.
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

  -- 4. Scrub the profile. Consent evidence and timestamps stay. The M8 audit
  --    trigger on profiles.deleted_at records this action.
  update public.profiles
     set full_name = 'Deleted user',
         phone = null,
         avatar_path = null,
         preferred_city = null,
         deleted_at = now()
   where id = v_uid;
end;
$$;

comment on function public.delete_my_account() is
  'Irreversibly anonymises the caller''s account. Requires a session created by a password sign-in in the last five minutes (ADR-011, ADR-014).';

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

commit;
