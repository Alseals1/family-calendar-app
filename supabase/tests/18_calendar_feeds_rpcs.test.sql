-- #78 (T23): the three feed RPCs (spec criteria 5–8, 13, 14; D-31, D-32, D-34).
--   refresh_calendar_feed(p_feed_id, p_events, p_fetched_at) returns int
--   record_calendar_feed_error(p_feed_id, p_error) returns void
--   set_imported_event_assignments(p_event_id, p_member_ids) returns void
-- Plus: the #76 occurrence RPCs refuse an imported row.
--
-- People (made up): alex (subscriber) and sam are adults of F1, kid one and kid two are
-- children of F1; jordan is the only adult of F2 (kid three is F2's child); riley has no family.
begin;
create extension if not exists pgtap with schema extensions;
select plan(56);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sam@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'jordan@example.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'riley@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000f2', 'Example Family Two', '00000000-0000-0000-0000-0000000000a3');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult', '#16a34a'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f1',
   null, 'Kid One', 'child', '#ea580c'),
  ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000f1',
   null, 'Kid Two', 'child', '#9333ea'),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000f2',
   '00000000-0000-0000-0000-0000000000a3', 'Jordan', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000f2',
   null, 'Kid Three', 'child', '#ea580c');
insert into public.calendar_feeds (id, family_id, created_by, name, last_error) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Example School', 'timeout');
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type) values
  ('00000000-0000-0000-0000-0000000e0009', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Ordinary family', '2030-01-03 10:00+00', '2030-01-03 11:00+00',
   'family', 'family'),
  ('00000000-0000-0000-0000-0000000e0008', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Sam private', '2030-01-03 10:00+00', '2030-01-03 11:00+00',
   'private', 'personal');

-- The payload the app sends: one single event, two dates of a weekly one, one all-day day.
select set_config('t.payload', $j$[
  {"uid":"single@example.test","recurrence_id":"","title":"Open house","description":"Gym","location":"Main hall",
   "start_time":"2030-01-02T17:00:00Z","end_time":"2030-01-02T18:00:00Z","is_all_day":false},
  {"uid":"weekly@example.test","recurrence_id":"2030-01-07T15:00:00.000Z","title":"Practice","description":null,"location":null,
   "start_time":"2030-01-07T15:00:00Z","end_time":"2030-01-07T16:00:00Z","is_all_day":false},
  {"uid":"weekly@example.test","recurrence_id":"2030-01-14T15:00:00.000Z","title":"Practice","description":null,"location":null,
   "start_time":"2030-01-14T15:00:00Z","end_time":"2030-01-14T16:00:00Z","is_all_day":false},
  {"uid":"holiday@example.test","recurrence_id":"","title":"No school","description":null,"location":null,
   "start_time":"2030-01-20T00:00:00Z","end_time":"2030-01-21T00:00:00Z","is_all_day":true}
]$j$, true);

-- ---------------------------------------------------------------------------
-- Shape and privileges
-- ---------------------------------------------------------------------------
select function_returns('public', 'refresh_calendar_feed', array['uuid', 'jsonb', 'timestamp with time zone'],
  'integer', 'refresh_calendar_feed returns int');
select function_returns('public', 'record_calendar_feed_error', array['uuid', 'text'], 'void',
  'record_calendar_feed_error returns void');
select function_returns('public', 'set_imported_event_assignments', array['uuid', 'uuid[]'], 'void',
  'set_imported_event_assignments returns void');
select is(
  (select bool_and(prosecdef and proconfig @> array['search_path=""']) from pg_proc
    where oid in ('public.refresh_calendar_feed(uuid, jsonb, timestamptz)'::regprocedure,
                  'public.record_calendar_feed_error(uuid, text)'::regprocedure,
                  'public.set_imported_event_assignments(uuid, uuid[])'::regprocedure)),
  true, 'all three are security definer with an empty search_path');
select ok(
  has_function_privilege('authenticated', 'public.refresh_calendar_feed(uuid, jsonb, timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.record_calendar_feed_error(uuid, text)', 'execute')
  and has_function_privilege('authenticated', 'public.set_imported_event_assignments(uuid, uuid[])', 'execute'),
  'authenticated can execute all three');
select ok(
  not has_function_privilege('anon', 'public.refresh_calendar_feed(uuid, jsonb, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.record_calendar_feed_error(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.set_imported_event_assignments(uuid, uuid[])', 'execute'),
  'anon can execute none of them');
