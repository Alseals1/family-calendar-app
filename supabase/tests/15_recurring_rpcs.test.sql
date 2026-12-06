-- T21 (#76): public.edit_event_occurrence and public.delete_event_occurrence (D-20, D-24, D-27,
-- EVT-8, D-03, D-05). Proves both are security definer with a pinned search_path and callable by
-- authenticated only; who cannot call them successfully (B on A's private series sees
-- "not found" and nothing changes, B on A's shared series is forbidden, B cannot change a family
-- series' visibility, C and anon get nothing); each scope's effect on rows (past occurrences
-- untouched by "all", the "following" split, later one-off changes kept or dropped per D-27,
-- the delete scopes per D-27); daylight saving time; and D-05 on leave_family. Review round 1:
-- a series edit from a moved one-off keeps the series' day and time (F2), a series keeps its own
-- zone (F3), and the 7/28-day limit is measured on the wall clock (F4).
--
-- People (made up): A = alex (owner) and B = sam, adults of F1; K1 = child of F1;
-- C = jordan, adult of F2 (with child K2).
-- `d` below is today's UTC date: series that need past occurrences start at d - 20, so their
-- occurrences fall on d - 20, d - 13, d - 6, d + 1, d + 8, whatever the time of day.
begin;
create extension if not exists pgtap with schema extensions;
select plan(72);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sam@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'jordan@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000f2', 'Example Family Two', '00000000-0000-0000-0000-0000000000a3');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#1a2b3c'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult', '#2b3c4d'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1',
   null, 'Kid One', 'child', '#3c4d5e'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f2',
   '00000000-0000-0000-0000-0000000000a3', 'Jordan', 'adult', '#4d5e6f'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000f2',
   null, 'Kid Two', 'child', '#5e6f70');

-- Future series: weekly on Tuesdays from 2030-01-01, 10:00 UTC, all A's.
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           repeat_rule, repeat_time_zone)
select v.id::uuid, '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', v.title,
       '2030-01-01 10:00+00', '2030-01-01 11:00+00', v.vis, case v.vis when 'family' then 'family' else 'personal' end,
       'weekly', 'UTC'
  from (values
    ('00000000-0000-0000-0000-000000000551', 'SP private', 'private'),
    ('00000000-0000-0000-0000-000000000552', 'SS shared', 'shared'),
    ('00000000-0000-0000-0000-000000000553', 'SF family', 'family'),
    ('00000000-0000-0000-0000-000000000554', 'SF2 family', 'family'),
    ('00000000-0000-0000-0000-000000000555', 'SF3 family', 'family'),
    ('00000000-0000-0000-0000-000000000556', 'SF4 family', 'family'),
    ('00000000-0000-0000-0000-000000000559', 'SD1 shared', 'shared'),
    ('00000000-0000-0000-0000-00000000055a', 'SD2 shared', 'shared'),
    ('00000000-0000-0000-0000-00000000055b', 'SD3 shared', 'shared')
  ) as v(id, title, vis);

-- Series with past occurrences: from d - 20 at 10:00 UTC.
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           repeat_rule, repeat_time_zone, repeat_until)
select v.id::uuid, '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', v.title,
       ((now() at time zone 'UTC')::date - 20 + time '10:00') at time zone 'UTC',
       ((now() at time zone 'UTC')::date - 20 + time '11:00') at time zone 'UTC',
       'shared', 'personal', 'weekly', 'UTC', v.until
  from (values
    ('00000000-0000-0000-0000-000000000557', 'All past', null::date),
    ('00000000-0000-0000-0000-000000000558', 'Ended', (now() at time zone 'UTC')::date - 6)
  ) as v(id, title, until);

-- Daylight saving time: 17:00 New York, Tuesdays from 2027-03-02 (EST, 22:00 UTC).
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           repeat_rule, repeat_time_zone) values
  ('00000000-0000-0000-0000-00000000055c', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'NY practice', '2027-03-02 22:00+00', '2027-03-02 23:00+00', 'shared', 'personal', 'weekly', 'America/New_York');

