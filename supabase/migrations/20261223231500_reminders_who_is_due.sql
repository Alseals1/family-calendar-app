-- T24 (#79): reminder settings, the alert log and "who is due" (PRD D-21, D-36 to D-43).
-- docs/plan.md section 4 "Reminders".
--
--   public.reminder_settings     each adult's own choice: Off (default), Before each event, or a
--                                Morning digest. Own-row RLS; the other adult never sees it.
--   private.push_devices         where to wake a signed-in adult. Tied to the auth session, so
--                                signing out ends wake-ups there without any client code.
--   private.reminder_alerts      what has been sent. Two partial unique indexes make a second
--                                alert for the same occurrence, or a second digest for the same
--                                day, impossible. Written before anything is sent.
--   private.adult_occurrences()  the occurrences one adult is reminded about, in a window.
--   private.due_reminders()      every adult and occurrence due at a given moment.
--   private.carry_reminder_alerts()  keeps "once" true when an edit moves a series to a new row.
--
-- Privacy: adult_occurrences and due_reminders are security definer and read events for several
-- adults, so RLS does not apply inside them. adult_occurrences restates events_select_visible
-- (same family, and own or not private) and narrows it to events that are not only the other
-- adult's (D-41). It returns ids, dates and times, never text. No API role can execute anything
-- here, and the two private tables have RLS on with no policy and no grant.
--
-- Hardening: search_path is pinned to empty and every name is schema-qualified; execute is
-- revoked from public, anon and authenticated.
--
-- public.edit_event_occurrence is replaced in place with one added call, before its last return.
--
-- Errors (message = stable key):
--   23514 invalid_time_zone      reminder_settings.time_zone is not an IANA zone name

-- ---------------------------------------------------------------------------
-- public.reminder_settings
-- ---------------------------------------------------------------------------

create table public.reminder_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  mode text not null default 'off'
    constraint reminder_settings_mode_check check (mode in ('off', 'each', 'digest')),
  lead_minutes smallint not null default 30
    constraint reminder_settings_lead_minutes_check check (lead_minutes in (10, 30, 60, 1440)),
  morning_hour smallint not null default 7
    constraint reminder_settings_morning_hour_check check (morning_hour in (6, 7, 8, 9)),
  time_zone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger reminder_settings_set_updated_at
  before update on public.reminder_settings
  for each row execute function private.set_updated_at();

create function private.check_reminder_time_zone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.time_zone) then
    raise exception 'invalid_time_zone' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger reminder_settings_check_time_zone
  before insert or update of time_zone on public.reminder_settings
  for each row execute function private.check_reminder_time_zone();

alter table public.reminder_settings enable row level security;

create policy reminder_settings_select_own on public.reminder_settings
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy reminder_settings_insert_own on public.reminder_settings
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy reminder_settings_update_own on public.reminder_settings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.reminder_settings from anon, authenticated;
grant select on public.reminder_settings to authenticated;
grant insert (user_id, mode, lead_minutes, morning_hour, time_zone),
      update (user_id, mode, lead_minutes, morning_hour, time_zone)
  on public.reminder_settings to authenticated;

-- ---------------------------------------------------------------------------
-- private.push_devices
-- ---------------------------------------------------------------------------

-- session_id has no foreign key: auth.sessions is Supabase's table, so has_live_device looks it up.
-- The endpoint check is the third line behind src/lib/reminders/endpoint-policy.ts: the push
-- services of the browsers we support, or a local port for the tests (which the app's sender
-- refuses on a deployed site).
create table private.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null constraint push_devices_session_key unique,
  endpoint text not null
    constraint push_devices_endpoint_key unique
    constraint push_devices_endpoint_check check (
      char_length(endpoint) <= 1024
      and (endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/[^[:space:]]*$'
           or endpoint ~ '^http://(127\.0\.0\.1|localhost):[0-9]{1,5}/[^[:space:]]*$')),
  last_alert_id bigint not null default 0,
  last_ticket_id uuid null,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);

create index push_devices_user_id_idx on private.push_devices (user_id);

-- ---------------------------------------------------------------------------
-- private.reminder_alerts
-- ---------------------------------------------------------------------------

create table private.reminder_alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Deleted with the membership, so leaving or being removed clears the log.
  member_id uuid not null references public.family_members (id) on delete cascade,
  kind text not null constraint reminder_alerts_kind_check check (kind in ('event', 'digest')),
  -- The event, or the series an occurrence belongs to; occurrence_date is null for a single event.
  root_event_id uuid null references public.events (id) on delete cascade,
  occurrence_date date null,
  local_date date null,
  due_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint reminder_alerts_target_check
    check (case kind when 'event' then root_event_id is not null else local_date is not null end)
);