select is(
  (select exists (
     select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid in ('public.refresh_calendar_feed(uuid, jsonb, timestamptz)'::regprocedure,
                     'public.record_calendar_feed_error(uuid, text)'::regprocedure,
                     'public.set_imported_event_assignments(uuid, uuid[])'::regprocedure)
       and a.grantee = 0)),
  false, 'PUBLIC can execute none of them');

-- ---------------------------------------------------------------------------
-- refresh_calendar_feed: who cannot
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    current_setting('t.payload')::jsonb, now())$$,
  'P0001', 'forbidden', 'the other adult cannot refresh the subscriber''s feed');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    current_setting('t.payload')::jsonb, now())$$,
  'P0001', 'feed_not_found', 'an outsider gets feed_not_found');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    current_setting('t.payload')::jsonb, now())$$,
  '42501', 'not_family_adult', 'someone in no family is refused');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    current_setting('t.payload')::jsonb, now())$$,
  '42501', 'not authenticated', 'a token with no sub is refused');
reset role;
set local role anon;
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    current_setting('t.payload')::jsonb, now())$$,
  '42501', null, 'anon cannot call refresh_calendar_feed');
reset role;
select is((select count(*)::int from public.events where feed_id is not null), 0,
  'the refused refreshes stored nothing');

-- ---------------------------------------------------------------------------
-- refresh_calendar_feed: the subscriber
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    current_setting('t.payload')::jsonb, now()), 4, 'the first refresh adds 4 rows and says so');
select is((select count(*)::int from public.events where feed_id = '00000000-0000-0000-0000-00000000fe01'), 4,
  'the subscriber reads the 4 imported rows');
select is((select string_agg(visibility || '/' || calendar_type || '/' || created_by::text, ',')
             from (select distinct visibility, calendar_type, created_by from public.events
                    where feed_id is not null) d),
  'family/family/00000000-0000-0000-0000-0000000000a1',
  'imported rows are Family events created by the subscriber');
select is((select is_all_day::text || ' ' || to_char(start_time at time zone 'UTC', 'YYYY-MM-DD HH24:MI')
             from public.events where external_uid = 'holiday@example.test'),
  'true 2030-01-20 00:00', 'an all-day row is stored per D-08');
select ok((select last_refreshed_at is not null and last_attempt_at is not null and last_error is null
                  and event_count = 4
             from public.calendar_feeds where id = '00000000-0000-0000-0000-00000000fe01'),
  'success sets last_refreshed_at, last_attempt_at and event_count, and clears last_error');

select set_config('t.ids', (select string_agg(id::text, ',' order by id) from public.events
                             where feed_id is not null), true);
select is(public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    current_setting('t.payload')::jsonb, now()), 0, 'a second refresh with the same content changes nothing');
select is((select string_agg(id::text, ',' order by id) from public.events where feed_id is not null),
  current_setting('t.ids'), 'the row count and ids stay the same');

-- sam assigns kid one to the weekly event (every date of the UID, D-34).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select lives_ok($$select public.set_imported_event_assignments(
    (select id from public.events where external_uid = 'weekly@example.test' order by start_time limit 1),
    array['00000000-0000-0000-0000-0000000000b3']::uuid[])$$,
  'the other adult can assign an imported event');
select is((select count(*)::int from public.event_assignments a join public.events e on e.id = a.event_id
            where e.external_uid = 'weekly@example.test'
              and a.family_member_id = '00000000-0000-0000-0000-0000000000b3'), 2,
  'the assignment is set on every date of the UID');

-- A changed title, a new date of the weekly event, and the single event left the feed.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select set_config('t.payload2', $j$[
  {"uid":"weekly@example.test","recurrence_id":"2030-01-07T15:00:00.000Z","title":"Practice (gym B)","description":null,"location":null,
   "start_time":"2030-01-07T15:00:00Z","end_time":"2030-01-07T16:00:00Z","is_all_day":false},
  {"uid":"weekly@example.test","recurrence_id":"2030-01-14T15:00:00.000Z","title":"Practice","description":null,"location":null,
   "start_time":"2030-01-14T15:00:00Z","end_time":"2030-01-14T16:00:00Z","is_all_day":false},
  {"uid":"weekly@example.test","recurrence_id":"2030-01-21T15:00:00.000Z","title":"Practice","description":null,"location":null,
   "start_time":"2030-01-21T15:00:00Z","end_time":"2030-01-21T16:00:00Z","is_all_day":false},
  {"uid":"holiday@example.test","recurrence_id":"","title":"No school","description":null,"location":null,
   "start_time":"2030-01-20T00:00:00Z","end_time":"2030-01-21T00:00:00Z","is_all_day":true}
]$j$, true);
select set_config('t.weekly1', (select id::text from public.events
  where external_uid = 'weekly@example.test' and external_recurrence_id = '2030-01-07T15:00:00.000Z'), true);
