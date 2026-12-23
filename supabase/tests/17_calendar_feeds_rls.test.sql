-- #78 (T23): RLS on calendar feeds and imported events (D-26, D-32, spec criteria 2, 3 and 5).
-- Every adult of the family reads the feed; only its creator reads the URL, renames or deletes
-- it. Imported rows are read by every adult as Family events, but nobody writes them, or their
-- assignments, directly: the RPCs in 18 are the only way in.
--
-- People (made up): alex (subscriber) and sam are adults of F1, kid one is a child of F1;
-- jordan is the only adult of F2; riley has no family.
begin;
create extension if not exists pgtap with schema extensions;
select plan(48);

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
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000f2',
   '00000000-0000-0000-0000-0000000000a3', 'Jordan', 'adult', '#2563eb');
insert into public.calendar_feeds (id, family_id, created_by, name) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Example School');
insert into public.calendar_feed_sources (feed_id, family_id, created_by, url) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'https://school.example.test/secret-token/cal.ics');
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Imported', '2030-01-02 10:00+00', '2030-01-02 11:00+00',
   'family', 'family', '00000000-0000-0000-0000-00000000fe01', 'uid-1@example.test', '');
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type) values
  ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex family', '2030-01-03 10:00+00', '2030-01-03 11:00+00',
   'family', 'family');
insert into public.event_assignments (event_id, family_member_id, family_id) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000b3',
   '00000000-0000-0000-0000-0000000000f1');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- alex, the subscriber
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.calendar_feeds), 1, 'the subscriber reads the feed');
select is((select count(*)::int from public.calendar_feed_sources), 1, 'the subscriber reads the URL');
select is((select count(*)::int from public.events where feed_id is not null), 1,
  'the subscriber reads the imported event');
select lives_ok($$update public.calendar_feeds set name = 'Renamed School'
  where id = '00000000-0000-0000-0000-00000000fe01'$$, 'the subscriber can rename the feed');
select throws_ok($$update public.calendar_feeds set last_refreshed_at = now()
  where id = '00000000-0000-0000-0000-00000000fe01'$$,
  '42501', null, 'nobody updates last_refreshed_at directly');
select throws_ok($$update public.calendar_feeds set last_error = null, event_count = 0
  where id = '00000000-0000-0000-0000-00000000fe01'$$,
  '42501', null, 'nobody updates last_error or event_count directly');
select throws_ok($$update public.calendar_feed_sources set url = 'https://other.example.test/'$$,
  '42501', null, 'nobody updates a URL directly (remove and add instead)');

-- Direct writes to imported rows: refused even for the subscriber.
select throws_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Forged',
   '2030-01-04 10:00+00', '2030-01-04 11:00+00', 'family', 'family',
   '00000000-0000-0000-0000-00000000fe01', 'uid-forged@example.test', '')$$,
  '42501', null, 'the subscriber cannot insert an imported row directly');
update public.events set title = 'Changed' where id = '00000000-0000-0000-0000-0000000e0001';
delete from public.events where id = '00000000-0000-0000-0000-0000000e0001';
select is((select title from public.events where id = '00000000-0000-0000-0000-0000000e0001'), 'Imported',
  'the subscriber''s direct update and delete of an imported row affect 0 rows');
select throws_ok($$update public.events set feed_id = '00000000-0000-0000-0000-00000000fe01',
    external_uid = 'uid-x@example.test', external_recurrence_id = ''
  where id = '00000000-0000-0000-0000-0000000e0002'$$,
  '42501', null, 'an ordinary row cannot be turned into an imported row');
select throws_ok($$insert into public.event_assignments (event_id, family_member_id, family_id) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000b1',
   '00000000-0000-0000-0000-0000000000f1')$$,
  '42501', null, 'the subscriber cannot insert an assignment on an imported row directly');
delete from public.event_assignments where event_id = '00000000-0000-0000-0000-0000000e0001';
select is((select count(*)::int from public.event_assignments
            where event_id = '00000000-0000-0000-0000-0000000e0001'), 1,
  'the subscriber''s direct delete of an imported row''s assignment affects 0 rows');
-- The ordinary Family event is still writable as before.
select lives_ok($$update public.events set title = 'Alex family edited'
  where id = '00000000-0000-0000-0000-0000000e0002'$$, 'ordinary Family events stay editable');
select lives_ok($$insert into public.event_assignments (event_id, family_member_id, family_id) values
  ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000000b3',
   '00000000-0000-0000-0000-0000000000f1')$$,
  'ordinary Family events stay assignable');

-- ---------------------------------------------------------------------------
-- sam, the other adult
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is((select count(*)::int from public.calendar_feeds), 1, 'the other adult reads the feed');
select is((select name from public.calendar_feeds), 'Renamed School', 'the other adult reads its name');
select is((select count(*)::int from public.calendar_feed_sources), 0, 'the other adult reads 0 URL rows');
select is((select count(*)::int from public.events where feed_id is not null), 1,
  'the other adult reads the imported event');
select is((select visibility || '/' || calendar_type from public.events
            where id = '00000000-0000-0000-0000-0000000e0001'), 'family/family',
  'the imported event is a Family event');
select is((select count(*)::int from public.event_assignments
            where event_id = '00000000-0000-0000-0000-0000000e0001'), 1,
  'the other adult reads the imported event''s assignment');
update public.calendar_feeds set name = 'Sam rename' where id = '00000000-0000-0000-0000-00000000fe01';
delete from public.calendar_feeds where id = '00000000-0000-0000-0000-00000000fe01';
select throws_ok($$delete from public.calendar_feed_sources where feed_id = '00000000-0000-0000-0000-00000000fe01'$$,
  '42501', null, 'nobody deletes a source directly (it goes with its feed)');
