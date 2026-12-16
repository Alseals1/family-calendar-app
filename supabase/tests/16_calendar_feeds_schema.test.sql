-- #78 (T23): calendar subscriptions, the schema (PRD §9 Phase 2, D-26, D-31..D-34).
-- The two feed tables, the three new events columns, the (feed, UID, recurrence id) key and
-- the checks that keep an imported row a plain Family event. Ordinary events are unaffected.
--
-- People (made up): alex owns F1 and has a feed; jordan is the only adult of F2.
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

-- ---------------------------------------------------------------------------
-- Shape
-- ---------------------------------------------------------------------------
select has_table('public', 'calendar_feeds', 'calendar_feeds exists');
select has_table('public', 'calendar_feed_sources', 'calendar_feed_sources exists');
select columns_are('public', 'calendar_feeds',
  array['id', 'family_id', 'created_by', 'name', 'last_refreshed_at', 'last_attempt_at',
        'last_error', 'event_count', 'created_at', 'updated_at'],
  'calendar_feeds has exactly its columns (no URL)');
select columns_are('public', 'calendar_feed_sources',
  array['feed_id', 'family_id', 'created_by', 'url', 'created_at'],
  'calendar_feed_sources has exactly its columns');
select col_is_pk('public', 'calendar_feed_sources', 'feed_id', 'a feed has at most one source');
select has_column('public', 'events', 'feed_id', 'events.feed_id exists');
select has_column('public', 'events', 'external_uid', 'events.external_uid exists');
select has_column('public', 'events', 'external_recurrence_id', 'events.external_recurrence_id exists');
select col_type_is('public', 'events', 'feed_id', 'uuid', 'events.feed_id is uuid');
select col_is_null('public', 'events', 'feed_id', 'events.feed_id is nullable');
select fk_ok('public', 'events', array['feed_id', 'family_id'],
             'public', 'calendar_feeds', array['id', 'family_id'],
  'events (feed_id, family_id) references calendar_feeds (id, family_id)');
select fk_ok('public', 'calendar_feed_sources', array['feed_id', 'family_id'],
             'public', 'calendar_feeds', array['id', 'family_id'],
  'calendar_feed_sources (feed_id, family_id) references calendar_feeds (id, family_id)');
select col_is_unique('public', 'events', array['feed_id', 'external_uid', 'external_recurrence_id'],
  'events are unique on (feed_id, external_uid, external_recurrence_id)');
select has_index('public', 'calendar_feeds', 'calendar_feeds_family_id_idx', 'calendar_feeds_family_id_idx exists');
select has_index('public', 'calendar_feeds', 'calendar_feeds_created_by_idx', 'calendar_feeds_created_by_idx exists');
select has_trigger('public', 'calendar_feeds', 'calendar_feeds_set_updated_at', 'calendar_feeds has updated_at trigger');
select has_trigger('public', 'calendar_feeds', 'calendar_feeds_limit_per_family', 'calendar_feeds has the 10-per-family trigger');
select ok((select relrowsecurity from pg_class where oid = 'public.calendar_feeds'::regclass),
  'RLS is enabled on calendar_feeds');
select ok((select relrowsecurity from pg_class where oid = 'public.calendar_feed_sources'::regclass),
  'RLS is enabled on calendar_feed_sources');
select policies_are('public', 'calendar_feeds',
  array['calendar_feeds_select_family', 'calendar_feeds_insert_own', 'calendar_feeds_update_own',
        'calendar_feeds_delete_own'],
  'calendar_feeds has exactly its policies');
select policies_are('public', 'calendar_feed_sources',
  array['calendar_feed_sources_select_own', 'calendar_feed_sources_insert_own'],
  'calendar_feed_sources has exactly its policies (no update, no delete: the feed delete cascades)');
select ok(
  has_column_privilege('authenticated', 'public.calendar_feeds', 'name', 'update')
  and not has_column_privilege('authenticated', 'public.calendar_feeds', 'last_refreshed_at', 'update')
  and not has_column_privilege('authenticated', 'public.calendar_feeds', 'last_attempt_at', 'update')
  and not has_column_privilege('authenticated', 'public.calendar_feeds', 'last_error', 'update')
  and not has_column_privilege('authenticated', 'public.calendar_feeds', 'event_count', 'update')
  and not has_column_privilege('authenticated', 'public.calendar_feeds', 'created_by', 'update')
  and not has_column_privilege('authenticated', 'public.calendar_feeds', 'family_id', 'update'),
  'authenticated may update only name on calendar_feeds');
select ok(
  not has_any_column_privilege('authenticated', 'public.calendar_feed_sources', 'update')
  and not has_any_column_privilege('anon', 'public.calendar_feed_sources', 'update')
  and not has_any_column_privilege('anon', 'public.calendar_feeds', 'update'),
  'nobody updates a source, and anon updates no feed column');
select ok(
  not has_table_privilege('anon', 'public.calendar_feeds', 'select')
  and not has_table_privilege('anon', 'public.calendar_feed_sources', 'select')
  and not has_table_privilege('authenticated', 'public.calendar_feeds', 'truncate')
  and not has_table_privilege('authenticated', 'public.calendar_feed_sources', 'truncate'),
  'anon has no grant on either feed table, and nobody may truncate them');

-- ---------------------------------------------------------------------------
-- Fixtures, as postgres
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'jordan@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000f2', 'Example Family Two', '00000000-0000-0000-0000-0000000000a3');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000f2',
   '00000000-0000-0000-0000-0000000000a3', 'Jordan', 'adult', '#2563eb');
