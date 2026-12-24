-- T24 (#79): public.reminder_settings and the two private tables behind reminders.
-- Proves the defaults and checks, that an adult reads and writes only their own row (the other
-- adult of the family included), and that no API role can touch the device list or the alert log.
--
-- People (all made up): A = alex and B = sam, adults of F1.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sam@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#1a2b3c'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult', '#2b3c4d');

-- ---------------------------------------------------------------------------
-- Structure and privileges
-- ---------------------------------------------------------------------------

select columns_are('public', 'reminder_settings',
  array['user_id', 'mode', 'lead_minutes', 'morning_hour', 'time_zone', 'created_at', 'updated_at'],
  'reminder_settings has exactly its columns');
select ok((select relrowsecurity from pg_class where oid = 'public.reminder_settings'::regclass),
  'RLS is enabled on reminder_settings');
select policies_are('public', 'reminder_settings',
  array['reminder_settings_select_own', 'reminder_settings_insert_own', 'reminder_settings_update_own'],
  'reminder_settings has select, insert and update policies only');
select ok(
  not has_table_privilege('anon', 'public.reminder_settings', 'select, insert, update, delete, truncate')
  and not has_any_column_privilege('anon', 'public.reminder_settings', 'select, insert, update'),
  'anon has no privilege on reminder_settings');
select ok(not has_table_privilege('authenticated', 'public.reminder_settings', 'delete, truncate'),
  'authenticated cannot delete reminder_settings');

select ok((select bool_and(relrowsecurity) from pg_class
            where oid in ('private.push_devices'::regclass, 'private.reminder_alerts'::regclass)),
  'RLS is enabled on both private tables');
select is_empty(
  $$select policyname from pg_policies
     where schemaname = 'private' and tablename in ('push_devices', 'reminder_alerts')$$,
  'neither private table has a policy');
select is_empty(
  $$select r.role, t.tab from (values ('anon'), ('authenticated')) r(role),
       (values ('private.push_devices'), ('private.reminder_alerts')) t(tab)
     where has_table_privilege(r.role, t.tab, 'select, insert, update, delete, truncate')
        or has_any_column_privilege(r.role, t.tab, 'select, insert, update')$$,
  'no API role has a privilege on either private table');
select is_empty(
  $$select p.proname, r.role from pg_proc p, (values ('anon'), ('authenticated')) r(role)
     where p.pronamespace = 'private'::regnamespace
       and p.proname in ('has_live_device', 'adult_occurrences', 'due_reminders', 'carry_reminder_alerts',
                         'check_reminder_time_zone')
       and has_function_privilege(r.role, p.oid, 'execute')$$,
  'no API role can execute a reminder function');
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'private'::regnamespace
      and p.proname in ('has_live_device', 'adult_occurrences', 'due_reminders', 'carry_reminder_alerts',
                        'check_reminder_time_zone')
      and p.proconfig @> array['search_path=""']),
  5, 'every reminder function pins an empty search_path');

-- ---------------------------------------------------------------------------
-- A: own row
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$insert into public.reminder_settings (user_id) values ('00000000-0000-0000-0000-0000000000a1')$$,
  'A can create their own row');
select results_eq(
  $$select mode, lead_minutes::int, morning_hour::int, time_zone from public.reminder_settings$$,
  $$values ('off'::text, 30, 7, 'UTC'::text)$$,
  'a new row is off, 30 minutes, 7 AM, UTC');
select isnt_empty(
  $$update public.reminder_settings set mode = 'each', lead_minutes = 1440, morning_hour = 9,
      time_zone = 'America/New_York' returning user_id$$,
  'A can change their own row');
select throws_ok($$update public.reminder_settings set mode = 'weekly'$$, '23514', null, 'an unknown mode is refused');
select throws_ok($$update public.reminder_settings set lead_minutes = 15$$, '23514', null, 'an unknown lead time is refused');
select throws_ok($$update public.reminder_settings set morning_hour = 5$$, '23514', null, 'an unknown morning hour is refused');
select throws_ok($$update public.reminder_settings set time_zone = 'Mars/Base'$$, '23514', 'invalid_time_zone',
  'an unknown time zone is refused');