-- Overrides (one-off changes and cancellations).
insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           series_id, occurrence_date, is_cancelled) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'SF2 early one-off',
   '2030-01-08 12:00+00', '2030-01-08 13:00+00', 'family', 'family', '00000000-0000-0000-0000-000000000554', '2030-01-08', false),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'SF2 later one-off',
   '2030-01-22 12:00+00', '2030-01-22 13:00+00', 'family', 'family', '00000000-0000-0000-0000-000000000554', '2030-01-22', false),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'SF2 later cancelled',
   '2030-01-29 10:00+00', '2030-01-29 11:00+00', 'family', 'family', '00000000-0000-0000-0000-000000000554', '2030-01-29', true),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'SF3 one-off',
   '2030-01-22 12:00+00', '2030-01-22 13:00+00', 'family', 'family', '00000000-0000-0000-0000-000000000555', '2030-01-22', false),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'SF4 one-off',
   '2030-01-15 12:00+00', '2030-01-15 13:00+00', 'family', 'family', '00000000-0000-0000-0000-000000000556', '2030-01-15', false),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'SD1 later one-off',
   '2030-01-22 12:00+00', '2030-01-22 13:00+00', 'shared', 'personal', '00000000-0000-0000-0000-000000000559', '2030-01-22', false),
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'SD3 one-off',
   '2030-01-08 12:00+00', '2030-01-08 13:00+00', 'shared', 'personal', '00000000-0000-0000-0000-00000000055b', '2030-01-08', false);
insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           series_id, occurrence_date)
select '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', v.title,
       (v.d + time '12:00') at time zone 'UTC', (v.d + time '13:00') at time zone 'UTC',
       'shared', 'personal', '00000000-0000-0000-0000-000000000557', v.d
  from (values
    ('Past one-off', (now() at time zone 'UTC')::date - 13),
    ('Future one-off', (now() at time zone 'UTC')::date + 8)
  ) as v(title, d);

-- Review round 1 (F2, F3, F4). Weekly on Tuesdays from 2030-01-01 10:00 UTC (UTC zone), each with
-- the 2030-01-08 occurrence moved to Wednesday 2030-01-09 by a one-off change.
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           repeat_rule, repeat_time_zone)
select v.id::uuid, '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', v.title,
       '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'shared', 'personal', 'weekly', 'UTC'
  from (values
    ('00000000-0000-0000-0000-00000000055d', 'SM moved'),
    ('00000000-0000-0000-0000-00000000055e', 'SN moved'),
    ('00000000-0000-0000-0000-00000000055f', 'SO moved')
  ) as v(id, title);
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           series_id, occurrence_date, is_cancelled)
select v.id::uuid, '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', v.title,
       v.s::timestamptz, v.e::timestamptz, 'shared', 'personal', v.series::uuid, v.d::date, v.cancelled
  from (values
    ('00000000-0000-0000-0000-0000000006d1', 'SM Wednesday', '2030-01-09 10:00+00', '2030-01-09 11:00+00',
     '00000000-0000-0000-0000-00000000055d', '2030-01-08', false),
    ('00000000-0000-0000-0000-0000000006d2', 'SM later one-off', '2030-01-22 12:00+00', '2030-01-22 13:00+00',
     '00000000-0000-0000-0000-00000000055d', '2030-01-22', false),
    ('00000000-0000-0000-0000-0000000006d3', 'SM later cancelled', '2030-01-29 10:00+00', '2030-01-29 11:00+00',
     '00000000-0000-0000-0000-00000000055d', '2030-01-29', true),
    ('00000000-0000-0000-0000-0000000006e1', 'SN Wednesday', '2030-01-09 10:00+00', '2030-01-09 11:00+00',
     '00000000-0000-0000-0000-00000000055e', '2030-01-08', false),
    ('00000000-0000-0000-0000-0000000006e2', 'SN later one-off', '2030-01-22 12:00+00', '2030-01-22 13:00+00',
     '00000000-0000-0000-0000-00000000055e', '2030-01-22', false),
    ('00000000-0000-0000-0000-0000000006f1', 'SO Wednesday', '2030-01-09 10:00+00', '2030-01-09 11:00+00',
     '00000000-0000-0000-0000-00000000055f', '2030-01-08', false)
  ) as v(id, title, s, e, series, d, cancelled);

