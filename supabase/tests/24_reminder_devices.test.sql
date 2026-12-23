-- T24 (#79): a device and its reminders: register_push_device, refresh_push_device,
-- remove_push_device and take_my_reminders.
-- Proves that a device follows its adult and its sign-in session: another adult can neither take
-- over, remove nor read it (criterion 17), the cursor never hands the same alert out twice, and what
-- it hands out is ids and dates, never event text (criterion 12).
--
-- People (all made up): A = alex and B = sam, adults of F1; U = riley, no family.
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sam@example.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'riley@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#1a2b3c'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult', '#2b3c4d');
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type)
select ('00000000-0000-0000-0000-000000000e0' || n)::uuid, '00000000-0000-0000-0000-0000000000f1',
       '00000000-0000-0000-0000-0000000000a1', 'Event ' || n, now() + interval '1 hour', now() + interval '2 hours', 'private', 'personal'
  from generate_series(1, 5) n;

-- An alert for A, written as the sender does, `p_ago` ago.
create function pg_temp.log(p_event int, p_ago interval default '0') returns void language sql as $$
  insert into private.reminder_alerts (user_id, member_id, kind, root_event_id, due_at, created_at)
  values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'event',
          ('00000000-0000-0000-0000-000000000e0' || p_event)::uuid, now() - p_ago, now() - p_ago);
$$;
-- Signs one of the test's people in, on session number `p_session`.
create function pg_temp.sign_in(p_who text, p_session int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || p_who, 'role', 'authenticated',
    'session_id', '00000000-0000-0000-0000-00000000050' || p_session)::text, true);
$$;
create function pg_temp.taken() returns text[] language sql as $$
  select coalesce(array_agg(right(r.root_event_id::text, 1) order by r.root_event_id), '{}') from public.take_my_reminders() r;
$$;
create function pg_temp.devices() returns text[] language sql security definer as $$
  select coalesce(array_agg(right(d.user_id::text, 2) || ' ' || right(d.session_id::text, 1) || ' ' || split_part(d.endpoint, '/', 4)
                            order by d.endpoint), '{}')
    from private.push_devices d where d.endpoint like '%/t24-%';
$$;

-- ---------------------------------------------------------------------------
-- Structure and privileges
-- ---------------------------------------------------------------------------

select is_empty(
  $$select f.name, r.role
      from (values ('public.register_push_device(text, text)'), ('public.refresh_push_device(text, text)'),
                   ('public.remove_push_device(text)'), ('public.take_my_reminders()')) f(name),
           (values ('anon', false), ('public', false), ('authenticated', true)) r(role, allowed)
     where has_function_privilege(r.role, f.name, 'execute') <> r.allowed$$,
  'only authenticated can execute the four device functions');
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('register_push_device', 'refresh_push_device', 'remove_push_device', 'take_my_reminders')
      and p.prosecdef and p.proconfig @> array['search_path=""']),
  4, 'the four are security definer and pin an empty search_path');
select is(
  (select pg_get_function_result('public.take_my_reminders()'::regprocedure)),
  'TABLE(kind text, root_event_id uuid, occurrence_date date, local_date date, due_at timestamp with time zone)',
  'take_my_reminders returns ids and dates, no event text');

-- ---------------------------------------------------------------------------
-- Turning on
-- ---------------------------------------------------------------------------

select pg_temp.log(1);
set local role authenticated;

select pg_temp.sign_in('a4', 9);
select throws_ok($$select public.register_push_device('https://web.push.apple.com/t24-u', 'UTC')$$, 'P0001', 'no_family',
  'someone without a family cannot register a device');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.register_push_device('https://web.push.apple.com/t24-a', 'UTC')$$, '42501', null,
  'a token without a session cannot register a device');

select pg_temp.sign_in('a1', 1);
select throws_ok($$select public.register_push_device('https://example.test/t24-a', 'UTC')$$, '23514', null,
  'an address that is not a push service is refused');
