-- T21 (#76): recurring events (PRD EVT-9; D-20, D-24, D-27). docs/plan.md section 4
-- "Recurring events".
--
-- Storage: a master row plus override rows, all in public.events, expanded on read.
--   * Master: an ordinary event with repeat_rule ('weekly' | 'monthly'), an optional inclusive
--     repeat_until date and repeat_time_zone (IANA). Its start_time / end_time is the first
--     occurrence. Timed occurrences keep the master's wall-clock time in repeat_time_zone;
--     all-day occurrences are midnight-UTC date ranges (D-08).
--   * Override: an event with series_id (the master) and occurrence_date (the occurrence's
--     date under the rule: local date in the master's zone, UTC date for all-day). It holds
--     a full copy of that one occurrence and its own assignments. is_cancelled marks a
--     cancelled occurrence (D-20: it stays on the calendar, labelled). One per date.
--
-- Privacy (PRD section 4): an override always carries its master's created_by, visibility and
-- calendar_type (trigger below; a visibility change on the master is copied to every override
-- in the same statement). So the existing events and event_assignments policies cover
-- overrides unchanged, and an occurrence can never be more visible than its series.
--
-- Scoped edits and deletes go through two security definer RPCs (edit_event_occurrence,
-- delete_event_occurrence), built like remove_member / leave_family: the user comes from
-- auth.uid(), the target is looked up only inside the caller's family, a private series that
-- is not the caller's is "not found", EVT-8 / D-03 rights are spelled out, the master is
-- locked `for update`, and errors are stable keys. They are needed because the other adult
-- may write an override of a Family series that must carry the creator's created_by
-- (events_insert_own refuses that), and because a split is several writes that must be atomic.
--
-- Errors (message = stable key the app maps to copy; never shown raw):
--   42501 not authenticated        no user in the JWT
--   42501 not_family_adult         the caller is not an adult of a family
--   P0001 invalid_scope            scope is not this / following / all
--   P0001 event_not_found          no such event in the caller's family, or a private series
--                                  that is not the caller's (no existence leak)
--   P0001 not_an_occurrence        the event is not part of a series, or the date is not one
--                                  of the series' dates
--   P0001 forbidden                the caller may not edit this series (EVT-8, D-03)
--   P0001 visibility_creator_only  only the creator changes a series' visibility
--   P0001 scope_this_series_fields "this" scope with a changed visibility or repeat
--   P0001 occurrence_cancelled     editing a cancelled occurrence (no restore in #76)
--   P0001 series_ended             "all" when every occurrence has already started
--   P0001 invalid_member           an assignment names someone outside the caller's family
--   23514 invalid_time_zone        repeat_time_zone is not an IANA zone name
--   23514 repeat_until_before_start
--   23514 occurrence_too_long      an override longer than its rule allows (7 / 28 days)
--   23514 series_mismatch          an override that does not match its master
--   23514 not_an_occurrence        (trigger) an override on a date the rule does not produce

-- ---------------------------------------------------------------------------
-- Columns and checks. Existing rows get nulls and is_cancelled = false, which satisfy every
-- check below.
-- ---------------------------------------------------------------------------

alter table public.events
  add column repeat_rule text null
    constraint events_repeat_rule_check check (repeat_rule in ('weekly', 'monthly')),
  add column repeat_until date null,
  add column repeat_time_zone text null,
  add column series_id uuid null,
  add column occurrence_date date null,
  add column is_cancelled boolean not null default false;

alter table public.events
  add constraint events_series_fk
    foreign key (series_id, family_id)
    references public.events (id, family_id) on delete cascade,
  add constraint events_series_occurrence_key unique (series_id, occurrence_date),
  add constraint events_repeat_zone_with_rule
    check ((repeat_rule is null) = (repeat_time_zone is null)),
  add constraint events_repeat_until_with_rule
    check (repeat_until is null or repeat_rule is not null),
  add constraint events_series_with_occurrence_date
    check ((series_id is null) = (occurrence_date is null)),
  add constraint events_override_not_repeating
    check (series_id is null or repeat_rule is null),
  add constraint events_cancelled_only_override
    check (not is_cancelled or series_id is not null),
  -- Occurrences of one series never overlap (spec criterion 3).
  add constraint events_weekly_max_7_days
    check (repeat_rule is distinct from 'weekly' or end_time - start_time <= interval '7 days'),
  add constraint events_monthly_max_28_days
    check (repeat_rule is distinct from 'monthly' or end_time - start_time <= interval '28 days');

create index events_family_series_idx on public.events (family_id, series_id);
create index events_family_repeat_idx on public.events (family_id, repeat_rule)
  where repeat_rule is not null;

-- ---------------------------------------------------------------------------
-- Helpers (private; execute revoked from everyone; used only by the triggers and RPCs
-- below, which are security definer). The TypeScript twin is src/lib/events/recurrence.ts;
-- both are tested with the same vectors (13_recurring_schema, recurrence.test.ts).
-- ---------------------------------------------------------------------------

-- The series' anchor date: the local date of the first start in its zone; UTC for all-day.
create function private.series_anchor(p_start timestamptz, p_is_all_day boolean, p_tz text)
returns date
language sql
stable
set search_path = ''
as $$
  select case
    when p_is_all_day then (p_start at time zone 'UTC')::date
    else (p_start at time zone p_tz)::date
  end;
$$;

-- Is `d` a date the rule produces? Weekly: the anchor's weekday every week. Monthly: the
-- anchor's day of the month; a month without that day is skipped (D-27). `until` inclusive.
create function private.is_series_date(p_rule text, p_anchor date, p_until date, p_d date)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_d >= p_anchor
    and (p_until is null or p_d <= p_until)
    and case p_rule
      when 'weekly' then (p_d - p_anchor) % 7 = 0
      when 'monthly' then extract(day from p_d) = extract(day from p_anchor)
      else false
    end,
    false);
$$;

-- The first date on or after `d` that the rule produces, or null when there is none.
create function private.first_series_date_on_or_after(
  p_rule text, p_anchor date, p_until date, p_d date)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  from_d date := greatest(p_d, p_anchor);
  anchor_day int := extract(day from p_anchor)::int;
  month_start date;
  candidate date;
  result date;
begin
  if p_rule = 'weekly' then
    result := p_anchor + (ceil((from_d - p_anchor) / 7.0)::int * 7);
  elsif p_rule = 'monthly' then
    month_start := date_trunc('month', from_d)::date;
    -- A day 29..31 appears at least once in any 12 months; 48 is a safe bound.
    for i in 0..48 loop
      candidate := (month_start + make_interval(months => i))::date + (anchor_day - 1);
      if extract(day from candidate)::int = anchor_day and candidate >= from_d then
        result := candidate;
        exit;
      end if;
    end loop;
  end if;
  if result is null or (p_until is not null and result > p_until) then
    return null;
  end if;
  return result;
end;
$$;

-- Move a start or end by `p_days` days: on the wall clock in `p_tz` for timed events (so
-- 17:00 stays 17:00 across daylight saving time), on the UTC calendar for all-day events.
create function private.shift_days(p_ts timestamptz, p_days int, p_tz text, p_is_all_day boolean)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case
    when p_is_all_day or p_tz is null
      then ((p_ts at time zone 'UTC') + make_interval(days => p_days)) at time zone 'UTC'
    else ((p_ts at time zone p_tz) + make_interval(days => p_days)) at time zone p_tz
  end;
$$;

revoke all on function
  private.series_anchor(timestamptz, boolean, text),
  private.is_series_date(text, date, date, date),
  private.first_series_date_on_or_after(text, date, date, date),
  private.shift_days(timestamptz, int, text, boolean)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Trigger: a master has a real zone and an end on or after its start; an override matches its
-- master and falls on one of its dates; a master never changes in a way that leaves an
-- override off its rule. Security definer so it can read the master and call the helpers
-- whoever writes the row (RLS has already decided whether they may write it).
-- ---------------------------------------------------------------------------

create function private.check_series_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.events%rowtype;
  anchor date;
begin
  if tg_op = 'UPDATE'
     and (new.series_id is distinct from old.series_id
          or new.occurrence_date is distinct from old.occurrence_date) then
    raise exception 'series_mismatch' using errcode = '23514';
  end if;

  if new.repeat_rule is not null then
    if (tg_op = 'INSERT' or new.repeat_time_zone is distinct from old.repeat_time_zone)
       and not exists (
         select 1 from pg_catalog.pg_timezone_names z where z.name = new.repeat_time_zone) then
      raise exception 'invalid_time_zone' using errcode = '23514';
    end if;
    anchor := private.series_anchor(new.start_time, new.is_all_day, new.repeat_time_zone);
    if new.repeat_until is not null and new.repeat_until < anchor then
      raise exception 'repeat_until_before_start' using errcode = '23514';
    end if;
  end if;

  -- A master that changes its rule, anchor or end must not leave an override off the rule.
  if tg_op = 'UPDATE' and old.repeat_rule is not null
     and (new.repeat_rule is distinct from old.repeat_rule
          or new.repeat_until is distinct from old.repeat_until
          or new.repeat_time_zone is distinct from old.repeat_time_zone
          or new.start_time is distinct from old.start_time
          or new.is_all_day is distinct from old.is_all_day)
     and exists (
       select 1 from public.events o
        where o.series_id = new.id
          and not private.is_series_date(new.repeat_rule, anchor, new.repeat_until, o.occurrence_date)) then
    raise exception 'series_mismatch' using errcode = '23514';
  end if;

  if new.series_id is not null then
    select * into m from public.events e where e.id = new.series_id;
    if not found or m.repeat_rule is null or m.family_id <> new.family_id
       or m.created_by <> new.created_by
       or m.visibility <> new.visibility
       or m.calendar_type <> new.calendar_type then
      raise exception 'series_mismatch' using errcode = '23514';
    end if;
    if not private.is_series_date(
         m.repeat_rule,
         private.series_anchor(m.start_time, m.is_all_day, m.repeat_time_zone),
         m.repeat_until,
         new.occurrence_date) then
      raise exception 'not_an_occurrence' using errcode = '23514';
    end if;
    if new.end_time - new.start_time
       > (case m.repeat_rule when 'weekly' then interval '7 days' else interval '28 days' end) then
      raise exception 'occurrence_too_long' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger events_check_series
  before insert or update on public.events
  for each row execute function private.check_series_row();

-- A visibility change on a master is copied to every override in the same statement.
create function private.sync_series_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.events o
     set visibility = new.visibility,
         calendar_type = new.calendar_type
   where o.series_id = new.id;
  return null;
end;
$$;

create trigger events_sync_series_visibility
  after update of visibility, calendar_type on public.events
  for each row
  when (new.repeat_rule is not null
        and (old.visibility is distinct from new.visibility
             or old.calendar_type is distinct from new.calendar_type))
  execute function private.sync_series_visibility();

revoke all on function
  private.check_series_row(),
  private.sync_series_visibility()
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Shared lookup for both RPCs: the caller's family, the master (locked), and the rights.
-- ---------------------------------------------------------------------------

create function private.lock_series_for_caller(p_event_id uuid, p_occurrence_date date)
returns public.events
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  fid uuid;
  target public.events%rowtype;
  m public.events%rowtype;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select fm.family_id into fid
    from public.family_members fm
   where fm.user_id = uid and fm.member_type = 'adult';
  if fid is null then
    raise exception 'not_family_adult' using errcode = '42501';
  end if;

  select * into target from public.events e where e.id = p_event_id and e.family_id = fid;
  if not found then
    raise exception 'event_not_found' using errcode = 'P0001';
  end if;

  select * into m
    from public.events e
   where e.id = coalesce(target.series_id, target.id)
     for update;

  -- No existence leak: someone else's private series does not exist for the caller.
  if m.visibility = 'private' and m.created_by <> uid then
    raise exception 'event_not_found' using errcode = 'P0001';
  end if;
  if m.repeat_rule is null
     or p_occurrence_date is null
     or (target.series_id is not null and target.occurrence_date <> p_occurrence_date)
     or not private.is_series_date(
          m.repeat_rule,
          private.series_anchor(m.start_time, m.is_all_day, m.repeat_time_zone),
          m.repeat_until,
          p_occurrence_date) then
    raise exception 'not_an_occurrence' using errcode = 'P0001';
  end if;
  -- EVT-8 / D-03: the creator, or any adult for a Family series.
  if m.created_by <> uid and m.visibility <> 'family' then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return m;
end;
$$;

-- Copy an override under a new master (same date, same fields and assignments) and delete the
-- old one, so series_id never changes in place.
create function private.move_override(p_override uuid, p_new_master public.events)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  copied uuid;
begin
  insert into public.events (
    family_id, created_by, title, description, location, start_time, end_time, is_all_day,
    visibility, calendar_type, series_id, occurrence_date, is_cancelled)
  select o.family_id, p_new_master.created_by, o.title, o.description, o.location,
         o.start_time, o.end_time, o.is_all_day, p_new_master.visibility,
         p_new_master.calendar_type, p_new_master.id, o.occurrence_date, o.is_cancelled
    from public.events o
   where o.id = p_override
  returning id into copied;

  insert into public.event_assignments (event_id, family_member_id, family_id)
  select copied, a.family_member_id, a.family_id
    from public.event_assignments a
   where a.event_id = p_override;

  delete from public.events o where o.id = p_override;
end;
$$;

revoke all on function
  private.lock_series_for_caller(uuid, date),
  private.move_override(uuid, public.events)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- public.edit_event_occurrence
--
-- p_event_id: the master or an override; p_occurrence_date: the occurrence's date under the
-- rule. p_title .. p_member_ids: the edited occurrence as the form sent it. Scopes:
--   this       Only this occurrence (an override is created or updated). Visibility must
--              stay the series'; p_repeat_rule must be null or equal to the series' rule and
--              end date (scope_this_series_fields).
--   following  Earlier occurrences keep their values; the series ends the day before, and a
--              new series (or single event, when p_repeat_rule is null) starts here with the
--              new values. On the first occurrence, the series is updated in place.
--   all        Occurrences that started before now keep their values (an all-day one counts
--              as past when its date is before today in the series' zone); the rest take the
--              new values, moved by the same number of days the edit moved this occurrence.
-- In both "following" and "all", a later override (one-off change or cancellation) is kept
-- when the new series still falls on its date and dropped otherwise (D-27); the edited
-- occurrence's own override is replaced by the new values.
-- Returns the id of the series (or event) that now holds the occurrence.
-- ---------------------------------------------------------------------------

create function public.edit_event_occurrence(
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

  new_tz := case when p_repeat_rule is null then null
                 else coalesce(p_repeat_time_zone, m.repeat_time_zone) end;
  new_until := case when p_repeat_rule is null then null else p_repeat_until end;
  shift := split - p_occurrence_date;
  new_start := private.shift_days(p_start, shift, coalesce(new_tz, m.repeat_time_zone), p_is_all_day);
  new_end := private.shift_days(p_end, shift, coalesce(new_tz, m.repeat_time_zone), p_is_all_day);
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
  return holder;
end;
$$;

-- ---------------------------------------------------------------------------
-- public.delete_event_occurrence (D-20, D-27)
--   this       The occurrence becomes cancelled: it stays on the calendar, labelled. A
--              cancelled override keeps the occurrence's fields and assignments.
--   following  The series ends the day before; this and later occurrences disappear (with
--              their overrides). On the first occurrence, the whole series is deleted.
--   all        The whole series is deleted, past occurrences and overrides included.
-- ---------------------------------------------------------------------------

create function public.delete_event_occurrence(
  p_event_id uuid,
  p_occurrence_date date,
  p_scope text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  m public.events%rowtype;
  anchor date;
  ov public.events%rowtype;
  holder uuid;
begin
  if p_scope is null or p_scope not in ('this', 'following', 'all') then
    raise exception 'invalid_scope' using errcode = 'P0001';
  end if;

  m := private.lock_series_for_caller(p_event_id, p_occurrence_date);
  anchor := private.series_anchor(m.start_time, m.is_all_day, m.repeat_time_zone);

  if p_scope = 'all' or (p_scope = 'following' and p_occurrence_date = anchor) then
    delete from public.events e where e.id = m.id;
    return;
  end if;

  if p_scope = 'following' then
    delete from public.events o
     where o.series_id = m.id and o.occurrence_date >= p_occurrence_date;
    update public.events e set repeat_until = p_occurrence_date - 1 where e.id = m.id;
    return;
  end if;

  select * into ov
    from public.events e
   where e.series_id = m.id and e.occurrence_date = p_occurrence_date;
  if found then
    update public.events e set is_cancelled = true where e.id = ov.id;
    return;
  end if;

  insert into public.events (
    family_id, created_by, title, description, location, start_time, end_time, is_all_day,
    visibility, calendar_type, series_id, occurrence_date, is_cancelled)
  values (
    m.family_id, m.created_by, m.title, m.description, m.location,
    private.shift_days(m.start_time, p_occurrence_date - anchor, m.repeat_time_zone, m.is_all_day),
    private.shift_days(m.end_time, p_occurrence_date - anchor, m.repeat_time_zone, m.is_all_day),
    m.is_all_day, m.visibility, m.calendar_type, m.id, p_occurrence_date, true)
  returning id into holder;

  insert into public.event_assignments (event_id, family_member_id, family_id)
  select holder, a.family_member_id, a.family_id
    from public.event_assignments a
   where a.event_id = m.id;
end;
$$;

revoke all on function
  public.edit_event_occurrence(uuid, date, text, text, text, text, timestamptz, timestamptz,
                               boolean, text, text, date, text, uuid[]),
  public.delete_event_occurrence(uuid, date, text)
from public, anon;

grant execute on function
  public.edit_event_occurrence(uuid, date, text, text, text, text, timestamptz, timestamptz,
                               boolean, text, text, date, text, uuid[]),
  public.delete_event_occurrence(uuid, date, text)
to authenticated;