-- F3: 17:00 New York on Tuesdays from 2030-01-01 (22:00 UTC), with a one-off on Tuesday 2030-01-22.
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           repeat_rule, repeat_time_zone) values
  ('00000000-0000-0000-0000-000000000560', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'NY zone', '2030-01-01 22:00+00', '2030-01-01 23:00+00', 'shared', 'personal', 'weekly', 'America/New_York');
insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           series_id, occurrence_date) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'NY zone one-off',
   '2030-01-22 23:00+00', '2030-01-23 00:00+00', 'shared', 'personal', '00000000-0000-0000-0000-000000000560', '2030-01-22');

-- F4: exactly 7 days long, Mondays 10:00 New York from 2027-10-25; the 2027-11-01 occurrence spans
-- the 2027-11-07 fall-back, so it is 7 days and 1 hour in absolute time.
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           repeat_rule, repeat_time_zone) values
  ('00000000-0000-0000-0000-000000000561', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Week long', '2027-10-25 14:00+00', '2027-11-01 14:00+00', 'shared', 'personal', 'weekly', 'America/New_York');

insert into public.event_assignments (event_id, family_member_id, family_id)
select e.id, '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1'
  from public.events e
 where e.family_id = '00000000-0000-0000-0000-0000000000f1' and e.series_id is null;

-- ---------------------------------------------------------------------------
-- Hardening
-- ---------------------------------------------------------------------------

select is_definer('public', 'edit_event_occurrence',
  array['uuid', 'date', 'text', 'text', 'text', 'text', 'timestamp with time zone', 'timestamp with time zone',
        'boolean', 'text', 'text', 'date', 'text', 'uuid[]'],
  'edit_event_occurrence is security definer');
select is_definer('public', 'delete_event_occurrence', array['uuid', 'date', 'text'],
  'delete_event_occurrence is security definer');
select ok(
  (select bool_and('search_path=""' = any(proconfig)) from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('edit_event_occurrence', 'delete_event_occurrence')),
  'both RPCs pin search_path to empty');
select ok(
  not has_function_privilege('anon', 'public.delete_event_occurrence(uuid, date, text)', 'execute')
  and not has_function_privilege('anon',
    'public.edit_event_occurrence(uuid, date, text, text, text, text, timestamptz, timestamptz, boolean, text, text, date, text, uuid[])',
    'execute')
  and not has_function_privilege('public', 'public.delete_event_occurrence(uuid, date, text)', 'execute'),
  'anon and public cannot execute either RPC');
select ok(
  has_function_privilege('authenticated', 'public.delete_event_occurrence(uuid, date, text)', 'execute')
  and has_function_privilege('authenticated',
    'public.edit_event_occurrence(uuid, date, text, text, text, text, timestamptz, timestamptz, boolean, text, text, date, text, uuid[])',
    'execute'),
  'authenticated can execute both RPCs');

set local role anon;
select throws_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-08', 'all')$$,
  '42501', null, 'anon cannot call delete_event_occurrence');
reset role;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- B: A's private series does not exist; A's shared series is forbidden
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';

select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000551', '2030-01-08', 'this', 'hijack', null, null,
      '2030-01-08 10:00+00', '2030-01-08 11:00+00', false, 'private', null, null, null, '{}')$$,
  'P0001', 'event_not_found', 'B editing an occurrence of A''s private series: not found');
