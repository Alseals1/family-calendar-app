-- T23 (#78): subscribe to school and activity calendars by link, read-only and inbound only
-- (PRD §9 Phase 2, D-26, D-31..D-34). docs/plan.md "Calendar subscriptions".
--
-- Tables
--   public.calendar_feeds         one row per subscription; readable by every adult of the
--                                 family (name, who added it, last refresh, last error).
--   public.calendar_feed_sources  the feed's URL; readable only by the adult who added it
--                                 (D-32). Split from calendar_feeds so RLS keeps the URL
--                                 secret: a row policy cannot hide one column.
--
-- Imported events are ordinary rows in public.events with feed_id, external_uid and
-- external_recurrence_id set ('' for a feed event that does not repeat), so every reader,
-- assignments, scopes and layouts work unchanged. They are Family events (D-26, D-07) created
-- by the subscriber, never repeating in the #76 sense (feed series are expanded into dated rows
-- by the app), and unique on (feed_id, external_uid, external_recurrence_id).
--
-- Read-only: the events and event_assignments write policies gain `feed_id is null`, so no
-- client writes an imported row or its assignments directly. Writes go only through:
--
--   public.refresh_calendar_feed(p_feed_id uuid, p_events jsonb, p_fetched_at timestamptz) returns int
--     The subscriber stores a parsed feed: upsert on the key (row ids and assignments survive),
--     copy a UID's assignments to its new dates (D-34), delete the rows missing from the payload,
--     and set last_refreshed_at, last_attempt_at and event_count, clearing last_error. Returns
--     the number of rows inserted, updated or deleted.
--   public.record_calendar_feed_error(p_feed_id uuid, p_error text) returns void
--     The subscriber records a failed refresh; the old events stay.
--   public.set_imported_event_assignments(p_event_id uuid, p_member_ids uuid[]) returns void
--     Any adult of the family sets who an imported event is for, on every row of that feed and
--     UID (D-34).
--
-- Leaving (D-32): leave_family and remove_member are replaced with their bodies from
-- 20261204020000 unchanged, plus one statement that deletes the leaver's feeds before the D-05
-- event delete. The cascade takes the feed's source, imported rows and their assignments.
--
-- Same hardening as 20261204020000: the user comes from auth.uid(), never an argument; the feed
-- or event is looked up only inside the caller's family, so an id from elsewhere is "not found";
-- search_path is empty and every name is schema-qualified; execute is revoked from public and
-- anon and granted to authenticated only.
--
-- Errors (message = stable key the app maps to its own copy; never shown raw):
--   42501 not authenticated   no user in the JWT
--   42501 not_family_adult    the caller is not an adult of a family
--   P0001 feed_not_found      no such feed in the caller's family
--   P0001 forbidden           the feed is another adult's (refresh, record error)
--   P0001 too_many_events     more than 2,000 items in one refresh (D-34)
--   P0001 invalid_event       an item fails its checks, or two items share a key, or the payload
--                             is not a JSON array
--   P0001 invalid_error_key   record_calendar_feed_error: not one of the keys below
--   P0001 event_not_found     set_imported_event_assignments: no such visible event
--   P0001 not_imported        set_imported_event_assignments: the event is not imported
--   P0001 invalid_member      set_imported_event_assignments: a member outside the family
--   P0001 too_many_feeds      (trigger) the family already has 10 feeds (D-34)
--
-- Feed error keys (calendar_feeds.last_error): unreachable, blocked_address, too_large,
-- not_a_calendar, timeout, too_many_events, http_error, invalid_url.

-- ---------------------------------------------------------------------------
-- calendar_feeds
-- ---------------------------------------------------------------------------

create table public.calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  created_by uuid not null references public.profiles (id),
  name text not null
    constraint calendar_feeds_name_length
    check (char_length(btrim(name)) >= 1 and char_length(name) <= 80),
  last_refreshed_at timestamptz,
  last_attempt_at timestamptz,
  last_error text
    constraint calendar_feeds_last_error_check
    check (last_error in ('unreachable', 'blocked_address', 'too_large', 'not_a_calendar',
                          'timeout', 'too_many_events', 'http_error', 'invalid_url')),
  event_count integer not null default 0
    constraint calendar_feeds_event_count_range check (event_count between 0 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Target of the composite foreign keys below, so a source or an imported row can only point
  -- at a feed of its own family.
  constraint calendar_feeds_id_family_key unique (id, family_id)
);