select throws_ok($$select public.register_push_device('https://web.push.apple.com/t24-a', 'Mars/Base')$$, '23514', 'invalid_time_zone',
  'an unknown time zone is refused');
select is(pg_temp.devices(), '{}', 'none of these left a device');
select lives_ok($$select public.register_push_device('https://web.push.apple.com/t24-a', 'America/New_York')$$, 'A turns a device on');
select is(pg_temp.devices(), array['a1 1 t24-a'], 'the device belongs to A and A''s session');
select results_eq($$select mode, time_zone from public.reminder_settings$$,
  $$values ('off'::text, 'America/New_York'::text)$$, 'the time zone is saved, and the choice stays Off until A makes one');
select is(pg_temp.taken(), '{}', 'a new device does not show old alerts');

-- ---------------------------------------------------------------------------
-- Taking alerts
-- ---------------------------------------------------------------------------

reset role;
select pg_temp.log(2);
select pg_temp.log(3, '6 hours');
set local role authenticated;
select pg_temp.sign_in('a2', 2);
select is(pg_temp.taken(), '{}', 'B gets none of A''s alerts');
select pg_temp.sign_in('a2', 1);
select is(pg_temp.taken(), '{}', 'B gets none even with A''s session number');
select pg_temp.sign_in('a1', 3);
select is(pg_temp.taken(), '{}', 'A gets none in a browser where reminders are off');
select pg_temp.sign_in('a1', 1);
select is(pg_temp.taken(), array['2'], 'A''s device gets the new alert, and not one older than 5 hours');
select is(pg_temp.taken(), '{}', 'and never again');

-- Two devices: the one alert shows on both (criterion 10).
select pg_temp.sign_in('a1', 4);
select public.register_push_device('https://web.push.apple.com/t24-a-two', 'America/New_York');
reset role;
select pg_temp.log(4);
set local role authenticated;
select is(pg_temp.taken(), array['4'], 'the second device gets the alert');
select pg_temp.sign_in('a1', 1);
select is(pg_temp.taken(), array['4'], 'and so does the first');

-- An edit that moves a series copies its alerts (22_reminders_due): a copy is not news.
reset role;
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type, repeat_rule, repeat_time_zone)
select ('00000000-0000-0000-0000-000000000e0' || n)::uuid, '00000000-0000-0000-0000-0000000000f1',
       '00000000-0000-0000-0000-0000000000a1', 'Series ' || n, now(), now() + interval '1 hour', 'private', 'personal', 'weekly', 'UTC'
  from generate_series(6, 7) n;
insert into private.reminder_alerts (user_id, member_id, kind, root_event_id, occurrence_date, due_at)
values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'event',
        '00000000-0000-0000-0000-000000000e06', (now() at time zone 'UTC')::date, now());
set local role authenticated;
select is(pg_temp.taken(), array['6'], 'a series alert is handed out');
reset role;
select private.carry_reminder_alerts('00000000-0000-0000-0000-000000000e06', '00000000-0000-0000-0000-000000000e07',
  (now() at time zone 'UTC')::date, 0, true);
select is((select count(*)::int from private.reminder_alerts where root_event_id = '00000000-0000-0000-0000-000000000e07'), 1,
  'the alert is carried to the new series');
set local role authenticated;
select is(pg_temp.taken(), '{}', 'the carried copy is not shown again');

-- ---------------------------------------------------------------------------
-- Signing out and in again (criterion 17)
-- ---------------------------------------------------------------------------