select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000551', '2030-01-08', 'all', 'hijack', null, null,
      '2030-01-08 10:00+00', '2030-01-08 11:00+00', false, 'private', 'weekly', null, 'UTC', '{}')$$,
  'P0001', 'event_not_found', 'B editing all of A''s private series: not found');
select throws_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000551', '2030-01-08', 'this')$$,
  'P0001', 'event_not_found', 'B cancelling an occurrence of A''s private series: not found');
select throws_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000551', '2030-01-01', 'all')$$,
  'P0001', 'event_not_found', 'B deleting A''s private series: not found');
select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000552', '2030-01-08', 'this', 'hijack', null, null,
      '2030-01-08 10:00+00', '2030-01-08 11:00+00', false, 'shared', null, null, null, '{}')$$,
  'P0001', 'forbidden', 'B editing an occurrence of A''s shared series: forbidden');
select throws_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000552', '2030-01-08', 'following')$$,
  'P0001', 'forbidden', 'B deleting from A''s shared series: forbidden');
select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-08', 'following', 'x', null, null,
      '2030-01-08 10:00+00', '2030-01-08 11:00+00', false, 'shared', 'weekly', null, 'UTC', '{}')$$,
  'P0001', 'visibility_creator_only', 'B cannot change a family series'' visibility');

reset role;
select is(
  (select count(*)::int from public.events
    where id in ('00000000-0000-0000-0000-000000000551', '00000000-0000-0000-0000-000000000552')
       or series_id in ('00000000-0000-0000-0000-000000000551', '00000000-0000-0000-0000-000000000552')),
  2, 'the refusals changed nothing: no override was written, no series was deleted');
select is(
  (select title || '|' || coalesce(repeat_until::text, '-') from public.events where id = '00000000-0000-0000-0000-000000000551'),
  'SP private|-', 'A''s private series is unchanged');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';

-- D-03: B can edit and cancel occurrences of A's family series; the override is A's.
select lives_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-08', 'this', 'Sam moved it', null, 'Gym',
      '2030-01-08 15:00+00', '2030-01-08 16:00+00', false, 'family', null, null, null,
      array['00000000-0000-0000-0000-0000000000b2']::uuid[])$$,
  'B can change one occurrence of A''s family series');
select is(
  (select created_by::text || '|' || title || '|' || visibility from public.events
    where series_id = '00000000-0000-0000-0000-000000000553' and occurrence_date = '2030-01-08'),
  '00000000-0000-0000-0000-0000000000a1|Sam moved it|family',
  'the override carries A as creator and the series'' visibility');
select is(
  (select array_agg(a.family_member_id) from public.event_assignments a
     join public.events e on e.id = a.event_id
    where e.series_id = '00000000-0000-0000-0000-000000000553' and e.occurrence_date = '2030-01-08'),
  array['00000000-0000-0000-0000-0000000000b2']::uuid[],
  'the override has the assignments B chose');
select lives_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-15', 'this')$$,
  'B can cancel one occurrence of A''s family series');
select is(
  (select created_by::text || '|' || is_cancelled::text || '|' || start_time::text from public.events
    where series_id = '00000000-0000-0000-0000-000000000553' and occurrence_date = '2030-01-15'),
  '00000000-0000-0000-0000-0000000000a1|true|2030-01-15 10:00:00+00',
  'the cancelled occurrence stays at its time, A''s, cancelled');
select is(
  (select count(*)::int from public.event_assignments a
     join public.events e on e.id = a.event_id
    where e.series_id = '00000000-0000-0000-0000-000000000553' and e.occurrence_date = '2030-01-15'),
  1, 'the cancelled occurrence keeps the series'' assignments');
select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-15', 'this', 'restore', null, null,
      '2030-01-15 10:00+00', '2030-01-15 11:00+00', false, 'family', null, null, null, '{}')$$,
  'P0001', 'occurrence_cancelled', 'a cancelled occurrence cannot be edited');
select throws_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-15', 'sometimes')$$,
  'P0001', 'invalid_scope', 'an unknown scope is refused');