create index calendar_feeds_family_id_idx on public.calendar_feeds (family_id);
create index calendar_feeds_created_by_idx on public.calendar_feeds (created_by);

create trigger calendar_feeds_set_updated_at
  before update on public.calendar_feeds
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- calendar_feed_sources: the URL, for its subscriber's eyes only (D-32)
-- ---------------------------------------------------------------------------

create table public.calendar_feed_sources (
  feed_id uuid primary key,
  family_id uuid not null,
  created_by uuid not null references public.profiles (id),
  url text not null
    constraint calendar_feed_sources_url_length
    check (char_length(url) between 1 and 2048),
  created_at timestamptz not null default now(),
  constraint calendar_feed_sources_feed_fk
    foreign key (feed_id, family_id)
    references public.calendar_feeds (id, family_id) on delete cascade
);

create index calendar_feed_sources_family_id_idx on public.calendar_feed_sources (family_id);

-- ---------------------------------------------------------------------------
-- events: the imported-row columns
-- ---------------------------------------------------------------------------

alter table public.events
  add column feed_id uuid null,
  add column external_uid text null,
  add column external_recurrence_id text null;

alter table public.events
  add constraint events_feed_fk
    foreign key (feed_id, family_id)
    references public.calendar_feeds (id, family_id) on delete cascade,
  -- NULLs are distinct, so ordinary events are not affected by this key.
  add constraint events_feed_uid_key unique (feed_id, external_uid, external_recurrence_id),
  add constraint events_feed_columns_together
    check ((feed_id is null) = (external_uid is null)
           and (feed_id is null) = (external_recurrence_id is null)),
  add constraint events_feed_family_only
    check (feed_id is null
           or (visibility = 'family' and repeat_rule is null and series_id is null)),
  add constraint events_external_uid_length
    check (char_length(external_uid) between 1 and 1000),
  add constraint events_external_recurrence_id_length
    check (char_length(external_recurrence_id) <= 64);

-- ---------------------------------------------------------------------------
-- At most 10 feeds per family (D-34). An after trigger, so RLS has already refused an insert
-- the caller may not make and the count is not revealed to an outsider. The family row is
-- locked first, so two inserts at once cannot both pass.
-- ---------------------------------------------------------------------------

create function private.limit_calendar_feeds()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.families f where f.id = new.family_id for update;
  if (select count(*) from public.calendar_feeds c where c.family_id = new.family_id) > 10 then
    raise exception 'too_many_feeds' using errcode = 'P0001';
  end if;
  return null;
end;
$$;

create trigger calendar_feeds_limit_per_family
  after insert on public.calendar_feeds
  for each row execute function private.limit_calendar_feeds();

revoke all on function private.limit_calendar_feeds() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS and grants on the feed tables
-- ---------------------------------------------------------------------------

alter table public.calendar_feeds enable row level security;
alter table public.calendar_feed_sources enable row level security;

revoke all on public.calendar_feeds from anon;
revoke all on public.calendar_feed_sources from anon;
revoke truncate, references, trigger on public.calendar_feeds from authenticated;
revoke truncate, references, trigger on public.calendar_feed_sources from authenticated;
-- Renaming is the only direct update; the bookkeeping columns change only through the RPCs.
revoke update on public.calendar_feeds from authenticated;
grant update (name) on public.calendar_feeds to authenticated;
-- A URL is never edited in place (remove the feed and add it again), and a source goes only
-- with its feed (cascade).
revoke update, delete on public.calendar_feed_sources from authenticated;

create policy calendar_feeds_select_family on public.calendar_feeds
  for select to authenticated
  using (private.is_family_adult(family_id));

create policy calendar_feeds_insert_own on public.calendar_feeds
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and private.is_family_adult(family_id)
  );

create policy calendar_feeds_update_own on public.calendar_feeds
  for update to authenticated
  using (
    created_by = (select auth.uid())
    and private.is_family_adult(family_id)
  )
  with check (
    created_by = (select auth.uid())
    and private.is_family_adult(family_id)
  );

create policy calendar_feeds_delete_own on public.calendar_feeds
  for delete to authenticated
  using (
    created_by = (select auth.uid())
    and private.is_family_adult(family_id)
  );