create unique index reminder_alerts_event_once
  on private.reminder_alerts (user_id, root_event_id, occurrence_date) nulls not distinct
  where kind = 'event';
create unique index reminder_alerts_digest_once
  on private.reminder_alerts (user_id, local_date)
  where kind = 'digest';
create index reminder_alerts_member_id_idx on private.reminder_alerts (member_id);
create index reminder_alerts_root_event_id_idx on private.reminder_alerts (root_event_id);

alter table private.push_devices enable row level security;
alter table private.reminder_alerts enable row level security;
revoke all on private.push_devices, private.reminder_alerts from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Who is due
-- ---------------------------------------------------------------------------

-- Is this adult signed in on a device that can be woken? plpgsql, so the body is not checked
-- against auth.sessions when the migration runs.
create function private.has_live_device(p_user uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return exists (
    select 1
      from private.push_devices d
      join auth.sessions s on s.id = d.session_id and s.user_id = d.user_id
     where d.user_id = p_user
       and (s.not_after is null or s.not_after > pg_catalog.now()));
end;
$$;

-- The occurrences this adult is reminded about that overlap [p_from, p_to). The TypeScript twin of
-- the "whose event" rule is src/lib/reminders/alerts-adult.ts; both are tested with the same cases.
-- is_first marks a series' first date, which a single event alerted as "no date" turns into when it
-- is made repeating.
create function private.adult_occurrences(p_user uuid, p_from timestamptz, p_to timestamptz, p_now timestamptz)
returns table (root_event_id uuid, occurrence_date date, is_first boolean,
               start_time timestamptz, end_time timestamptz, is_all_day boolean)
language sql stable security definer set search_path = '' as $$
  with me as (
    select m.id as member_id, m.family_id from public.family_members m
     where m.user_id = p_user and m.member_type = 'adult'
  ), mine as (
    select e.* from public.events e join me on me.family_id = e.family_id
     where (e.created_by = p_user or e.visibility <> 'private')   -- events_select_visible, restated
       and (e.feed_id is null or exists (
             select 1 from public.calendar_feeds f
              where f.id = e.feed_id and f.last_refreshed_at >= p_now - interval '7 days'))
       and case
             when exists (select 1 from public.event_assignments a where a.event_id = e.id) then exists (
               select 1 from public.event_assignments a
                 join public.family_members p on p.id = a.family_member_id
                where a.event_id = e.id and (p.id = me.member_id or p.member_type = 'child'))
             when e.calendar_type = 'personal' then e.created_by = p_user
             else true
           end
  ), occurrences as (
    select e.id, null::date, true, e.start_time, e.end_time, e.is_all_day
      from mine e where e.repeat_rule is null and e.series_id is null
    union all
    select e.id, d.day, d.day = a.anchor,
           private.shift_days(e.start_time, d.day - a.anchor, e.repeat_time_zone, e.is_all_day),
           private.shift_days(e.end_time, d.day - a.anchor, e.repeat_time_zone, e.is_all_day),
           e.is_all_day
      from mine e
      cross join lateral (select private.series_anchor(e.start_time, e.is_all_day, e.repeat_time_zone) as anchor) a
      cross join lateral (select (p_from at time zone 'UTC')::date - 30 + g.i as day
                            from generate_series(0, (p_to at time zone 'UTC')::date
                                                  - (p_from at time zone 'UTC')::date + 32) as g(i)) d
     where e.repeat_rule is not null
       and private.is_series_date(e.repeat_rule, a.anchor, e.repeat_until, d.day)
       -- every override, not only "mine": one assigned to the other adult still replaces the date
       and not exists (select 1 from public.events o where o.series_id = e.id and o.occurrence_date = d.day)
    union all
    select e.series_id, e.occurrence_date,
           e.occurrence_date = private.series_anchor(m.start_time, m.is_all_day, m.repeat_time_zone),
           e.start_time, e.end_time, e.is_all_day
      from mine e join public.events m on m.id = e.series_id
     where not e.is_cancelled
  )
  select * from occurrences o(root_event_id, occurrence_date, is_first, start_time, end_time, is_all_day)
   where o.start_time < p_to and o.end_time > p_from;
$$;

-- Every reminder due at p_now. An event is due p_lead before it starts (an all-day event, and the
-- digest, at the adult's morning hour); the 30 minutes catch a missed check, an event created or
-- moved shortly before it starts, and an adult who has just turned reminders on. Anything older is
-- dropped, never sent late. The digest looks at the rest of the adult's local day.
create function private.due_reminders(p_now timestamptz)
returns table (user_id uuid, member_id uuid, kind text, root_event_id uuid, occurrence_date date, local_date date, due_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with adults as (
    select s.user_id, m.id as member_id, s.mode, make_interval(mins => s.lead_minutes) as lead, s.time_zone, l.day,
           ((l.day + make_time(s.morning_hour, 0, 0)) at time zone s.time_zone) as morning
      from public.reminder_settings s
      join public.family_members m on m.user_id = s.user_id and m.member_type = 'adult'
      cross join lateral (select (p_now at time zone s.time_zone)::date as day) l
     where s.mode <> 'off' and private.has_live_device(s.user_id)
  ), due as (
    select a.user_id, a.member_id, 'event' as kind, o.root_event_id, o.occurrence_date, o.is_first, a.day, o.start_time - a.lead as due_at
      from adults a
      cross join lateral private.adult_occurrences(a.user_id, p_now, p_now + a.lead + interval '1 minute', p_now) o
     where a.mode = 'each' and not o.is_all_day and o.start_time > p_now
       and o.start_time - a.lead <= p_now and o.start_time - a.lead > p_now - interval '30 minutes'
    union all
    select a.user_id, a.member_id, 'event', o.root_event_id, o.occurrence_date, o.is_first, a.day, a.morning
      from adults a
      cross join lateral private.adult_occurrences(
        a.user_id, a.day::timestamp at time zone 'UTC', (a.day + 1)::timestamp at time zone 'UTC', p_now) o
     where a.mode = 'each' and o.is_all_day and (o.start_time at time zone 'UTC')::date = a.day
       and a.morning <= p_now and a.morning > p_now - interval '30 minutes'
    union all
    select a.user_id, a.member_id, 'digest', null, null, null, a.day, a.morning
      from adults a
     where a.mode = 'digest' and a.morning <= p_now and a.morning > p_now - interval '30 minutes'
       and (exists (select 1 from private.adult_occurrences(
                      a.user_id, a.morning, (a.day + 1)::timestamp at time zone a.time_zone, p_now) o
                     where not o.is_all_day)
         or exists (select 1 from private.adult_occurrences(
                      a.user_id, a.day::timestamp at time zone 'UTC', (a.day + 1)::timestamp at time zone 'UTC', p_now) o
                     where o.is_all_day))
  )
  select d.user_id, d.member_id, d.kind, d.root_event_id, d.occurrence_date, d.day, d.due_at from due d
   where not exists (
     select 1 from private.reminder_alerts x
      where x.user_id = d.user_id and x.kind = d.kind
        and case when d.kind = 'digest' then x.local_date = d.day
                 else x.root_event_id = d.root_event_id
                      and (x.occurrence_date is not distinct from d.occurrence_date
                           or (x.occurrence_date is null and d.is_first)) end);
$$;

-- "Following" and most "all" edits continue a series under a new row, or on shifted dates. Copy the
-- alerts from the split date on, so an occurrence that has alerted does not alert again.
create function private.carry_reminder_alerts(
  p_from uuid, p_to uuid, p_split date, p_shift int, p_is_series boolean)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into private.reminder_alerts
    (user_id, member_id, kind, root_event_id, occurrence_date, local_date, due_at)
  select x.user_id, x.member_id, x.kind, p_to,
         case when p_is_series then x.occurrence_date + p_shift end, x.local_date, x.due_at
    from private.reminder_alerts x
   where x.kind = 'event'
     and x.root_event_id = p_from
     and x.occurrence_date >= p_split
     and (p_is_series or x.occurrence_date = p_split)
  on conflict do nothing;
$$;

revoke all on function
  private.check_reminder_time_zone(),
  private.has_live_device(uuid),
  private.adult_occurrences(uuid, timestamptz, timestamptz, timestamptz),
  private.due_reminders(timestamptz),
  private.carry_reminder_alerts(uuid, uuid, date, int, boolean)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- public.edit_event_occurrence: the body of 20261206200000 plus one call at the end.
-- ---------------------------------------------------------------------------

create or replace function public.edit_event_occurrence(
  p_event_id uuid,
  p_occurrence_date date,
  p_scope text,
  p_title text,
  p_description text,
  p_location text,
  p_start timestamptz,
  p_end timestamptz,
  p_is_all_day boolean,
  p_visibility text,
  p_repeat_rule text,
  p_repeat_until date,
  p_repeat_time_zone text,
  p_member_ids uuid[])
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  m public.events%rowtype;
  anchor date;
  ov public.events%rowtype;
  members uuid[] := coalesce(p_member_ids, '{}'::uuid[]);
  new_cal text;
  new_tz text;
  new_until date;
  split date;
  shift int;
  new_start timestamptz;
  new_end timestamptz;
  new_anchor date;
  local_tz text;
  base_start timestamptz;
  base_end timestamptz;
  ov_s timestamp;
  ov_e timestamp;
  p_s timestamp;
  p_e timestamp;
  gen_s timestamp;
  gen_e timestamp;
  keep_date date;
  kept uuid;
  holder uuid;
  nm public.events%rowtype;
  later record;
begin
  if p_scope is null or p_scope not in ('this', 'following', 'all') then
    raise exception 'invalid_scope' using errcode = 'P0001';
  end if;

  m := private.lock_series_for_caller(p_event_id, p_occurrence_date);

  if p_visibility is distinct from m.visibility and m.created_by <> uid then
    raise exception 'visibility_creator_only' using errcode = 'P0001';
  end if;

  select * into ov
    from public.events e
   where e.series_id = m.id and e.occurrence_date = p_occurrence_date;
  if found and ov.is_cancelled then
    raise exception 'occurrence_cancelled' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from unnest(members) as mid
     where not exists (
       select 1 from public.family_members fm
        where fm.id = mid and fm.family_id = m.family_id)) then
    raise exception 'invalid_member' using errcode = 'P0001';
  end if;

  anchor := private.series_anchor(m.start_time, m.is_all_day, m.repeat_time_zone);
  new_cal := case when p_visibility = 'family' then 'family' else 'personal' end;

  -- -------------------------------------------------------------- this
  if p_scope = 'this' then
    if p_visibility is distinct from m.visibility
       or (p_repeat_rule is not null
           and (p_repeat_rule, p_repeat_until) is distinct from (m.repeat_rule, m.repeat_until)) then
      raise exception 'scope_this_series_fields' using errcode = 'P0001';
    end if;

    if ov.id is not null then
      update public.events e
         set title = p_title, description = p_description, location = p_location,
             start_time = p_start, end_time = p_end, is_all_day = p_is_all_day
       where e.id = ov.id;
      holder := ov.id;
    else
      insert into public.events (
        family_id, created_by, title, description, location, start_time, end_time,
        is_all_day, visibility, calendar_type, series_id, occurrence_date)
      values (
        m.family_id, m.created_by, p_title, p_description, p_location, p_start, p_end,
        p_is_all_day, m.visibility, m.calendar_type, m.id, p_occurrence_date)
      returning id into holder;
    end if;

    delete from public.event_assignments a where a.event_id = holder;
    insert into public.event_assignments (event_id, family_member_id, family_id)
    select distinct holder, mid, m.family_id from unnest(members) as mid;
    return m.id;
  end if;

  -- -------------------------------------------------------------- following / all
  if p_scope = 'following' then
    split := p_occurrence_date;
  else
    split := private.first_series_date_on_or_after(
      m.repeat_rule, anchor, m.repeat_until,
      (pg_catalog.now() at time zone m.repeat_time_zone)::date);
    if split is not null and not m.is_all_day
       and private.shift_days(m.start_time, split - anchor, m.repeat_time_zone, false)
           < pg_catalog.now() then
      split := private.first_series_date_on_or_after(
        m.repeat_rule, anchor, m.repeat_until, split + 1);
    end if;
    if split is null then
      raise exception 'series_ended' using errcode = 'P0001';
    end if;
  end if;

  -- A series keeps the zone it was created in (spec criterion 4), whatever zone the editor is
  -- in: p_repeat_time_zone is not used for an existing series (review F3).
  new_tz := case when p_repeat_rule is null then null else m.repeat_time_zone end;
  new_until := case when p_repeat_rule is null then null else p_repeat_until end;

  -- The times the series takes (review F2). The form shows a one-off change's own times, so for
  -- an occurrence with a one-off change, each of the start date, the start time and the length
  -- that the person left as the one-off had it falls back to the occurrence the rule generates:
  -- a title-only edit on a one-off moved to Wednesday leaves a Tuesday series on Tuesday. What
  -- they changed applies as entered. All-day changes and mixed kinds use the entered times.
  base_start := p_start;
  base_end := p_end;
  if ov.id is not null and ov.is_all_day = m.is_all_day and p_is_all_day = m.is_all_day then
    local_tz := case when m.is_all_day then 'UTC' else m.repeat_time_zone end;
    ov_s := ov.start_time at time zone local_tz;
    ov_e := ov.end_time at time zone local_tz;
    p_s := p_start at time zone local_tz;
    p_e := p_end at time zone local_tz;
    gen_s := private.shift_days(m.start_time, p_occurrence_date - anchor, m.repeat_time_zone, m.is_all_day)
             at time zone local_tz;
    gen_e := private.shift_days(m.end_time, p_occurrence_date - anchor, m.repeat_time_zone, m.is_all_day)
             at time zone local_tz;
    base_start := (
      (case when p_s::date = ov_s::date then gen_s::date else p_s::date end)
      + (case when p_s::time = ov_s::time then gen_s::time else p_s::time end)
    ) at time zone local_tz;
    base_end := (
      (base_start at time zone local_tz)
      + (case when p_e - p_s = ov_e - ov_s then gen_e - gen_s else p_e - p_s end)
    ) at time zone local_tz;
  end if;

  shift := split - p_occurrence_date;
  new_start := private.shift_days(base_start, shift, coalesce(new_tz, m.repeat_time_zone), p_is_all_day);
  new_end := private.shift_days(base_end, shift, coalesce(new_tz, m.repeat_time_zone), p_is_all_day);
  new_anchor := private.series_anchor(new_start, p_is_all_day, coalesce(new_tz, 'UTC'));

  if split = anchor then
    -- Nothing earlier to keep: update the series in place. Drop the edited occurrence's own
    -- override and every override the new rule no longer produces (D-27), then update.
    delete from public.events o
     where o.series_id = m.id
       and (o.occurrence_date = p_occurrence_date
            or p_repeat_rule is null
            or not private.is_series_date(p_repeat_rule, new_anchor, new_until, o.occurrence_date));

    update public.events e
       set title = p_title, description = p_description, location = p_location,
           start_time = new_start, end_time = new_end, is_all_day = p_is_all_day,
           visibility = p_visibility, calendar_type = new_cal,
           repeat_rule = p_repeat_rule, repeat_until = new_until, repeat_time_zone = new_tz
     where e.id = m.id;
    holder := m.id;
  else
    -- Split: a new series (or event) from `split` on with the new values.
    insert into public.events (
      family_id, created_by, title, description, location, start_time, end_time, is_all_day,
      visibility, calendar_type, repeat_rule, repeat_until, repeat_time_zone)
    values (
      m.family_id, m.created_by, p_title, p_description, p_location, new_start, new_end,
      p_is_all_day, p_visibility, new_cal, p_repeat_rule, new_until, new_tz)
    returning * into nm;
    holder := nm.id;

    for later in
      select e.id, e.occurrence_date
        from public.events e
       where e.series_id = m.id and e.occurrence_date >= split
       order by e.occurrence_date
    loop
      if later.occurrence_date <> p_occurrence_date
         and p_repeat_rule is not null
         and private.is_series_date(p_repeat_rule, new_anchor, new_until, later.occurrence_date) then
        perform private.move_override(later.id, nm);
      else
        delete from public.events e where e.id = later.id;
      end if;
    end loop;

    update public.events e set repeat_until = split - 1 where e.id = m.id;
  end if;

  delete from public.event_assignments a where a.event_id = holder;
  insert into public.event_assignments (event_id, family_member_id, family_id)
  select distinct holder, mid, m.family_id from unnest(members) as mid;

  -- The edited occurrence had a one-off change that still differs from the series it now belongs
  -- to: it stays a one-off change there, with the new values (review F2).
  if ov.id is not null and p_repeat_rule is not null and p_occurrence_date >= split
     and (p_start, p_end) is distinct from (base_start, base_end) then
    keep_date := private.series_anchor(base_start, p_is_all_day, coalesce(new_tz, 'UTC'));
    if private.is_series_date(p_repeat_rule, new_anchor, new_until, keep_date)
       and not exists (
         select 1 from public.events e where e.series_id = holder and e.occurrence_date = keep_date) then
      insert into public.events (
        family_id, created_by, title, description, location, start_time, end_time,
        is_all_day, visibility, calendar_type, series_id, occurrence_date)
      values (
        m.family_id, m.created_by, p_title, p_description, p_location, p_start, p_end,
        p_is_all_day, p_visibility, new_cal, holder, keep_date)
      returning id into kept;
      insert into public.event_assignments (event_id, family_member_id, family_id)
      select distinct kept, mid, m.family_id from unnest(members) as mid;
    end if;
  end if;

  -- T24 (#79): a date that has already alerted does not alert again under its new series or date.
  perform private.carry_reminder_alerts(m.id, holder, split, new_anchor - split, p_repeat_rule is not null);
  return holder;
end;
$$;