select throws_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-16', 'this')$$,
  'P0001', 'not_an_occurrence', 'a date the series does not fall on is refused');
select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-22', 'this', 'x', null, null,
      '2030-01-22 10:00+00', '2030-01-22 11:00+00', false, 'family', null, null, null,
      array['00000000-0000-0000-0000-0000000000c2']::uuid[])$$,
  'P0001', 'invalid_member', 'an assignment to another family''s child is refused');

-- ---------------------------------------------------------------------------
-- C (another family): every series of F1 is not found
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';

select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-22', 'this', 'x', null, null,
      '2030-01-22 10:00+00', '2030-01-22 11:00+00', false, 'family', null, null, null, '{}')$$,
  'P0001', 'event_not_found', 'C editing F1''s family series: not found');
select throws_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000553', '2030-01-01', 'all')$$,
  'P0001', 'event_not_found', 'C deleting F1''s family series: not found');

-- ---------------------------------------------------------------------------
-- A: "this" scope rules
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000551', '2030-01-08', 'this', 'x', null, null,
      '2030-01-08 10:00+00', '2030-01-08 11:00+00', false, 'shared', null, null, null, '{}')$$,
  'P0001', 'scope_this_series_fields', '"this" cannot change visibility');
select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000551', '2030-01-08', 'this', 'x', null, null,
      '2030-01-08 10:00+00', '2030-01-08 11:00+00', false, 'private', 'monthly', null, 'UTC', '{}')$$,
  'P0001', 'scope_this_series_fields', '"this" cannot change the repeat rule');
select is(
  public.edit_event_occurrence('00000000-0000-0000-0000-000000000551', '2030-01-08', 'this', 'Just this week', null, null,
      '2030-01-08 10:30+00', '2030-01-08 11:30+00', false, 'private', 'weekly', null, 'UTC', '{}'),
  '00000000-0000-0000-0000-000000000551'::uuid,
  '"this" with the series'' own rule is accepted and returns the series id');
select is(
  (select title from public.events where id = '00000000-0000-0000-0000-000000000551'),
  'SP private', '"this" leaves the series itself unchanged');

-- ---------------------------------------------------------------------------
-- A: "following" splits the series; later one-offs kept or dropped (D-27)
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000554', '2030-01-15', 'following', 'SF2 new', null, null,
      '2030-01-15 12:00+00', '2030-01-15 13:00+00', false, 'family', 'weekly', null, 'UTC',
      array['00000000-0000-0000-0000-0000000000c1']::uuid[])$$,
  'A can change this and following occurrences');
select is(
  (select repeat_until from public.events where id = '00000000-0000-0000-0000-000000000554'),
  '2030-01-14'::date, 'the old series ends the day before');
select is(
  (select start_time::text || '|' || repeat_rule || '|' || created_by::text from public.events
    where title = 'SF2 new' and series_id is null),
  '2030-01-15 12:00:00+00|weekly|00000000-0000-0000-0000-0000000000a1',
  'a new series starts at the edited occurrence with the new values');
select is(
  (select o.title from public.events o join public.events n on n.id = o.series_id
    where n.title = 'SF2 new' and o.occurrence_date = '2030-01-22'),
  'SF2 later one-off', 'a later one-off on a date the new series keeps is kept (D-27)');
select ok(
  (select o.is_cancelled from public.events o join public.events n on n.id = o.series_id
    where n.title = 'SF2 new' and o.occurrence_date = '2030-01-29'),
  'a later cancellation the new series keeps stays cancelled (D-27)');
select is(
  (select count(*)::int from public.events
    where series_id = '00000000-0000-0000-0000-000000000554' and occurrence_date = '2030-01-08'),
  1, 'an earlier one-off stays with the old series');
select is(
  (select count(*)::int from public.event_assignments a join public.events n on n.id = a.event_id
    where n.title = 'SF2 new' and n.series_id is null),
  1, 'the new series has the chosen assignments');