select is(public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    current_setting('t.payload2')::jsonb, now()), 3, 'one update, one insert and one delete are 3 changes');
select is((select title from public.events where id = current_setting('t.weekly1')::uuid), 'Practice (gym B)',
  'a changed title updates in place, keeping the row id');
select is((select count(*)::int from public.events where external_uid = 'single@example.test'), 0,
  'an event that left the feed is deleted');
select is((select count(*)::int from public.event_assignments a join public.events e on e.id = a.event_id
            where e.external_uid = 'weekly@example.test'
              and a.family_member_id = '00000000-0000-0000-0000-0000000000b3'), 3,
  'the assignment survives and is copied to the new date of the same UID');
select is((select event_count from public.calendar_feeds where id = '00000000-0000-0000-0000-00000000fe01'), 4,
  'event_count follows the feed');

-- Refused payloads change nothing.
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    (select jsonb_agg(jsonb_build_object('uid', 'u' || g || '@example.test', 'recurrence_id', '',
        'title', 'T', 'start_time', '2030-02-01T10:00:00Z', 'end_time', '2030-02-01T11:00:00Z',
        'is_all_day', false)) from generate_series(1, 2001) g), now())$$,
  'P0001', 'too_many_events', 'more than 2,000 items is refused');
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    '[{"uid":"bad@example.test","recurrence_id":"","title":"Bad","start_time":"2030-02-01T10:00:00Z",
       "end_time":"2030-02-02T00:00:00Z","is_all_day":true}]'::jsonb, now())$$,
  'P0001', 'invalid_event', 'an all-day item that does not start at 00:00 UTC is refused');
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    '[{"uid":"bad@example.test","recurrence_id":"","title":"Bad","start_time":"2030-02-01T10:00:00Z",
       "end_time":"2030-02-01T10:00:00Z","is_all_day":false}]'::jsonb, now())$$,
  'P0001', 'invalid_event', 'an item whose end is not after its start is refused');
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    '[{"uid":"","recurrence_id":"","title":"Bad","start_time":"2030-02-01T10:00:00Z",
       "end_time":"2030-02-01T11:00:00Z","is_all_day":false}]'::jsonb, now())$$,
  'P0001', 'invalid_event', 'an item with no UID is refused');
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    jsonb_build_array(jsonb_build_object('uid', 'long@example.test', 'recurrence_id', '', 'title', repeat('t', 201),
       'start_time', '2030-02-01T10:00:00Z', 'end_time', '2030-02-01T11:00:00Z', 'is_all_day', false)), now())$$,
  'P0001', 'invalid_event', 'a title over 200 characters is refused');
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    '[{"uid":"d@example.test","recurrence_id":"","title":"A","start_time":"2030-02-01T10:00:00Z","end_time":"2030-02-01T11:00:00Z","is_all_day":false},
      {"uid":"d@example.test","recurrence_id":"","title":"B","start_time":"2030-02-01T10:00:00Z","end_time":"2030-02-01T11:00:00Z","is_all_day":false}]'::jsonb, now())$$,
  'P0001', 'invalid_event', 'two items with the same key are refused');
select throws_ok($$select public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    '{"uid":"x"}'::jsonb, now())$$,
  'P0001', 'invalid_event', 'a payload that is not an array is refused');
select is((select count(*)::int from public.events where feed_id is not null), 4,
  'the refused refreshes kept the old events');

-- An empty feed empties the rows (the feed is still reachable and valid).
select is(public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01', '[]'::jsonb, now()), 4,
  'an empty feed deletes every row');
select is((select count(*)::int from public.event_assignments a join public.events e on e.id = a.event_id
            where e.feed_id is not null), 0, 'their assignments go with them');