create policy calendar_feed_sources_select_own on public.calendar_feed_sources
  for select to authenticated
  using (
    created_by = (select auth.uid())
    and private.is_family_adult(family_id)
  );

create policy calendar_feed_sources_insert_own on public.calendar_feed_sources
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and private.is_family_adult(family_id)
    and exists (
      select 1 from public.calendar_feeds f
       where f.id = calendar_feed_sources.feed_id
         and f.family_id = calendar_feed_sources.family_id
         and f.created_by = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- events and event_assignments: imported rows are read-only for every client. Each policy is
-- dropped and created again with the same name and the T04 rule plus `feed_id is null`.
-- ---------------------------------------------------------------------------

drop policy events_insert_own on public.events;
create policy events_insert_own on public.events
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and private.is_family_adult(family_id)
    and feed_id is null
  );

drop policy events_update_creator_or_family on public.events;
create policy events_update_creator_or_family on public.events
  for update to authenticated
  using (
    private.is_family_adult(family_id)
    and (created_by = (select auth.uid()) or visibility = 'family')
    and feed_id is null
  )
  with check (
    private.is_family_adult(family_id)
    and (created_by = (select auth.uid()) or visibility = 'family')
    and feed_id is null
  );

drop policy events_delete_creator_or_family on public.events;
create policy events_delete_creator_or_family on public.events
  for delete to authenticated
  using (
    private.is_family_adult(family_id)
    and (created_by = (select auth.uid()) or visibility = 'family')
    and feed_id is null
  );

drop policy event_assignments_insert_editor on public.event_assignments;
create policy event_assignments_insert_editor on public.event_assignments
  for insert to authenticated
  with check (
    exists (
      select 1 from public.events e
      where e.id = event_assignments.event_id
        and e.family_id = event_assignments.family_id
        and private.is_family_adult(e.family_id)
        and (e.created_by = (select auth.uid()) or e.visibility = 'family')
        and e.feed_id is null
    )
  );

drop policy event_assignments_delete_editor on public.event_assignments;
create policy event_assignments_delete_editor on public.event_assignments
  for delete to authenticated
  using (
    exists (
      select 1 from public.events e
      where e.id = event_assignments.event_id
        and e.family_id = event_assignments.family_id
        and private.is_family_adult(e.family_id)
        and (e.created_by = (select auth.uid()) or e.visibility = 'family')
        and e.feed_id is null
    )
  );

-- ---------------------------------------------------------------------------
-- Shared lookup: the caller's family and the feed (locked), for the subscriber only.
-- ---------------------------------------------------------------------------

create function private.lock_own_feed(p_feed_id uuid)
returns public.calendar_feeds
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  fid uuid;
  feed public.calendar_feeds%rowtype;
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

  select * into feed
    from public.calendar_feeds f
   where f.id = p_feed_id and f.family_id = fid
     for update;
  if not found then
    raise exception 'feed_not_found' using errcode = 'P0001';
  end if;
  -- D-32: only the subscriber refreshes their feed.
  if feed.created_by <> uid then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return feed;
end;
$$;