select lives_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000555', '2030-01-15', 'following', 'SF3 Wednesdays', null, null,
      '2030-01-16 10:00+00', '2030-01-16 11:00+00', false, 'family', 'weekly', null, 'UTC', '{}')$$,
  'A can move this and following to another weekday');
select is_empty(
  $$select id from public.events where title = 'SF3 one-off'$$,
  'a later one-off on a date the new series no longer uses is dropped (D-27)');

-- ---------------------------------------------------------------------------
-- A: "all" keeps started occurrences, moves the rest by the same days
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000557',
      (now() at time zone 'UTC')::date - 20, 'all', 'Renamed', null, null,
      ((now() at time zone 'UTC')::date - 20 + time '10:00') at time zone 'UTC',
      ((now() at time zone 'UTC')::date - 20 + time '11:00') at time zone 'UTC',
      false, 'shared', 'weekly', null, 'UTC', '{}')$$,
  'A can change all occurrences of a series that has started');
select is(
  (select title || '|' || repeat_until::text from public.events where id = '00000000-0000-0000-0000-000000000557'),
  'All past|' || ((now() at time zone 'UTC')::date)::text,
  'the started part keeps its old title and ends before the first future occurrence');
select is(
  (select title from public.events
    where series_id = '00000000-0000-0000-0000-000000000557' and occurrence_date = (now() at time zone 'UTC')::date - 13),
  'Past one-off', 'a past one-off stays as it was');
select is(
  (select start_time from public.events where title = 'Renamed' and series_id is null),
  ((now() at time zone 'UTC')::date + 1 + time '10:00') at time zone 'UTC',
  'the new values start at the first occurrence that has not started');
select is(
  (select o.title from public.events o join public.events n on n.id = o.series_id
    where n.title = 'Renamed' and o.occurrence_date = (now() at time zone 'UTC')::date + 8),
  'Future one-off', 'a future one-off the new series still falls on is kept (D-27)');

select is(
  public.edit_event_occurrence('00000000-0000-0000-0000-000000000556', '2030-01-08', 'all', 'SF4 Wednesdays', null, null,
      '2030-01-09 10:00+00', '2030-01-09 11:00+00', false, 'family', 'weekly', null, 'UTC', '{}'),
  '00000000-0000-0000-0000-000000000556'::uuid,
  '"all" on a series with nothing started updates it in place');
select is(
  (select start_time::text || '|' || title from public.events where id = '00000000-0000-0000-0000-000000000556'),
  '2030-01-02 10:00:00+00|SF4 Wednesdays',
  'every occurrence moved by the same one day');
select is_empty(
  $$select id from public.events where title = 'SF4 one-off'$$,
  'a one-off on a Tuesday is dropped when the series moves to Wednesdays (D-27)');
select throws_ok(
  $$select public.edit_event_occurrence('00000000-0000-0000-0000-000000000558',
      (now() at time zone 'UTC')::date - 20, 'all', 'Too late', null, null,
      ((now() at time zone 'UTC')::date - 20 + time '10:00') at time zone 'UTC',
      ((now() at time zone 'UTC')::date - 20 + time '11:00') at time zone 'UTC',
      false, 'shared', 'weekly', null, 'UTC', '{}')$$,
  'P0001', 'series_ended', '"all" on a series whose occurrences are all past is refused');

-- ---------------------------------------------------------------------------
-- A: delete scopes (D-27)
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000559', '2030-01-15', 'following')$$,
  'A can delete this and following');
select is(
  (select repeat_until from public.events where id = '00000000-0000-0000-0000-000000000559'),
  '2030-01-14'::date, '"following" ends the series the day before');
select is_empty(
  $$select id from public.events where title = 'SD1 later one-off'$$,
  '"following" removes later one-offs (they are not shown as cancelled)');
select lives_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-00000000055a', '2030-01-01', 'following')$$,
  'A can delete following from the first occurrence');