select is(public.refresh_calendar_feed('00000000-0000-0000-0000-00000000fe01',
    current_setting('t.payload')::jsonb, now()), 4, 'the feed fills again');

-- ---------------------------------------------------------------------------
-- record_calendar_feed_error
-- ---------------------------------------------------------------------------
select lives_ok($$select public.record_calendar_feed_error('00000000-0000-0000-0000-00000000fe01', 'unreachable')$$,
  'the subscriber records an error key');
select is((select last_error from public.calendar_feeds where id = '00000000-0000-0000-0000-00000000fe01'),
  'unreachable', 'last_error is set');
select is((select count(*)::int from public.events where feed_id is not null), 4,
  'a failed refresh keeps the old events');
select throws_ok($$select public.record_calendar_feed_error('00000000-0000-0000-0000-00000000fe01', 'https://x')$$,
  'P0001', 'invalid_error_key', 'an unknown key is refused');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select throws_ok($$select public.record_calendar_feed_error('00000000-0000-0000-0000-00000000fe01', 'timeout')$$,
  'P0001', 'forbidden', 'the other adult cannot record an error');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.record_calendar_feed_error('00000000-0000-0000-0000-00000000fe01', 'timeout')$$,
  'P0001', 'feed_not_found', 'an outsider gets feed_not_found');

-- ---------------------------------------------------------------------------
-- set_imported_event_assignments
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.set_imported_event_assignments(
    (select id from public.events where external_uid = 'weekly@example.test' order by start_time limit 1),
    array['00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000b2']::uuid[])$$,
  'the subscriber can assign too');
select is((select string_agg(distinct a.family_member_id::text, ',' order by a.family_member_id::text)
             from public.event_assignments a join public.events e on e.id = a.event_id
            where e.external_uid = 'weekly@example.test'),
  '00000000-0000-0000-0000-0000000000b2,00000000-0000-0000-0000-0000000000b5',
  'the assignments are replaced on every row of the UID');
select is((select count(*)::int from public.event_assignments a join public.events e on e.id = a.event_id
            where e.external_uid = 'weekly@example.test'), 4, 'two members on both dates');
select lives_ok($$select public.set_imported_event_assignments(
    (select id from public.events where external_uid = 'single@example.test'), array[]::uuid[])$$,
  'an empty list unassigns');
select throws_ok($$select public.set_imported_event_assignments(
    (select id from public.events where external_uid = 'single@example.test'),
    array['00000000-0000-0000-0000-0000000000b6']::uuid[])$$,
  'P0001', 'invalid_member', 'a member of another family is refused');
select throws_ok($$select public.set_imported_event_assignments(
    '00000000-0000-0000-0000-0000000e0009', array['00000000-0000-0000-0000-0000000000b3']::uuid[])$$,
  'P0001', 'not_imported', 'an ordinary event is refused with not_imported');
select throws_ok($$select public.set_imported_event_assignments(
    '00000000-0000-0000-0000-0000000e0008', array['00000000-0000-0000-0000-0000000000b3']::uuid[])$$,
  'P0001', 'event_not_found', 'the other adult''s private event does not exist for the caller');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.set_imported_event_assignments(
    (select id from public.events where external_uid = 'single@example.test' limit 1),
    array['00000000-0000-0000-0000-0000000000b6']::uuid[])$$,
  'P0001', 'event_not_found', 'an outsider gets event_not_found');
reset role;
select ok((select count(*) from public.events where external_uid = 'single@example.test') = 1,
  'the outsider''s probe used a real imported id');

-- ---------------------------------------------------------------------------
-- The #76 occurrence RPCs refuse an imported row
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select set_config('t.imp', (select id::text from public.events where external_uid = 'single@example.test'), true);
select throws_ok(format($$select public.delete_event_occurrence(%L::uuid, '2030-01-02'::date, 'this')$$,
    current_setting('t.imp')),
  'P0001', 'not_an_occurrence', 'delete_event_occurrence refuses an imported row');
select throws_ok(format($$select public.edit_event_occurrence(%L::uuid, '2030-01-02'::date, 'this',
    'Changed', null, null, '2030-01-02 17:00+00', '2030-01-02 18:00+00', false, 'family', null, null, null,
    array[]::uuid[])$$, current_setting('t.imp')),
  'P0001', 'not_an_occurrence', 'edit_event_occurrence refuses an imported row');
reset role;

select * from finish();
rollback;