select pg_temp.sign_in('a2', 5);
select is(public.refresh_push_device('https://web.push.apple.com/t24-a', 'UTC'), false, 'B signing in on A''s device does not take it over');
select is(pg_temp.devices(), array['a1 1 t24-a', 'a1 4 t24-a-two'], 'the device is still A''s, on A''s old session');
select is((select count(*)::int from public.reminder_settings), 0, 'and B gets no settings from it');
reset role;
select pg_temp.log(5);
set local role authenticated;
select pg_temp.sign_in('a1', 6);
select is(public.refresh_push_device('https://web.push.apple.com/t24-a', 'Europe/Berlin'), true, 'A signing in again resumes the device');
select is(pg_temp.devices(), array['a1 6 t24-a', 'a1 4 t24-a-two'], 'on the new session');
select is((select time_zone from public.reminder_settings), 'Europe/Berlin', 'with the device''s time zone now');
select is(pg_temp.taken(), '{}', 'what alerted while it was signed out does not show late');
select is(public.refresh_push_device('https://web.push.apple.com/t24-none', 'UTC'), false, 'an unknown address is not registered');
select is(public.refresh_push_device('https://web.push.apple.com/t24-a', 'Europe/Berlin'), true, 'a refresh on the same session is fine');
reset role;
delete from private.reminder_alerts where root_event_id = '00000000-0000-0000-0000-000000000e05';
select pg_temp.log(5);
set local role authenticated;
select is(public.refresh_push_device('https://web.push.apple.com/t24-a', 'Europe/Berlin'), true, 'opening the app before the wake-up arrives');
select is(pg_temp.taken(), array['5'], 'does not lose the alert');

-- ---------------------------------------------------------------------------
-- Turning off, and one browser with two adults
-- ---------------------------------------------------------------------------

select pg_temp.sign_in('a2', 5);
select lives_ok($$select public.remove_push_device('https://web.push.apple.com/t24-a')$$, 'B asking to remove A''s device gets no error');
select is(pg_temp.devices(), array['a1 6 t24-a', 'a1 4 t24-a-two'], 'and removes nothing');
select public.register_push_device('https://web.push.apple.com/t24-a', 'UTC');
select is(pg_temp.devices(), array['a2 5 t24-a', 'a1 4 t24-a-two'], 'B turning reminders on in that browser makes the device B''s alone');
select public.register_push_device('https://web.push.apple.com/t24-b', 'UTC');
select is(pg_temp.devices(), array['a1 4 t24-a-two', 'a2 5 t24-b'], 'a new address for the same session replaces the old one');
select public.remove_push_device('https://web.push.apple.com/t24-b');
select is(pg_temp.devices(), array['a1 4 t24-a-two'], 'B turns their own device off');

-- At most 10 devices each.
reset role;
insert into private.push_devices (user_id, session_id, endpoint, created_at)
select '00000000-0000-0000-0000-0000000000a2', gen_random_uuid(), 'https://web.push.apple.com/old-24-' || n, now() - make_interval(days => n)
  from generate_series(1, 10) n;
set local role authenticated;
select pg_temp.sign_in('a2', 7);
select public.register_push_device('https://web.push.apple.com/t24-new', 'UTC');
reset role;
select is((select count(*)::int from private.push_devices where user_id = '00000000-0000-0000-0000-0000000000a2'), 10, 'an adult keeps 10 devices');
select is_empty($$select 1 from private.push_devices where endpoint = 'https://web.push.apple.com/old-24-10'$$, 'the oldest one goes');
select isnt_empty($$select 1 from private.push_devices where endpoint = 'https://web.push.apple.com/t24-new'$$, 'the new one stays');

-- ---------------------------------------------------------------------------
-- No session at all
-- ---------------------------------------------------------------------------

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$select public.register_push_device('https://web.push.apple.com/t24-x', 'UTC')$$, '42501', null, 'anon cannot register');
select throws_ok($$select public.refresh_push_device('https://web.push.apple.com/t24-a-two', 'UTC')$$, '42501', null, 'anon cannot refresh');
select throws_ok($$select public.remove_push_device('https://web.push.apple.com/t24-a-two')$$, '42501', null, 'anon cannot remove');
select throws_ok($$select * from public.take_my_reminders()$$, '42501', null, 'anon cannot take');
reset role;

select * from finish();
rollback;
