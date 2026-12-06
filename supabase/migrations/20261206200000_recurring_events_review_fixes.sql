-- T21 (#76), review round 1 on the recurring events migration (20261206190000).
--
-- F1  private.check_series_row(): a row that points at a series the writer cannot read gets
--     `series_mismatch` before any check that depends on the series, so a probe insert reveals
--     nothing about it: not whether it exists, nor its dates, nor its length limit (PRD section
--     4, spec criterion 16). "Cannot read" is the events_select_visible rule. Writes from a
--     session without a JWT role (migrations, tests as postgres) are not API callers and keep the
--     detailed errors.
-- F2  public.edit_event_occurrence(): "following" and "all" on an occurrence with a one-off
--     change take the series' times from what the person changed, not from the one-off's own
--     times, and the one-off stays a one-off change in the new series when it still differs.
-- F3  public.edit_event_occurrence(): an existing series always keeps the zone it was created in
--     (spec criterion 4); p_repeat_time_zone is not used for it.
-- F4  private.check_series_row(): the 7 / 28-day length of an override is measured on the wall
--     clock in the series' zone (UTC for all-day), so an exact-length occurrence across a
--     daylight saving change is allowed.
--
-- Both functions are replaced in place: same signatures, owners and grants.

create or replace function private.check_series_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.events%rowtype;
  anchor date;
  local_tz text;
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
    -- F1: a series the writer cannot read (events_select_visible) does not exist for them. This
    -- runs before RLS's insert check, so it must come before every check that reads the series.
    if not found
       or ((select auth.role()) is not null
           and not (private.is_family_adult(m.family_id)
                    and (m.created_by = (select auth.uid()) or m.visibility <> 'private'))) then
      raise exception 'series_mismatch' using errcode = '23514';
    end if;
    if m.repeat_rule is null or m.family_id <> new.family_id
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
    -- F4: on the wall clock, so 10:00 Monday to 10:00 Monday is 7 days across a DST change.
    local_tz := case when new.is_all_day then 'UTC' else m.repeat_time_zone end;
    if (new.end_time at time zone local_tz) - (new.start_time at time zone local_tz)
       > (case m.repeat_rule when 'weekly' then interval '7 days' else interval '28 days' end) then
      raise exception 'occurrence_too_long' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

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
  return holder;
end;
$$;