insert into public.calendar_feeds (id, family_id, created_by, name) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Example School');

-- ---------------------------------------------------------------------------
-- Feed checks
-- ---------------------------------------------------------------------------
select throws_ok($$insert into public.calendar_feeds (family_id, created_by, name) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', '   ')$$,
  '23514', null, 'a blank feed name is refused');
select throws_ok($$insert into public.calendar_feeds (family_id, created_by, name) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', repeat('n', 81))$$,
  '23514', null, 'a feed name over 80 characters is refused');
select lives_ok($$insert into public.calendar_feeds (id, family_id, created_by, name) values
  ('00000000-0000-0000-0000-00000000fe02', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', repeat('n', 80))$$,
  'a feed name of 80 characters is accepted');
select throws_ok($$update public.calendar_feeds set last_error = 'something_else'
  where id = '00000000-0000-0000-0000-00000000fe01'$$,
  '23514', null, 'last_error must be one of the stable keys');
select lives_ok($$update public.calendar_feeds set last_error = 'blocked_address'
  where id = '00000000-0000-0000-0000-00000000fe01'$$,
  'last_error accepts a stable key');
select throws_ok($$insert into public.calendar_feed_sources (feed_id, family_id, created_by, url) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'https://example.test/' || repeat('a', 2100))$$,
  '23514', null, 'a URL over 2,048 characters is refused');
select throws_ok($$insert into public.calendar_feed_sources (feed_id, family_id, created_by, url) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f2',
   '00000000-0000-0000-0000-0000000000a1', 'https://example.test/cal.ics')$$,
  '23503', null, 'a source cannot point at a feed of another family');
select lives_ok($$insert into public.calendar_feed_sources (feed_id, family_id, created_by, url) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'https://example.test/cal.ics')$$,
  'a source for the feed is accepted');

-- ---------------------------------------------------------------------------
-- Imported rows on events
-- ---------------------------------------------------------------------------
select lives_ok($$insert into public.events (id, family_id, created_by, title, start_time, end_time,
    visibility, calendar_type) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Ordinary', '2030-01-01 10:00+00', '2030-01-01 11:00+00',
   'private', 'personal')$$,
  'an ordinary event (feed_id null) is unaffected');
select lives_ok($$insert into public.events (id, family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Imported', '2030-01-02 10:00+00', '2030-01-02 11:00+00',
   'family', 'family', '00000000-0000-0000-0000-00000000fe01', 'uid-1@example.test', '')$$,
  'an imported Family event is accepted');
select throws_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Dup',
   '2030-01-02 10:00+00', '2030-01-02 11:00+00', 'family', 'family',
   '00000000-0000-0000-0000-00000000fe01', 'uid-1@example.test', '')$$,
  '23505', null, 'the same (feed, UID, recurrence id) cannot be stored twice');
select lives_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Other date',
   '2030-01-09 10:00+00', '2030-01-09 11:00+00', 'family', 'family',
   '00000000-0000-0000-0000-00000000fe01', 'uid-1@example.test', '2030-01-09T10:00:00.000Z')$$,
  'the same UID with another recurrence id is a separate row');
select throws_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Shared import',
   '2030-01-02 10:00+00', '2030-01-02 11:00+00', 'shared', 'personal',
   '00000000-0000-0000-0000-00000000fe01', 'uid-2@example.test', '')$$,
  '23514', null, 'an imported row that is not a Family event fails its check');
select throws_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, repeat_rule, repeat_time_zone, feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Repeating import',
   '2030-01-02 10:00+00', '2030-01-02 11:00+00', 'family', 'family', 'weekly', 'UTC',
   '00000000-0000-0000-0000-00000000fe01', 'uid-3@example.test', '')$$,
  '23514', null, 'an imported row with a repeat rule fails its check');
select throws_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, feed_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Half import',
   '2030-01-02 10:00+00', '2030-01-02 11:00+00', 'family', 'family',
   '00000000-0000-0000-0000-00000000fe01')$$,
  '23514', null, 'feed_id without a UID and recurrence id fails its check');
select throws_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'No feed',
   '2030-01-02 10:00+00', '2030-01-02 11:00+00', 'family', 'family', 'uid-4@example.test', '')$$,
  '23514', null, 'a UID without a feed fails its check');
select throws_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3', 'Wrong family',
   '2030-01-02 10:00+00', '2030-01-02 11:00+00', 'family', 'family',
   '00000000-0000-0000-0000-00000000fe01', 'uid-5@example.test', '')$$,
  '23503', null, 'an imported row cannot point at a feed of another family');
select throws_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Long uid',
   '2030-01-02 10:00+00', '2030-01-02 11:00+00', 'family', 'family',
   '00000000-0000-0000-0000-00000000fe01', repeat('u', 1001), '')$$,
  '23514', null, 'a UID over 1,000 characters is refused');

-- Deleting a feed takes its source and its imported rows (and their assignments) with it.
insert into public.event_assignments (event_id, family_member_id, family_id) values
  ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000000b1',
   '00000000-0000-0000-0000-0000000000f1');
delete from public.calendar_feeds where id = '00000000-0000-0000-0000-00000000fe01';
select is((select count(*)::int from public.events where feed_id is not null), 0,
  'deleting a feed deletes its imported rows');
select is((select count(*)::int from public.calendar_feed_sources), 0,
  'deleting a feed deletes its source');
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000e0001'), 1,
  'deleting a feed leaves ordinary events alone');

select * from finish();
rollback;