select is_empty(
  $$select id from public.events where id = '00000000-0000-0000-0000-00000000055a'$$,
  '"following" from the first occurrence deletes the whole series');
select lives_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-00000000055b', '2030-01-15', 'all')$$,
  'A can delete all events');
select is_empty(
  $$select id from public.events where id = '00000000-0000-0000-0000-00000000055b'
       or series_id = '00000000-0000-0000-0000-00000000055b'$$,
  '"all" deletes the series with its one-off changes');

-- ---------------------------------------------------------------------------
-- Review round 1, F2: a series edit from a moved one-off keeps the series' own day and time
-- unless the person changed them; the one-off keeps its own difference.
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

-- Title only, "following", from the one-off moved to Wednesday.
select public.edit_event_occurrence('00000000-0000-0000-0000-0000000006d1', '2030-01-08', 'following', 'SM renamed', null, null,
  '2030-01-09 10:00+00', '2030-01-09 11:00+00', false, 'shared', 'weekly', null, null, '{}');
select is(
  (select start_time from public.events where title = 'SM renamed' and repeat_rule is not null),
  '2030-01-08 10:00+00'::timestamptz,
  'F2: "following" from a moved one-off keeps the series on Tuesday at its own time');
select is(
  (select (o.start_time, o.title)::text from public.events o join public.events n on n.id = o.series_id
    where n.title = 'SM renamed' and n.repeat_rule is not null and o.occurrence_date = '2030-01-08'),
  ('2030-01-09 10:00+00'::timestamptz, 'SM renamed')::text,
  'F2: the edited one-off keeps its own Wednesday, with the new title');
select is(
  (select array_agg(o.occurrence_date order by o.occurrence_date) from public.events o
     join public.events n on n.id = o.series_id
    where n.title = 'SM renamed' and n.repeat_rule is not null),
  array['2030-01-08', '2030-01-22', '2030-01-29']::date[],
  'F2: later one-off changes and cancellations stay with the series');

-- Title only, "all", from the one-off moved to Wednesday (nothing has started: in place).
select public.edit_event_occurrence('00000000-0000-0000-0000-0000000006e1', '2030-01-08', 'all', 'SN renamed', null, null,
  '2030-01-09 10:00+00', '2030-01-09 11:00+00', false, 'shared', 'weekly', null, null, '{}');
select is(
  (select (start_time, title)::text from public.events where id = '00000000-0000-0000-0000-00000000055e'),
  ('2030-01-01 10:00+00'::timestamptz, 'SN renamed')::text,
  'F2: "all" from a moved one-off renames the series without moving it');
select is(
  (select array_agg((occurrence_date, start_time)::text order by occurrence_date) from public.events
    where series_id = '00000000-0000-0000-0000-00000000055e'),
  array[('2030-01-08'::date, '2030-01-09 10:00+00'::timestamptz)::text,
        ('2030-01-22'::date, '2030-01-22 12:00+00'::timestamptz)::text],
  'F2: "all" keeps the moved one-off on Wednesday and the later one-off');

-- Time changed on the moved one-off, "following": the series takes the new time on its own day.
select public.edit_event_occurrence('00000000-0000-0000-0000-00000000055e', '2030-01-08', 'following', 'SN later', null, null,
  '2030-01-09 12:00+00', '2030-01-09 13:00+00', false, 'shared', 'weekly', null, null, '{}');
select is(
  (select start_time from public.events where title = 'SN later' and repeat_rule is not null),
  '2030-01-08 12:00+00'::timestamptz,
  'F2: a changed time applies to the series on its own day');
select is(
  (select o.start_time from public.events o join public.events n on n.id = o.series_id
    where n.title = 'SN later' and n.repeat_rule is not null and o.occurrence_date = '2030-01-08'),
  '2030-01-09 12:00+00'::timestamptz,
  'F2: the moved one-off keeps its Wednesday at the new time');

