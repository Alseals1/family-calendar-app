-- T24 (#79): the device side of reminders (PRD D-37 to D-39). docs/plan.md section 4 "Reminders".
--
--   public.register_push_device(p_endpoint, p_time_zone) returns void
--       "Turn on for this device". The caller must be a family adult.
--   public.refresh_push_device(p_endpoint, p_time_zone) returns boolean
--       The app opened on a device that was on. Moves it to the current session, for the same adult
--       only, so signing in again resumes reminders and another adult never inherits them.
--   public.remove_push_device(p_endpoint) returns void
--       "Turn off on this device". Own devices only.
--   public.take_my_reminders() returns table (...)
--       What this device has not shown yet: ids and dates. The app reads the event text separately,
--       as the signed-in adult, under RLS.
--
-- All four are for `authenticated` only. The user comes from auth.uid() and the session from the
-- token's session_id, never from an argument. They are security definer because the two private
-- tables have no grants.
--
-- Hardening: search_path is pinned to empty and every name is schema-qualified; execute is revoked
-- from public, anon and authenticated, then granted per function.
--
-- Errors (message = stable key; never shown raw):
--   42501 not authenticated      no user, or no session in the token
--   P0001 no_family              register: the caller is not an adult of a family
--   23514 invalid_time_zone      not an IANA zone name (reminder_settings trigger)
--   23514 (constraint)           register: not the address of a known push service

-- A carried alert (an edit moved the series) keeps "once" true but is not news for a device.
alter table private.reminder_alerts add column is_carried boolean not null default false;

create or replace function private.carry_reminder_alerts(
  p_from uuid, p_to uuid, p_split date, p_shift int, p_is_series boolean)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into private.reminder_alerts
    (user_id, member_id, kind, root_event_id, occurrence_date, local_date, due_at, is_carried)
  select x.user_id, x.member_id, x.kind, p_to,
         case when p_is_series then x.occurrence_date + p_shift end, x.local_date, x.due_at, true
    from private.reminder_alerts x
   where x.kind = 'event'
     and x.root_event_id = p_from
     and x.occurrence_date >= p_split
     and (p_is_series or x.occurrence_date = p_split)
  on conflict do nothing;
$$;

-- The sign-in session of the caller's token. An error when there is no user or no session.
create function private.my_session_id()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sid uuid := nullif((select auth.jwt()) ->> 'session_id', '')::uuid;
begin
  if (select auth.uid()) is null or sid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return sid;
end;
$$;

create function public.register_push_device(p_endpoint text, p_time_zone text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  sid uuid := private.my_session_id();
begin
  if private.my_family_id() is null then
    raise exception 'no_family' using errcode = 'P0001';
  end if;

  -- One browser is one address and one session: whoever had either before is replaced.
  delete from private.push_devices d where d.endpoint = p_endpoint or d.session_id = sid;
  insert into private.push_devices (user_id, session_id, endpoint, last_alert_id)
  values (uid, sid, p_endpoint, coalesce((select max(a.id) from private.reminder_alerts a), 0));

  delete from private.push_devices d
   where d.user_id = uid
     and d.id not in (
       select k.id from private.push_devices k
        where k.user_id = uid
        order by k.created_at desc, k.session_id = sid desc
        limit 10);

  insert into public.reminder_settings as r (user_id, time_zone) values (uid, p_time_zone)
  on conflict (user_id) do update set time_zone = excluded.time_zone;
end;
$$;

create function public.refresh_push_device(p_endpoint text, p_time_zone text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  sid uuid := private.my_session_id();
  device private.push_devices%rowtype;
begin
  select * into device from private.push_devices d
   where d.endpoint = p_endpoint and d.user_id = uid
     for update;
  if not found then
    return false;
  end if;

  if device.session_id <> sid then
    delete from private.push_devices d where d.session_id = sid;
    -- What alerted while this device was signed out is over: do not show it late.
    update private.push_devices d
       set session_id = sid,
           last_alert_id = greatest(d.last_alert_id, (select coalesce(max(a.id), 0) from private.reminder_alerts a))
     where d.id = device.id;
  end if;
  update private.push_devices d set seen_at = now() where d.id = device.id;

  update public.reminder_settings r set time_zone = p_time_zone
   where r.user_id = uid and r.time_zone <> p_time_zone;
  return true;
end;
$$;

create function public.remove_push_device(p_endpoint text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.my_session_id();
  delete from private.push_devices d
   where d.endpoint = p_endpoint and d.user_id = (select auth.uid());
end;
$$;

create function public.take_my_reminders()
returns table (kind text, root_event_id uuid, occurrence_date date, local_date date, due_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  device private.push_devices%rowtype;
  newest bigint;
begin
  select * into device from private.push_devices d
   where d.session_id = private.my_session_id() and d.user_id = uid
     for update;
  if not found then
    return;
  end if;

  select coalesce(max(a.id), 0) into newest from private.reminder_alerts a where a.user_id = uid;
  update private.push_devices d
     set last_alert_id = greatest(d.last_alert_id, newest), seen_at = now()
   where d.id = device.id;

  -- A push waits at most 4 hours for a phone that is offline; anything older than 5 is not news.
  return query
    select a.kind, a.root_event_id, a.occurrence_date, a.local_date, a.due_at
      from private.reminder_alerts a
     where a.user_id = uid
       and a.id > device.last_alert_id
       and a.id <= newest
       and not a.is_carried
       and a.created_at > now() - interval '5 hours'
     order by a.id;
end;
$$;

revoke all on function private.my_session_id() from public, anon, authenticated;
revoke all on function
  public.register_push_device(text, text),
  public.refresh_push_device(text, text),
  public.remove_push_device(text),
  public.take_my_reminders()
from public, anon, authenticated;
grant execute on function
  public.register_push_device(text, text),
  public.refresh_push_device(text, text),
  public.remove_push_device(text),
  public.take_my_reminders()
to authenticated;