revoke all on function private.lock_own_feed(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- refresh_calendar_feed
-- ---------------------------------------------------------------------------

create function public.refresh_calendar_feed(p_feed_id uuid, p_events jsonb, p_fetched_at timestamptz)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  feed public.calendar_feeds%rowtype;
  changed integer := 0;
  n integer;
begin
  feed := private.lock_own_feed(p_feed_id);

  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    raise exception 'invalid_event' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_events) > 2000 then
    raise exception 'too_many_events' using errcode = 'P0001';
  end if;

  -- Every item must be a row the events table accepts, with the D-34 caps.
  if exists (
    select 1
      from jsonb_array_elements(p_events) j(item)
      left join lateral jsonb_to_record(case when jsonb_typeof(j.item) = 'object' then j.item end)
        as x(uid text, recurrence_id text, title text, description text, location text,
             start_time timestamptz, end_time timestamptz, is_all_day boolean) on true
     where jsonb_typeof(j.item) <> 'object'
        or x.uid is null or char_length(x.uid) not between 1 and 1000
        or x.recurrence_id is null or char_length(x.recurrence_id) > 64
        or x.title is null or char_length(btrim(x.title)) < 1 or char_length(x.title) > 200
        or char_length(x.description) > 5000
        or char_length(x.location) > 300
        or x.start_time is null or x.end_time is null or x.end_time <= x.start_time
        or x.is_all_day is null
        or (x.is_all_day
            and ((x.start_time at time zone 'UTC')::time <> time '00:00'
                 or (x.end_time at time zone 'UTC')::time <> time '00:00'))
  ) then
    raise exception 'invalid_event' using errcode = 'P0001';
  end if;
  if exists (
    select 1
      from jsonb_to_recordset(p_events) as x(uid text, recurrence_id text)
     group by x.uid, x.recurrence_id
    having count(*) > 1
  ) then
    raise exception 'invalid_event' using errcode = 'P0001';
  end if;

  -- Upsert on the key. An unchanged row is not touched, so a repeat refresh changes nothing.
  -- A new row (xmax = 0 marks a fresh insert in the upsert's RETURNING) gets the assignments its
  -- UID already has on other dates (D-34). The outer query reads the table as it was before
  -- this statement, so it sees only the older rows.
  with up as (
    insert into public.events as e (
      family_id, created_by, title, description, location, start_time, end_time, is_all_day,
      visibility, calendar_type, feed_id, external_uid, external_recurrence_id)
    select feed.family_id, feed.created_by, x.title, nullif(x.description, ''), nullif(x.location, ''),
           x.start_time, x.end_time, x.is_all_day, 'family', 'family', feed.id, x.uid, x.recurrence_id
      from jsonb_to_recordset(p_events)
        as x(uid text, recurrence_id text, title text, description text, location text,
             start_time timestamptz, end_time timestamptz, is_all_day boolean)
    on conflict (feed_id, external_uid, external_recurrence_id) do update
       set title = excluded.title,
           description = excluded.description,
           location = excluded.location,
           start_time = excluded.start_time,
           end_time = excluded.end_time,
           is_all_day = excluded.is_all_day
     where (e.title, e.description, e.location, e.start_time, e.end_time, e.is_all_day)
           is distinct from
           (excluded.title, excluded.description, excluded.location, excluded.start_time,
            excluded.end_time, excluded.is_all_day)
    returning e.id, e.external_uid, (e.xmax = 0) as inserted
  ),
  copied as (
    insert into public.event_assignments (event_id, family_member_id, family_id)
    select distinct up.id, a.family_member_id, feed.family_id
      from up
      join public.events old on old.feed_id = feed.id and old.external_uid = up.external_uid
      join public.event_assignments a on a.event_id = old.id
     where up.inserted
    on conflict (event_id, family_member_id) do nothing
    returning 1
  )
  select count(*) into n from up;
  changed := changed + n;

  -- Rows that left the feed or the window go, with their assignments (cascade).
  with gone as (
    delete from public.events e
     where e.feed_id = feed.id
       and not exists (
         select 1
           from jsonb_to_recordset(p_events) as x(uid text, recurrence_id text)
          where x.uid = e.external_uid and x.recurrence_id = e.external_recurrence_id)
    returning 1
  )
  select count(*) into n from gone;
  changed := changed + n;

  update public.calendar_feeds f
     set last_refreshed_at = least(greatest(coalesce(p_fetched_at, now()), now() - interval '1 hour'), now()),
         last_attempt_at = now(),
         last_error = null,
         event_count = (select count(*) from public.events e where e.feed_id = feed.id)
   where f.id = feed.id;

  return changed;
end;
$$;

-- ---------------------------------------------------------------------------
-- record_calendar_feed_error
-- ---------------------------------------------------------------------------

create function public.record_calendar_feed_error(p_feed_id uuid, p_error text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  feed public.calendar_feeds%rowtype;
begin
  feed := private.lock_own_feed(p_feed_id);
  if p_error is null or p_error not in ('unreachable', 'blocked_address', 'too_large', 'not_a_calendar',
                                        'timeout', 'too_many_events', 'http_error', 'invalid_url') then
    raise exception 'invalid_error_key' using errcode = 'P0001';
  end if;
  update public.calendar_feeds f
     set last_error = p_error,
         last_attempt_at = now()
   where f.id = feed.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- set_imported_event_assignments (D-26, D-34)
-- ---------------------------------------------------------------------------

create function public.set_imported_event_assignments(p_event_id uuid, p_member_ids uuid[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  fid uuid;
  target public.events%rowtype;
  members uuid[] := coalesce(p_member_ids, array[]::uuid[]);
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

  select * into target from public.events e where e.id = p_event_id and e.family_id = fid;
  -- No existence leak: another adult's private event does not exist for the caller.
  if not found or (target.visibility = 'private' and target.created_by <> uid) then
    raise exception 'event_not_found' using errcode = 'P0001';
  end if;
  if target.feed_id is null then
    raise exception 'not_imported' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from unnest(members) as u(member_id)
     where u.member_id is null
        or not exists (
          select 1 from public.family_members fm
           where fm.id = u.member_id and fm.family_id = fid)
  ) then
    raise exception 'invalid_member' using errcode = 'P0001';
  end if;

  -- Serialise with refresh_calendar_feed, which copies a UID's assignments to its new dates.
  perform 1 from public.calendar_feeds f where f.id = target.feed_id for update;

  delete from public.event_assignments a
   using public.events e
   where a.event_id = e.id
     and e.feed_id = target.feed_id
     and e.external_uid = target.external_uid;

  insert into public.event_assignments (event_id, family_member_id, family_id)
  select e.id, u.member_id, fid
    from public.events e
   cross join (select distinct member_id from unnest(members) as m(member_id)) u
   where e.feed_id = target.feed_id
     and e.external_uid = target.external_uid;
end;
$$;

revoke execute on function
  public.refresh_calendar_feed(uuid, jsonb, timestamptz),
  public.record_calendar_feed_error(uuid, text),
  public.set_imported_event_assignments(uuid, uuid[])
from public, anon;

grant execute on function
  public.refresh_calendar_feed(uuid, jsonb, timestamptz),
  public.record_calendar_feed_error(uuid, text),
  public.set_imported_event_assignments(uuid, uuid[])
to authenticated;

-- ---------------------------------------------------------------------------
-- remove_member and leave_family (D-32): the 20261204020000 bodies, plus the feed delete.
-- ---------------------------------------------------------------------------

create or replace function public.remove_member(member_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  fid uuid;
  target public.family_members%rowtype;
  owner_id uuid;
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

  select f.created_by into owner_id
    from public.families f
   where f.id = fid
     for update;

  select m.* into target
    from public.family_members m
   where m.id = member_id and m.family_id = fid;
  if not found then
    raise exception 'member_not_found' using errcode = 'P0001';
  end if;
  if target.member_type <> 'adult' then
    raise exception 'member_not_adult' using errcode = 'P0001';
  end if;
  if target.user_id = uid then
    raise exception 'cannot_remove_self' using errcode = 'P0001';
  end if;
  if owner_id <> uid then
    raise exception 'not_family_owner' using errcode = '42501';
  end if;

  -- D-32: the removed adult's feeds go, with their sources, imported rows and assignments.
  delete from public.calendar_feeds c
   where c.family_id = fid
     and c.created_by = target.user_id;

  delete from public.events e
   where e.family_id = fid
     and e.created_by = target.user_id
     and e.visibility in ('private', 'shared');

  delete from public.family_members m where m.id = target.id;
end;
$$;

create or replace function public.leave_family()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  fid uuid;
  my_member uuid;
  owner_id uuid;
  other_adult uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select m.family_id, m.id into fid, my_member
    from public.family_members m
   where m.user_id = uid and m.member_type = 'adult';
  if fid is null then
    raise exception 'not_family_adult' using errcode = '42501';
  end if;

  select f.created_by into owner_id
    from public.families f
   where f.id = fid
     for update;

  select m.user_id into other_adult
    from public.family_members m
   where m.family_id = fid and m.member_type = 'adult' and m.user_id <> uid
   limit 1;

  -- D-15: the only adult leaves, so the family goes with everything in it.
  if other_adult is null then
    delete from public.families f where f.id = fid;
    return;
  end if;

  -- D-32: the leaver's feeds go, with their sources, imported rows and assignments.
  delete from public.calendar_feeds c
   where c.family_id = fid
     and c.created_by = uid;

  delete from public.events e
   where e.family_id = fid
     and e.created_by = uid
     and e.visibility in ('private', 'shared');

  -- D-15: the owner leaves and the other adult stays, so ownership passes to them.
  if owner_id = uid then
    update public.families f set created_by = other_adult where f.id = fid;
  end if;

  delete from public.family_members m where m.id = my_member;
end;
$$;