-- The moved one-off put back on Tuesday, "following": the series stays on Tuesday, no one-off left.
select public.edit_event_occurrence('00000000-0000-0000-0000-0000000006f1', '2030-01-08', 'following', 'SO back', null, null,
  '2030-01-08 10:00+00', '2030-01-08 11:00+00', false, 'shared', 'weekly', null, null, '{}');
select is(
  (select start_time from public.events where title = 'SO back' and repeat_rule is not null),
  '2030-01-08 10:00+00'::timestamptz,
  'F2: putting a moved one-off back on its day keeps the series on Tuesday');
select is_empty(
  $$select o.id from public.events o join public.events n on n.id = o.series_id
     where n.title = 'SO back' and n.repeat_rule is not null$$,
  'F2: no one-off is left once it matches the series');

-- ---------------------------------------------------------------------------
-- Review round 1, F3: a series keeps the zone it was created in, whatever zone the editor sends
-- ---------------------------------------------------------------------------

select public.edit_event_occurrence('00000000-0000-0000-0000-000000000560', '2030-01-08', 'all', 'NY zone renamed', null, null,
  '2030-01-08 22:00+00', '2030-01-08 23:00+00', false, 'shared', 'weekly', null, 'Pacific/Auckland', '{}');
select is(
  (select (repeat_time_zone, start_time)::text from public.events where id = '00000000-0000-0000-0000-000000000560'),
  ('America/New_York', '2030-01-01 22:00+00'::timestamptz)::text,
  'F3: "all" from another zone keeps the series in New York on Tuesday 17:00');
select isnt_empty(
  $$select id from public.events where title = 'NY zone one-off'
       and series_id = '00000000-0000-0000-0000-000000000560'$$,
  'F3: the later one-off on a New York Tuesday survives');
select public.edit_event_occurrence('00000000-0000-0000-0000-000000000560', '2030-01-15', 'following', 'NY zone later', null, null,
  '2030-01-15 22:00+00', '2030-01-15 23:00+00', false, 'shared', 'weekly', null, 'Pacific/Auckland', '{}');
select is(
  (select repeat_time_zone from public.events where title = 'NY zone later' and repeat_rule is not null),
  'America/New_York',
  'F3: "following" from another zone keeps the series in New York');

-- ---------------------------------------------------------------------------
-- Review round 1, F4: the length limit is measured on the wall clock in the series' zone
-- ---------------------------------------------------------------------------

select lives_ok(
  $$select public.delete_event_occurrence('00000000-0000-0000-0000-000000000561', '2027-11-01', 'this')$$,
  'F4: a 7-day occurrence across the fall-back can be cancelled');

-- ---------------------------------------------------------------------------
-- Daylight saving time: 17:00 New York before and after 2027-03-14
-- ---------------------------------------------------------------------------

select public.delete_event_occurrence('00000000-0000-0000-0000-00000000055c', '2027-03-09', 'this');
select public.delete_event_occurrence('00000000-0000-0000-0000-00000000055c', '2027-03-16', 'this');
select is(
  (select array_agg(start_time order by occurrence_date) from public.events
    where series_id = '00000000-0000-0000-0000-00000000055c'),
  array['2027-03-09 22:00+00', '2027-03-16 21:00+00']::timestamptz[],
  'occurrences stay at 17:00 New York on both sides of the DST change');

-- ---------------------------------------------------------------------------
-- D-05: when A leaves, A's private and shared series go with their overrides; family stay
-- ---------------------------------------------------------------------------

select public.leave_family();
reset role;
select is_empty(
  $$select id from public.events
     where id = '00000000-0000-0000-0000-000000000551' or series_id = '00000000-0000-0000-0000-000000000551'$$,
  'A''s private series and its override are deleted when A leaves');
select is(
  (select count(*)::int from public.events
    where id = '00000000-0000-0000-0000-000000000553' or series_id = '00000000-0000-0000-0000-000000000553'),
  3, 'A''s family series stays with its overrides when A leaves');

select * from finish();
rollback;
