-- T08: invite and accept a spouse (PRD FAM-2, FAM-3, FAM-6, D-02, D-06).
-- docs/plan.md section 4 "RPCs".
--
--   public.create_invitation(email) returns text
--     An adult of a family invites an email. Returns the raw token for the copyable link
--     (/invite/<token>). Only its lowercase hex SHA-256 is stored. Inviting an email that
--     already has a pending invite in the same family revokes the old one, so the old
--     link stops working and the inviter gets a fresh link (the raw token is never kept,
--     so the old link cannot be shown again).
--
--   public.accept_invitation(token, display_name, color) returns uuid (the family id)
--     The signed-in user whose email matches the invitation joins the family as an adult.
--
-- Revoke is not an RPC: it is the column-limited RLS update of `status` from pending to
-- revoked in 20261124034612_rls_family_tables_and_avatars.sql.
--
-- Why security definer: the T04 policies give clients no insert on family_invitations and
-- no insert of adult family_members rows, and the invitee cannot read the invitation (they
-- are not yet an adult of the family). Each function does exactly one thing for the
-- caller, takes the user from the JWT (auth.uid()), never from an argument, and reads the
-- caller's email from auth.users by that id.
--
-- Hardening: search_path is pinned to empty and every name is schema-qualified; execute
-- is revoked from public and anon and granted to authenticated only. The raw token never
-- appears in an error message.
--
-- Errors (message = stable key the app maps to its own copy; never shown raw):
--   42501 not authenticated      no user in the JWT
--   42501 not_family_adult       create: the caller is not an adult of a family
--   22023 invalid_email          create: empty or malformed email
--   P0001 family_full            create/accept: the family already has 2 adults
--   P0001 already_member         create: the email is an adult of the caller's family
--   P0001 invitation_not_found   accept: no invitation has this token
--   P0001 invitation_wrong_email accept: the caller's email is not the invited one
--   P0001 invitation_used        accept: already accepted
--   P0001 invitation_revoked     accept: revoked (or replaced by a re-invite)
--   P0001 invitation_expired     accept: status expired, or past expires_at
--   P0001 already_in_family      accept: the caller already belongs to a family (D-06)
-- Bad display name or color is refused by the family_members checks (23514).

create extension if not exists pgcrypto with schema extensions;

create function public.create_invitation(email text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  fid uuid;
  clean_email text := lower(btrim(coalesce(email, '')));
  raw_token text;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select m.family_id into fid
    from public.family_members m
   where m.user_id = uid and m.member_type = 'adult';
  if fid is null then
    raise exception 'not_family_adult' using errcode = '42501';
  end if;

  if clean_email = ''
     or char_length(clean_email) > 254
     or clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;

  -- Lock the family so a concurrent accept cannot fill it between the count and the insert.
  perform 1 from public.families f where f.id = fid for update;

  if (select count(*) from public.family_members m
       where m.family_id = fid and m.member_type = 'adult') >= 2 then
    raise exception 'family_full' using errcode = 'P0001';
  end if;

  if exists (
    select 1
      from public.family_members m
      join auth.users u on u.id = m.user_id
     where m.family_id = fid
       and m.member_type = 'adult'
       and u.email::extensions.citext = clean_email::extensions.citext
  ) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  update public.family_invitations i
     set status = 'revoked'
   where i.family_id = fid
     and i.invited_email = clean_email::extensions.citext
     and i.status = 'pending';

  raw_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.family_invitations (family_id, invited_email, invited_by, invitation_token_hash)
  values (fid, clean_email::extensions.citext, uid, encode(sha256(convert_to(raw_token, 'UTF8')), 'hex'));

  return raw_token;
end;
$$;

revoke execute on function public.create_invitation(text) from public, anon;
grant execute on function public.create_invitation(text) to authenticated;

create function public.accept_invitation(token text, display_name text, color text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  caller_email text;
  inv public.family_invitations%rowtype;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select i.* into inv
    from public.family_invitations i
   where i.invitation_token_hash = encode(sha256(convert_to(coalesce(token, ''), 'UTF8')), 'hex')
     for update;
  if inv.id is null then
    raise exception 'invitation_not_found' using errcode = 'P0001';
  end if;

  select u.email into caller_email from auth.users u where u.id = uid;
  if caller_email is null
     or caller_email::extensions.citext <> inv.invited_email then
    raise exception 'invitation_wrong_email' using errcode = 'P0001';
  end if;

  if inv.status = 'accepted' then
    raise exception 'invitation_used' using errcode = 'P0001';
  end if;
  if inv.status = 'revoked' then
    raise exception 'invitation_revoked' using errcode = 'P0001';
  end if;
  if inv.status = 'expired' or inv.expires_at <= now() then
    raise exception 'invitation_expired' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.family_members m where m.user_id = uid) then
    raise exception 'already_in_family' using errcode = 'P0001';
  end if;

  -- Lock the family so two concurrent accepts serialise before the count.
  perform 1 from public.families f where f.id = inv.family_id for update;

  if (select count(*) from public.family_members m
       where m.family_id = inv.family_id and m.member_type = 'adult') >= 2 then
    raise exception 'family_full' using errcode = 'P0001';
  end if;

  begin
    insert into public.family_members (family_id, user_id, member_name, member_type, calendar_color)
    values (inv.family_id, uid, btrim(display_name), 'adult', color);
  exception when unique_violation then
    raise exception 'already_in_family' using errcode = 'P0001';
  end;

  update public.family_invitations i
     set status = 'accepted', accepted_at = now()
   where i.id = inv.id;

  return inv.family_id;
end;
$$;

revoke execute on function public.accept_invitation(text, text, text) from public, anon;
grant execute on function public.accept_invitation(text, text, text) to authenticated;
