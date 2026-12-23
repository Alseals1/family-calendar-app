-- #78 (T23): leaving takes the leaver's feeds along (D-32, spec criterion 15).
-- leave_family by the subscriber and remove_member of the subscriber delete their feeds,
-- sources, imported rows and those rows' assignments. The other adult's feeds stay. The last
-- adult leaving deletes the family (D-15) with its feeds.
--
-- People (made up):
--   F1: alex (owner) and sam; alex leaves. Both have a feed.
--   F3: casey (owner) and dana; casey removes dana. Both have a feed.
--   F2: jordan is the only adult, with a feed; jordan leaves.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sam@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'jordan@example.test'),
  ('00000000-0000-0000-0000-0000000000a5', 'casey@example.test'),
  ('00000000-0000-0000-0000-0000000000a6', 'dana@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000f2', 'Example Family Two', '00000000-0000-0000-0000-0000000000a3'),
  ('00000000-0000-0000-0000-0000000000f3', 'Example Family Three', '00000000-0000-0000-0000-0000000000a5');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult', '#16a34a'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f1',
   null, 'Kid One', 'child', '#ea580c'),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000f2',
   '00000000-0000-0000-0000-0000000000a3', 'Jordan', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000f3',
   '00000000-0000-0000-0000-0000000000a5', 'Casey', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000f3',
   '00000000-0000-0000-0000-0000000000a6', 'Dana', 'adult', '#16a34a'),
  ('00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000f3',
   null, 'Kid Three', 'child', '#ea580c');

-- One feed per adult: fe0<n> belongs to the adult a<n>.
insert into public.calendar_feeds (id, family_id, created_by, name) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Alex school'),
  ('00000000-0000-0000-0000-00000000fe02', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'Sam club'),
  ('00000000-0000-0000-0000-00000000fe03', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3', 'Jordan school'),
  ('00000000-0000-0000-0000-00000000fe05', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a5', 'Casey school'),
  ('00000000-0000-0000-0000-00000000fe06', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a6', 'Dana club');
insert into public.calendar_feed_sources (feed_id, family_id, created_by, url)
select id, family_id, created_by, 'https://feeds.example.test/' || id || '.ics' from public.calendar_feeds;
-- One imported row per feed, assigned to the family's child or the other adult.
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           feed_id, external_uid, external_recurrence_id)
select ('00000000-0000-0000-0000-0000000e00' || right(f.id::text, 2))::uuid, f.family_id, f.created_by,
       'Imported ' || f.name, '2030-01-02 10:00+00', '2030-01-02 11:00+00', 'family', 'family',
       f.id, 'uid-' || f.id || '@example.test', ''
  from public.calendar_feeds f;
insert into public.event_assignments (event_id, family_member_id, family_id) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000e0005', '00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000f3'),
  ('00000000-0000-0000-0000-0000000e0006', '00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000f3');

-- ---------------------------------------------------------------------------
-- alex (subscriber and owner) leaves F1; sam stays
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.leave_family()$$, 'alex leaves F1');
reset role;
select is((select count(*)::int from public.calendar_feeds where created_by = '00000000-0000-0000-0000-0000000000a1'), 0,
  'the leaver''s feeds are deleted');
select is((select count(*)::int from public.calendar_feed_sources where created_by = '00000000-0000-0000-0000-0000000000a1'), 0,
  'the leaver''s sources are deleted');
select is((select count(*)::int from public.events where feed_id = '00000000-0000-0000-0000-00000000fe01'
                                                      or id = '00000000-0000-0000-0000-0000000e0001'), 0,
  'the leaver''s imported rows are deleted');
select is((select count(*)::int from public.event_assignments where event_id = '00000000-0000-0000-0000-0000000e0001'), 0,
  'and their assignments');
select is((select count(*)::int from public.calendar_feeds where id = '00000000-0000-0000-0000-00000000fe02'), 1,
  'the other adult''s feed stays');
select is((select count(*)::int from public.event_assignments where event_id = '00000000-0000-0000-0000-0000000e0002'), 1,
  'the other adult''s imported row keeps its assignment');
select is((select created_by::text from public.families where id = '00000000-0000-0000-0000-0000000000f1'),
  '00000000-0000-0000-0000-0000000000a2', 'D-15 still hands the family to the other adult');

-- ---------------------------------------------------------------------------
-- casey (owner) removes dana from F3
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}';
select lives_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b7')$$, 'casey removes dana');
reset role;
select is((select count(*)::int from public.calendar_feeds where id = '00000000-0000-0000-0000-00000000fe06'), 0,
  'the removed adult''s feed is deleted');
select is((select count(*)::int from public.calendar_feed_sources where feed_id = '00000000-0000-0000-0000-00000000fe06'), 0,
  'and its source');
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000e0006'), 0,
  'and its imported rows');
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000e0005'), 1,
  'the remover''s imported row stays');

-- ---------------------------------------------------------------------------
-- jordan, the only adult, leaves F2: the family goes with its feeds
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select lives_ok($$select public.leave_family()$$, 'jordan leaves F2');
reset role;
select is((select count(*)::int from public.calendar_feeds where family_id = '00000000-0000-0000-0000-0000000000f2'), 0,
  'the deleted family''s feeds are gone');
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000e0003'), 0,
  'and their imported rows');

select * from finish();
rollback;