update public.events set title = 'Sam changed' where id = '00000000-0000-0000-0000-0000000e0001';
delete from public.events where id = '00000000-0000-0000-0000-0000000e0001';
delete from public.event_assignments where event_id = '00000000-0000-0000-0000-0000000e0001';
select throws_ok($$insert into public.calendar_feed_sources (feed_id, family_id, created_by, url) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'https://evil.example.test/')$$,
  '42501', null, 'the other adult cannot add a source to the subscriber''s feed');
select throws_ok($$insert into public.calendar_feeds (family_id, created_by, name) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'As alex')$$,
  '42501', null, 'the other adult cannot add a feed in the subscriber''s name');
select throws_ok($$insert into public.event_assignments (event_id, family_member_id, family_id) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000b2',
   '00000000-0000-0000-0000-0000000000f1')$$,
  '42501', null, 'the other adult cannot insert an assignment on an imported row directly');
select throws_ok($$insert into public.events (family_id, created_by, title, start_time, end_time,
    visibility, calendar_type, feed_id, external_uid, external_recurrence_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'Forged by sam',
   '2030-01-04 10:00+00', '2030-01-04 11:00+00', 'family', 'family',
   '00000000-0000-0000-0000-00000000fe01', 'uid-sam@example.test', '')$$,
  '42501', null, 'the other adult cannot insert an imported row directly');
-- sam may add a feed of their own.
select lives_ok($$insert into public.calendar_feeds (id, family_id, created_by, name) values
  ('00000000-0000-0000-0000-00000000fe02', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Example Club')$$,
  'the other adult can add their own feed');
select lives_ok($$insert into public.calendar_feed_sources (feed_id, family_id, created_by, url) values
  ('00000000-0000-0000-0000-00000000fe02', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'https://club.example.test/cal.ics')$$,
  'the other adult can add their own feed''s source');

-- ---------------------------------------------------------------------------
-- jordan (another family) and riley (no family)
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select is((select count(*)::int from public.calendar_feeds), 0, 'an outsider reads 0 feeds');
select is((select count(*)::int from public.calendar_feed_sources), 0, 'an outsider reads 0 URLs');
select is((select count(*)::int from public.events where feed_id is not null), 0,
  'an outsider reads 0 imported events');
update public.calendar_feeds set name = 'Jordan rename';
delete from public.calendar_feeds;
update public.events set title = 'Jordan changed' where feed_id is not null;
delete from public.events where feed_id is not null;
select throws_ok($$insert into public.calendar_feeds (family_id, created_by, name) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a3', 'Outsider')$$,
  '42501', null, 'an outsider cannot add a feed to another family');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select is((select count(*)::int from public.calendar_feeds), 0, 'someone in no family reads 0 feeds');
select throws_ok($$insert into public.calendar_feeds (family_id, created_by, name) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a4', 'No family')$$,
  '42501', null, 'someone in no family cannot add a feed');
reset role;

-- anon
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$select count(*) from public.calendar_feeds$$, '42501', null, 'anon cannot read feeds');
select throws_ok($$select count(*) from public.calendar_feed_sources$$, '42501', null, 'anon cannot read URLs');
select throws_ok($$insert into public.calendar_feeds (family_id, created_by, name) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Anon')$$,
  '42501', null, 'anon cannot add a feed');
reset role;

-- Nothing the refused writers tried got through (checked as the table owner).
select is((select name from public.calendar_feeds where id = '00000000-0000-0000-0000-00000000fe01'),
  'Renamed School', 'the other adult''s and the outsider''s renames affected 0 rows');
select is((select count(*)::int from public.calendar_feeds), 2,
  'the other adult''s and the outsider''s deletes affected 0 feeds');
select is((select url from public.calendar_feed_sources where feed_id = '00000000-0000-0000-0000-00000000fe01'),
  'https://school.example.test/secret-token/cal.ics', 'the subscriber''s source is unchanged');
select is((select title from public.events where id = '00000000-0000-0000-0000-0000000e0001'), 'Imported',
  'the imported row is unchanged');
select is((select count(*)::int from public.event_assignments
            where event_id = '00000000-0000-0000-0000-0000000e0001'), 1,
  'the imported row''s assignment is unchanged');

-- ---------------------------------------------------------------------------
-- The 11th feed of a family is refused (D-34)
-- ---------------------------------------------------------------------------
insert into public.calendar_feeds (family_id, created_by, name)
select '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Feed ' || g
  from generate_series(3, 10) g;
select is((select count(*)::int from public.calendar_feeds where family_id = '00000000-0000-0000-0000-0000000000f1'),
  10, 'a family can have 10 feeds');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select throws_ok($$insert into public.calendar_feeds (family_id, created_by, name) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'Eleventh')$$,
  'P0001', 'too_many_feeds', 'the 11th feed of a family fails with too_many_feeds');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select lives_ok($$insert into public.calendar_feeds (family_id, created_by, name) values
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3', 'Other family feed')$$,
  'another family''s limit is its own');
reset role;

-- ---------------------------------------------------------------------------
-- The subscriber deletes the feed: the source, rows and assignments go with it
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$delete from public.calendar_feeds where id = '00000000-0000-0000-0000-00000000fe01'$$,
  'the subscriber can delete the feed');
reset role;
select is((select count(*)::int from public.calendar_feed_sources
            where feed_id = '00000000-0000-0000-0000-00000000fe01'), 0, 'its source is gone');
select is((select count(*)::int from public.events where feed_id = '00000000-0000-0000-0000-00000000fe01'), 0,
  'its imported rows are gone');
select is((select count(*)::int from public.event_assignments
            where event_id = '00000000-0000-0000-0000-0000000e0001'), 0, 'their assignments are gone');

select * from finish();
rollback;