select throws_ok($$delete from public.reminder_settings$$, '42501', null, 'A cannot delete the row');
select throws_ok(
  $$insert into public.reminder_settings (user_id) values ('00000000-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'A cannot create a row for B');
select throws_ok(
  $$update public.reminder_settings set user_id = '00000000-0000-0000-0000-0000000000a2'$$,
  '42501', null, 'A cannot hand their row to B');

-- ---------------------------------------------------------------------------
-- B, the other adult of the family: A's choice does not exist
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is_empty($$select * from public.reminder_settings$$, 'B cannot see A''s row');
select is_empty($$update public.reminder_settings set mode = 'off' returning user_id$$, 'B cannot change A''s row');
select throws_ok(
  $$insert into public.reminder_settings (user_id) values ('00000000-0000-0000-0000-0000000000a1')
    on conflict (user_id) do update set mode = 'off'$$,
  '42501', null, 'B cannot overwrite A''s row with an upsert');
select throws_ok($$select * from private.push_devices$$, '42501', null, 'B cannot read the device list');
select throws_ok($$select * from private.reminder_alerts$$, '42501', null, 'B cannot read the alert log');
select throws_ok($$select * from private.due_reminders(now())$$, '42501', null, 'B cannot ask who is due');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$select * from public.reminder_settings$$, '42501', null, 'anon cannot read reminder settings');
select throws_ok(
  $$insert into public.reminder_settings (user_id) values ('00000000-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'anon cannot create reminder settings');
reset role;

select results_eq(
  $$select mode, lead_minutes::int, morning_hour::int, time_zone from public.reminder_settings
     where user_id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2')$$,
  $$values ('each'::text, 1440, 9, 'America/New_York'::text)$$,
  'nothing B or anon did changed A''s row');

-- ---------------------------------------------------------------------------
-- Device addresses: known push services only (the app checks again before sending)
-- ---------------------------------------------------------------------------

create function pg_temp.refused(p_endpoints text[]) returns text[] language plpgsql as $$
declare
  e text;
  bad text[] := '{}';
begin
  foreach e in array p_endpoints loop
    begin
      insert into private.push_devices (user_id, session_id, endpoint)
      values ('00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), e);
    exception when check_violation then
      bad := bad || e;
    end;
  end loop;
  return bad;
end;
$$;

select is(pg_temp.refused(array[
    'https://web.push.apple.com/QaBc-123', 'https://fcm.googleapis.com/fcm/send/abc:def',
    'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://wns2-by3p.notify.windows.com/w/?token=abc',
    'http://127.0.0.1:4123/push/1', 'http://localhost:4123/push/1']),
  '{}'::text[], 'the known push services and local test addresses are accepted');
create temp table bad_endpoints as select array[
    'https://example.test/push', 'https://push.apple.com.example.test/x', 'https://evilpush.apple.com/x',
    'https://user@web.push.apple.com/x', 'https://web.push.apple.com:8443/x', 'http://web.push.apple.com/x',
    'https://web.push.apple.com', 'https://10.0.0.1/x', 'http://127.0.0.1/x', 'http://127.0.0.1.example.test:80/x',
    'https://web.push.apple.com/a b', 'https://fcm.googleapis.com/' || repeat('a', 1024)] as list;
select is(pg_temp.refused((select list from bad_endpoints)), (select list from bad_endpoints),
  'look-alike hosts, credentials, ports, plain http, private addresses and long addresses are refused');
select throws_ok(
  $$insert into private.push_devices (user_id, session_id, endpoint)
    values ('00000000-0000-0000-0000-0000000000a2', gen_random_uuid(), 'https://web.push.apple.com/QaBc-123')$$,
  '23505', null, 'an address belongs to one device');

-- ---------------------------------------------------------------------------
-- The alert log cannot hold the same alert twice
-- ---------------------------------------------------------------------------

insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type) values
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Dentist', '2030-01-02 10:00+00', '2030-01-02 11:00+00', 'private', 'personal');
create function pg_temp.log(p_kind text, p_event uuid, p_occurrence date, p_local date) returns void language sql as $$
  insert into private.reminder_alerts (user_id, member_id, kind, root_event_id, occurrence_date, local_date, due_at)
  values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', p_kind, p_event, p_occurrence, p_local, now());
$$;
select lives_ok($$select pg_temp.log('event', '00000000-0000-0000-0000-000000000e01', null, '2030-01-02')$$,
  'an event alert is logged');
select throws_ok($$select pg_temp.log('event', '00000000-0000-0000-0000-000000000e01', null, '2030-01-03')$$,
  '23505', null, 'the same event cannot be logged twice, even with no occurrence date');
select lives_ok($$select pg_temp.log('digest', null, null, '2030-01-02')$$, 'a digest is logged');
select throws_ok($$select pg_temp.log('digest', null, null, '2030-01-02')$$, '23505', null, 'one digest per local day');
select throws_ok($$select pg_temp.log('event', null, null, '2030-01-02')$$, '23514', null, 'an event alert needs its event');
select throws_ok($$select pg_temp.log('digest', null, null, null)$$, '23514', null, 'a digest needs its day');

delete from public.family_members where id = '00000000-0000-0000-0000-0000000000b1';
select is_empty($$select id from private.reminder_alerts where user_id = '00000000-0000-0000-0000-0000000000a1'$$, 'leaving the family clears that adult''s alert log');

select * from finish();
rollback;
