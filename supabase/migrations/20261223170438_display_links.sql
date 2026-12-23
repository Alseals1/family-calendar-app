-- T34 (#120): wall display links, so a kitchen tablet can show the Family events without a login.
--
--   public.create_display_link(p_label) returns text
--     An adult makes a link for their family. Returns the raw token for /display/<token>,
--     once. Only its lowercase hex SHA-256 is stored, as for invitations.
--
--   public.revoke_display_link(p_id) returns void
--     Any adult of the family stops a link.
--
--   public.display_snapshot(p_token, p_from, p_to) returns jsonb
--     What the wall display draws. This is the ONLY function `anon` may execute, because the
--     tablet has no session: the token is the credential. It is security definer, so RLS does
--     not apply inside it. Every read below must therefore filter on the link's family, and
--     every read of events on visibility = 'family'. It returns null, with no reason, for a
--     token that is malformed, unknown or revoked.
--
-- A link belongs to the family, not to its creator: it survives the creator leaving and is
-- deleted with the family.
--
-- Hardening: search_path is pinned to empty and every name is schema-qualified; execute is
-- revoked from public, anon and authenticated, then granted to one role per function. Clients
-- have no insert, update or delete on the table and cannot select token_hash.
--
-- Errors (message = stable key the app maps to its own copy; never shown raw):
--   42501 not authenticated       create, revoke: no user in the JWT
--   P0001 no_family               create: the caller is not an adult of a family
--   22023 display_label_invalid   create: the trimmed label is not 1 to 40 characters
--   P0001 display_link_limit      create: the family already has 3 active links
--   P0001 display_link_not_found  revoke: no such active link in the caller's family
--   22023 display_window_invalid  snapshot: the window is empty, too long or not near now

create table public.display_links (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  label text not null
    constraint display_links_label_length
    check (char_length(label) between 1 and 40 and label = btrim(label)),
  token_hash text not null
    constraint display_links_token_hash_key unique
    constraint display_links_token_hash_format
    check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_seen_at timestamptz
);

create index display_links_active_idx on public.display_links (family_id) where revoked_at is null;

alter table public.display_links enable row level security;

create policy display_links_select_family_adult on public.display_links
  for select to authenticated
  using (private.is_family_adult(family_id));

revoke all on public.display_links from anon, authenticated;
grant select (id, family_id, label, created_by, created_at, revoked_at, last_seen_at)
  on public.display_links to authenticated;

create function public.create_display_link(p_label text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  fid uuid;
  clean_label text := btrim(coalesce(p_label, ''));
  raw_token text;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  fid := private.my_family_id();
  if fid is null then
    raise exception 'no_family' using errcode = 'P0001';
  end if;

  if char_length(clean_label) not between 1 and 40 then
    raise exception 'display_label_invalid' using errcode = '22023';
  end if;

  -- Lock the family so two adults cannot both take the last slot.
  perform 1 from public.families f where f.id = fid for update;

  if (select count(*) from public.display_links l
       where l.family_id = fid and l.revoked_at is null) >= 3 then
    raise exception 'display_link_limit' using errcode = 'P0001';
  end if;

  -- 32 random bytes as base64url without padding: 43 characters.
  raw_token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');

  insert into public.display_links (family_id, label, token_hash, created_by)
  values (fid, clean_label, encode(sha256(convert_to(raw_token, 'UTF8')), 'hex'), uid);

  return raw_token;
end;
$$;

create function public.revoke_display_link(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  update public.display_links l
     set revoked_at = now()
   where l.id = p_id
     and l.family_id = private.my_family_id()
     and l.revoked_at is null;
  if not found then
    raise exception 'display_link_not_found' using errcode = 'P0001';
  end if;
end;
$$;

create function public.display_snapshot(p_token text, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  link_id uuid;
  fid uuid;
  -- An occurrence lasts at most 28 days, plus a day of zone offset (PAD_DAYS in
  -- src/lib/events/queries.ts).
  pad_from date := (p_from at time zone 'UTC')::date - 29;
  pad_to date := (p_to at time zone 'UTC')::date + 29;
  snapshot jsonb;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return null;
  end if;

  select l.id, l.family_id into link_id, fid
    from public.display_links l
   where l.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
     and l.revoked_at is null;
  if link_id is null then
    return null;
  end if;

  -- Near now only, so a leaked link never opens the family's history. 8 days and 1 hour is the
  -- longest 8 local days can be, in the week the clocks go back.
  if p_from is null or p_to is null
     or p_to <= p_from
     or p_to - p_from > interval '8 days 1 hour'
     or p_from < now() - interval '2 days'
     or p_from > now() + interval '1 day' then
    raise exception 'display_window_invalid' using errcode = '22023';
  end if;

  update public.display_links l
     set last_seen_at = now()
   where l.id = link_id
     and (l.last_seen_at is null or l.last_seen_at < now() - interval '1 hour');

  -- The same rows as listEventsInRange in src/lib/events/queries.ts, which expands them.
  with family_events as (
    select e.*
      from public.events e
     where e.family_id = fid
       and e.visibility = 'family'
  ),
  singles_and_masters as (
    select e.*
      from family_events e
     where e.series_id is null
       and e.start_time < p_to
       and case
             when e.repeat_rule is null then e.end_time > p_from
             else e.repeat_until is null or e.repeat_until >= pad_from
           end
  ),
  overrides as (
    select e.*
      from family_events e
     where e.series_id is not null
       and ((e.start_time < p_to and e.end_time > p_from)
            or e.occurrence_date between pad_from and pad_to)
  ),
  shown as (
    select * from singles_and_masters
    union
    select * from overrides
    union
    -- The rule of a series that ended, when one of its dates was moved into the window.
    select e.* from family_events e where e.id in (select o.series_id from overrides o)
  )
  select jsonb_build_object(
    'members', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'id', m.id, 'name', m.member_name, 'color', m.calendar_color, 'kind', m.member_type)
               -- Adults first, as listAssignableMembers in src/lib/events/members.ts.
               order by m.member_type, m.created_at, m.member_name, m.id)
        from public.family_members m
       where m.family_id = fid), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'id', s.id,
                 'title', s.title,
                 'start_time', s.start_time,
                 'end_time', s.end_time,
                 'is_all_day', s.is_all_day,
                 'repeat_rule', s.repeat_rule,
                 'repeat_until', s.repeat_until,
                 'repeat_time_zone', s.repeat_time_zone,
                 'series_id', s.series_id,
                 'occurrence_date', s.occurrence_date,
                 'is_cancelled', s.is_cancelled)
               order by s.start_time, s.id)
        from shown s), '[]'::jsonb),
    'assignments', coalesce((
      select jsonb_agg(
               jsonb_build_object('event_id', a.event_id, 'member_id', a.family_member_id)
               order by a.event_id, a.family_member_id)
        from public.event_assignments a
        join shown s on s.id = a.event_id
       where a.family_id = fid), '[]'::jsonb)
  ) into snapshot;

  return snapshot;
end;
$$;

revoke execute on function public.create_display_link(text) from public, anon, authenticated;
revoke execute on function public.revoke_display_link(uuid) from public, anon, authenticated;
revoke execute on function public.display_snapshot(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.create_display_link(text) to authenticated;
grant execute on function public.revoke_display_link(uuid) to authenticated;
grant execute on function public.display_snapshot(text, timestamptz, timestamptz) to anon;
