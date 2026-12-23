-- T34 (#120): wall display links and the display_snapshot read.
--
-- display_snapshot is one of the three functions `anon` may execute (the others take a one-time
-- reminder ticket: 23_reminders_sender.test.sql), and it bypasses RLS, so this file
-- proves what it can NOT do: no Private or Shared row of either adult, nothing of another
-- family, nothing for a revoked, unknown or malformed token, no window far from now, and no
-- field beyond the ones the wall display draws.
--
-- People (all made up): A = alex (owner) and B = sam, adults of F1, with child K1;
-- C = jordan, adult of F2; U = riley, no family.
begin;
create extension if not exists pgtap with schema extensions;
select plan(94);

-- ---------------------------------------------------------------------------
-- Structure
-- ---------------------------------------------------------------------------

select has_table('public', 'display_links', 'display_links exists');
select columns_are('public', 'display_links',
  array['id', 'family_id', 'label', 'token_hash', 'created_by', 'created_at', 'revoked_at', 'last_seen_at'],
  'display_links has exactly its columns');
select ok((select relrowsecurity from pg_class where oid = 'public.display_links'::regclass),
  'RLS is enabled on display_links');
select policies_are('public', 'display_links', array['display_links_select_family_adult'],
  'display_links has only a select policy');
select has_function('public', 'display_snapshot', array['text', 'timestamp with time zone', 'timestamp with time zone'],
  'display_snapshot(text, timestamptz, timestamptz) exists');
select is_definer('public', 'display_snapshot', array['text', 'timestamp with time zone', 'timestamp with time zone'],
  'display_snapshot is security definer');
select is_definer('public', 'create_display_link', array['text'], 'create_display_link is security definer');
select is_definer('public', 'revoke_display_link', array['uuid'], 'revoke_display_link is security definer');
select is(
  (select count(*) from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('display_snapshot', 'create_display_link', 'revoke_display_link')
      and 'search_path=""' = any(p.proconfig)),
  3::bigint, 'the three functions pin an empty search_path');

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

select ok(
  not has_table_privilege('anon', 'public.display_links', 'select, insert, update, delete, truncate')
  and not has_any_column_privilege('anon', 'public.display_links', 'select, insert, update'),
  'anon has no privilege on display_links');
select ok(
  not has_table_privilege('authenticated', 'public.display_links', 'insert, update, delete, truncate')
  and not has_any_column_privilege('authenticated', 'public.display_links', 'insert, update'),
  'authenticated cannot write display_links directly');
select ok(
  not has_column_privilege('authenticated', 'public.display_links', 'token_hash', 'select'),
  'authenticated cannot read token_hash');
select ok(
  has_function_privilege('anon', 'public.display_snapshot(text, timestamptz, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.display_snapshot(text, timestamptz, timestamptz)', 'execute')
  and not has_function_privilege('public', 'public.display_snapshot(text, timestamptz, timestamptz)', 'execute'),
  'only anon can execute display_snapshot');
select ok(
  has_function_privilege('authenticated', 'public.create_display_link(text)', 'execute')
  and has_function_privilege('authenticated', 'public.revoke_display_link(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.create_display_link(text)', 'execute')
  and not has_function_privilege('anon', 'public.revoke_display_link(uuid)', 'execute'),
  'only authenticated can execute the two write functions');
-- An exact list: a function added later that anon can run fails here.
select results_eq(
  $$select p.proname::text collate "default" from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and has_function_privilege('anon', p.oid, 'execute')
     order by 1$$,
  array['claim_due_reminders', 'display_snapshot', 'forget_push_devices'],
  'anon can execute only the wall display read and the two reminder ticket functions');
select is_empty(
  $$select p.proname from pg_proc p
     where p.pronamespace = 'private'::regnamespace
       and has_function_privilege('anon', p.oid, 'execute')$$,
  'anon can execute no private function');
select is_empty(
  $$select tablename, policyname from pg_policies
     where schemaname = 'public' and roles && array['anon', 'public']::name[]$$,
  'no policy on a public table applies to anon');

-- ---------------------------------------------------------------------------
-- Fixtures. Times hang off today (UTC), because the snapshot window must be near now.
-- ---------------------------------------------------------------------------

select set_config('t.today', (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')::text, true);
create function pg_temp.today() returns timestamptz language sql stable
  as $$ select current_setting('t.today')::timestamptz $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sam@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'jordan@example.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'riley@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000f2', 'Example Family Two', '00000000-0000-0000-0000-0000000000a3');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color, created_at) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#1a2b3c', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult', '#2b3c4d', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1',
   null, 'Kid One', 'child', '#3c4d5e', now() - interval '4 days'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f2',
   '00000000-0000-0000-0000-0000000000a3', 'Jordan', 'adult', '#4d5e6f', now());

-- F1 Family events: a one-off with notes and a place, an all-day event, a weekly series with one
-- moved and one cancelled date, and an old series whose only trace in the window is an override
-- moved into it. Two one-offs outside the window.
insert into public.events (id, family_id, created_by, title, description, location, start_time, end_time,
                           is_all_day, visibility, calendar_type, repeat_rule, repeat_until, repeat_time_zone) values
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Pizza night', 'SECRETNOTE door code', 'SECRETPLACE street', pg_temp.today() + interval '18 hours', pg_temp.today() + interval '19 hours',
   false, 'family', 'family', null, null, null),
  ('00000000-0000-0000-0000-000000000e02', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2',
   'School closed', null, null, pg_temp.today() + interval '1 day', pg_temp.today() + interval '2 days',
   true, 'family', 'family', null, null, null),
  ('00000000-0000-0000-0000-000000000e03', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Swim lesson', null, null, pg_temp.today() - interval '14 days' + interval '15 hours', pg_temp.today() - interval '14 days' + interval '16 hours',
   false, 'family', 'family', 'weekly', null, 'UTC'),
  ('00000000-0000-0000-0000-000000000e04', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Old series', null, null, pg_temp.today() - interval '84 days' + interval '9 hours', pg_temp.today() - interval '84 days' + interval '10 hours',
   false, 'family', 'family', 'weekly', (pg_temp.today() at time zone 'UTC')::date - 70, 'UTC'),
  ('00000000-0000-0000-0000-000000000e05', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Long ago', null, null, pg_temp.today() - interval '40 days', pg_temp.today() - interval '40 days' + interval '1 hour',
   false, 'family', 'family', null, null, null),
  ('00000000-0000-0000-0000-000000000e06', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Next month', null, null, pg_temp.today() + interval '30 days', pg_temp.today() + interval '30 days' + interval '1 hour',
   false, 'family', 'family', null, null, null),
  -- F2 Family event
  ('00000000-0000-0000-0000-000000000e20', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3',
   'Jordan picnic', null, null, pg_temp.today() + interval '18 hours', pg_temp.today() + interval '19 hours',
   false, 'family', 'family', null, null, null);
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           series_id, occurrence_date, is_cancelled) values
  ('00000000-0000-0000-0000-000000000e07', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Swim lesson moved', pg_temp.today() + interval '17 hours', pg_temp.today() + interval '18 hours', 'family', 'family',
   '00000000-0000-0000-0000-000000000e03', (pg_temp.today() at time zone 'UTC')::date, false),
  ('00000000-0000-0000-0000-000000000e08', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Swim lesson', pg_temp.today() + interval '7 days 15 hours', pg_temp.today() + interval '7 days 16 hours', 'family', 'family',
   '00000000-0000-0000-0000-000000000e03', (pg_temp.today() at time zone 'UTC')::date + 7, true),
  ('00000000-0000-0000-0000-000000000e09', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'Old series makeup', pg_temp.today() + interval '3 days 9 hours', pg_temp.today() + interval '3 days 10 hours', 'family', 'family',
   '00000000-0000-0000-0000-000000000e04', (pg_temp.today() at time zone 'UTC')::date - 77, false);
insert into public.event_assignments (event_id, family_member_id, family_id) values
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-000000000e06', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1');

-- ---------------------------------------------------------------------------
-- create_display_link
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$select set_config('t.kitchen', public.create_display_link('  Kitchen  '), true)$$,
  'A creates a link');
select matches(current_setting('t.kitchen'), '^[A-Za-z0-9_-]{43}$', 'the token is 43 base64url characters');
select throws_ok($$select public.create_display_link('')$$, '22023', 'display_label_invalid', 'an empty label is refused');
select throws_ok($$select public.create_display_link('   ')$$, '22023', 'display_label_invalid', 'a blank label is refused');
select throws_ok($$select public.create_display_link(null)$$, '22023', 'display_label_invalid', 'a null label is refused');
select throws_ok($$select public.create_display_link(repeat('x', 41))$$, '22023', 'display_label_invalid',
  'a 41 character label is refused');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select lives_ok($$select set_config('t.sam', public.create_display_link(repeat('y', 40)), true)$$,
  'B creates a second link with a 40 character label');
select lives_ok($$select set_config('t.third', public.create_display_link('Hall'), true)$$, 'B creates a third link');
select throws_ok($$select public.create_display_link('Fourth')$$, 'P0001', 'display_link_limit',
  'a 4th active link is refused');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select lives_ok($$select set_config('t.jordan', public.create_display_link('Jordan kitchen'), true)$$,
  'C creates a link in F2; the limit is per family');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select throws_ok($$select public.create_display_link('Kitchen')$$, 'P0001', 'no_family',
  'U, with no family, cannot create a link');
reset role;

select is(
  (select l.token_hash from public.display_links l where l.family_id = '00000000-0000-0000-0000-0000000000f1' and l.label = 'Kitchen'),
  encode(sha256(convert_to(current_setting('t.kitchen'), 'UTF8')), 'hex'),
  'only the sha256 of the token is stored, and the label is trimmed');
select is_empty(
  $$select 1 from public.display_links l
     where to_jsonb(l)::text like '%' || current_setting('t.kitchen') || '%'$$,
  'no column holds the token');
select is(
  (select l.created_by from public.display_links l where l.family_id = '00000000-0000-0000-0000-0000000000f1' and l.label = 'Kitchen'),
  '00000000-0000-0000-0000-0000000000a1'::uuid, 'the creator comes from the session');

-- ---------------------------------------------------------------------------
-- Who can and cannot read or write the table
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  (select count(*) from (
     select id, label, created_by, created_at, revoked_at, last_seen_at from public.display_links) l),
  3::bigint, 'A sees the 3 links of F1');
select throws_ok($$select token_hash from public.display_links$$, '42501', null, 'A cannot select token_hash');
select throws_ok($$select * from public.display_links$$, '42501', null, 'select * fails, because it includes token_hash');
select throws_ok(
  $$insert into public.display_links (family_id, label, token_hash)
    values ('00000000-0000-0000-0000-0000000000f1', 'Direct', repeat('a', 64))$$,
  '42501', null, 'A cannot insert a link directly');
select throws_ok($$update public.display_links set label = 'Changed'$$, '42501', null, 'A cannot update a link directly');
select throws_ok($$update public.display_links set revoked_at = null$$, '42501', null, 'A cannot bring a link back');
select throws_ok($$delete from public.display_links$$, '42501', null, 'A cannot delete a link directly');
select throws_ok(
  $$select public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today() + interval '8 days')$$,
  '42501', null, 'a signed-in user cannot call display_snapshot');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is((select count(id) from public.display_links), 3::bigint, 'B sees the 3 links of F1');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select results_eq($$select label from public.display_links$$, array['Jordan kitchen'], 'C sees only the link of F2');
select is_empty(
  $$select id from public.display_links where family_id = '00000000-0000-0000-0000-0000000000f1'$$,
  'C sees no link of F1');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select is_empty($$select id from public.display_links$$, 'U sees no link');
reset role;

-- ---------------------------------------------------------------------------
-- anon calls no other function and reads no table directly
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"role":"anon"}';
set local role anon;
select throws_ok($$select public.create_display_link('Kitchen')$$, '42501', null, 'anon cannot create a link');
select throws_ok($$select public.revoke_display_link('00000000-0000-0000-0000-0000000000a1')$$, '42501', null,
  'anon cannot revoke a link');
select throws_ok($$select public.create_family('X', 'Y', '#16a34a')$$, '42501', null, 'anon cannot create a family');
select throws_ok($$select public.create_invitation('casey@example.test')$$, '42501', null, 'anon cannot invite');
select throws_ok($$select id from public.display_links$$, '42501', null, 'anon cannot read display_links');
select throws_ok($$select id from public.profiles$$, '42501', null, 'anon cannot read profiles');
select is_empty($$select id from public.events$$, 'anon reads no events');
select is_empty($$select id from public.event_assignments$$, 'anon reads no event_assignments');
select is_empty($$select id from public.families$$, 'anon reads no families');
select is_empty($$select id from public.family_members$$, 'anon reads no family_members');
select is_empty($$select id from public.family_invitations$$, 'anon reads no family_invitations');

-- ---------------------------------------------------------------------------
-- display_snapshot: what a valid token returns
-- ---------------------------------------------------------------------------

select set_config('t.snap',
  public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today() + interval '8 days')::text, true);

select results_eq(
  $$select e ->> 'id' from jsonb_array_elements(current_setting('t.snap')::jsonb -> 'events') e order by 1$$,
  array['00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-000000000e02',
        '00000000-0000-0000-0000-000000000e03', '00000000-0000-0000-0000-000000000e04',
        '00000000-0000-0000-0000-000000000e07', '00000000-0000-0000-0000-000000000e08',
        '00000000-0000-0000-0000-000000000e09'],
  'it returns the one-off, the all-day event, both series and their changed dates, and nothing outside the window');
select results_eq(
  $$select e ->> 'is_cancelled' from jsonb_array_elements(current_setting('t.snap')::jsonb -> 'events') e
     where e ->> 'id' = '00000000-0000-0000-0000-000000000e08'$$,
  array['true'], 'a cancelled date is marked, so the display can drop it');
select is(
  current_setting('t.snap')::jsonb -> 'members',
  '[{"id":"00000000-0000-0000-0000-0000000000b1","name":"Alex","color":"#1a2b3c","kind":"adult"},
    {"id":"00000000-0000-0000-0000-0000000000b2","name":"Sam","color":"#2b3c4d","kind":"adult"},
    {"id":"00000000-0000-0000-0000-0000000000c1","name":"Kid One","color":"#3c4d5e","kind":"child"}]'::jsonb,
  'members carry only id, name, color and kind, adults first');
select is(
  current_setting('t.snap')::jsonb -> 'assignments',
  '[{"event_id":"00000000-0000-0000-0000-000000000e01","member_id":"00000000-0000-0000-0000-0000000000b1"},
    {"event_id":"00000000-0000-0000-0000-000000000e01","member_id":"00000000-0000-0000-0000-0000000000c1"}]'::jsonb,
  'assignments cover only the returned events');
select results_eq(
  $$select k from jsonb_object_keys(current_setting('t.snap')::jsonb) k order by 1$$,
  array['assignments', 'events', 'members'], 'the snapshot has three keys: no family name');
select results_eq(
  $$select distinct k from jsonb_array_elements(current_setting('t.snap')::jsonb -> 'events') e,
      jsonb_object_keys(e) k order by 1$$,
  array['end_time', 'id', 'is_all_day', 'is_cancelled', 'occurrence_date', 'repeat_rule', 'repeat_time_zone',
        'repeat_until', 'series_id', 'start_time', 'title'],
  'an event has exactly 11 fields: no description, location, creator or visibility');
select unalike(current_setting('t.snap'), '%SECRETNOTE%', 'the notes are not in the snapshot');
select unalike(current_setting('t.snap'), '%SECRETPLACE%', 'the place is not in the snapshot');
select unalike(current_setting('t.snap'), '%@example.test%', 'no email is in the snapshot');
select unalike(current_setting('t.snap'), '%Example Family%', 'the family name is not in the snapshot');

-- A link of another family reaches only its own family
select set_config('t.snap2',
  public.display_snapshot(current_setting('t.jordan'), pg_temp.today(), pg_temp.today() + interval '8 days')::text, true);
select results_eq(
  $$select e ->> 'title' from jsonb_array_elements(current_setting('t.snap2')::jsonb -> 'events') e$$,
  array['Jordan picnic'], 'the link of F2 returns the event of F2 only');
select results_eq(
  $$select m ->> 'name' from jsonb_array_elements(current_setting('t.snap2')::jsonb -> 'members') m$$,
  array['Jordan'], 'the link of F2 returns the members of F2 only');
select is(current_setting('t.snap2')::jsonb -> 'assignments', '[]'::jsonb, 'an empty list is [], not null');
select unalike(current_setting('t.snap'), '%Jordan%', 'the link of F1 returns nothing of F2');

-- ---------------------------------------------------------------------------
-- No trace of a Private or Shared event: the snapshot does not change when they are added
-- ---------------------------------------------------------------------------

reset role;
-- No caller while the fixtures are written: check_series_row looks at the role in the JWT.
set local request.jwt.claims = '';
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           repeat_rule, repeat_time_zone) values
  ('00000000-0000-0000-0000-000000000e11', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'HIDDEN A private', pg_temp.today() + interval '18 hours', pg_temp.today() + interval '19 hours', 'private', 'personal', null, null),
  ('00000000-0000-0000-0000-000000000e12', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'HIDDEN A shared', pg_temp.today() + interval '18 hours', pg_temp.today() + interval '19 hours', 'shared', 'personal', null, null),
  ('00000000-0000-0000-0000-000000000e13', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2',
   'HIDDEN B private', pg_temp.today() + interval '18 hours', pg_temp.today() + interval '19 hours', 'private', 'personal', null, null),
  ('00000000-0000-0000-0000-000000000e14', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2',
   'HIDDEN B shared', pg_temp.today() + interval '18 hours', pg_temp.today() + interval '19 hours', 'shared', 'personal', null, null),
  ('00000000-0000-0000-0000-000000000e15', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'HIDDEN A private series', pg_temp.today() - interval '7 days' + interval '8 hours', pg_temp.today() - interval '7 days' + interval '9 hours',
   'private', 'personal', 'weekly', 'UTC'),
  ('00000000-0000-0000-0000-000000000e16', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2',
   'HIDDEN B shared series', pg_temp.today() - interval '7 days' + interval '8 hours', pg_temp.today() - interval '7 days' + interval '9 hours',
   'shared', 'personal', 'weekly', 'UTC');
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           series_id, occurrence_date) values
  ('00000000-0000-0000-0000-000000000e17', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'HIDDEN A private moved date', pg_temp.today() + interval '10 hours', pg_temp.today() + interval '11 hours', 'private', 'personal',
   '00000000-0000-0000-0000-000000000e15', (pg_temp.today() at time zone 'UTC')::date);
insert into public.event_assignments (event_id, family_member_id, family_id) values
  ('00000000-0000-0000-0000-000000000e11', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-000000000e14', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1');

set local role anon;
select is(
  public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today() + interval '8 days'),
  current_setting('t.snap')::jsonb,
  'Private and Shared events of both adults, also on a child or in a series, change nothing');
select unalike(
  public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today() + interval '8 days')::text,
  '%HIDDEN%', 'no Private or Shared title comes back');

-- ---------------------------------------------------------------------------
-- Tokens that return nothing, and windows that are refused
-- ---------------------------------------------------------------------------

select is(public.display_snapshot(repeat('A', 43), pg_temp.today(), pg_temp.today() + interval '8 days'), null,
  'an unknown token returns null');
select is(public.display_snapshot('', pg_temp.today(), pg_temp.today() + interval '8 days'), null,
  'an empty token returns null');
select is(public.display_snapshot(null, pg_temp.today(), pg_temp.today() + interval '8 days'), null,
  'a null token returns null');
select is(public.display_snapshot(current_setting('t.kitchen') || 'A', pg_temp.today(), pg_temp.today() + interval '8 days'), null,
  'a token of the wrong length returns null');
select is(
  public.display_snapshot(encode(sha256(convert_to(current_setting('t.kitchen'), 'UTF8')), 'hex'),
    pg_temp.today(), pg_temp.today() + interval '8 days'),
  null, 'the stored hash is not a token');

select throws_ok(
  $$select public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today())$$,
  '22023', 'display_window_invalid', 'an empty window is refused');
select throws_ok(
  $$select public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), null)$$,
  '22023', 'display_window_invalid', 'a window with no end is refused');
select throws_ok(
  $$select public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today() + interval '8 days 2 hours')$$,
  '22023', 'display_window_invalid', 'a window over 8 days and 1 hour is refused');
select lives_ok(
  $$select public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today() + interval '8 days 1 hour')$$,
  '8 days and 1 hour is allowed, for the week the clocks go back');
select throws_ok(
  $$select public.display_snapshot(current_setting('t.kitchen'), now() - interval '3 days', now() + interval '1 day')$$,
  '22023', 'display_window_invalid', 'a window that starts 3 days ago is refused');
select throws_ok(
  $$select public.display_snapshot(current_setting('t.kitchen'), now() + interval '2 days', now() + interval '3 days')$$,
  '22023', 'display_window_invalid', 'a window that starts in 2 days is refused');
reset role;

-- ---------------------------------------------------------------------------
-- last_seen_at moves at most once an hour. now() is fixed inside this transaction, so the
-- earlier visits are written by hand.
-- ---------------------------------------------------------------------------

select is((select last_seen_at from public.display_links where family_id = '00000000-0000-0000-0000-0000000000f1' and label = 'Kitchen'), now(),
  'the first call sets last_seen_at');
update public.display_links set last_seen_at = now() - interval '30 minutes' where family_id = '00000000-0000-0000-0000-0000000000f1' and label = 'Kitchen';
set local role anon;
select public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today() + interval '8 days') is not null as called \gset
reset role;
select is((select last_seen_at from public.display_links where family_id = '00000000-0000-0000-0000-0000000000f1' and label = 'Kitchen'), now() - interval '30 minutes',
  'a call within the hour does not change it');
update public.display_links set last_seen_at = now() - interval '61 minutes' where family_id = '00000000-0000-0000-0000-0000000000f1' and label = 'Kitchen';
set local role anon;
select public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today() + interval '8 days') is not null as called \gset
reset role;
select is((select last_seen_at from public.display_links where family_id = '00000000-0000-0000-0000-0000000000f1' and label = 'Kitchen'), now(),
  'a call after an hour moves it');

-- ---------------------------------------------------------------------------
-- revoke_display_link
-- ---------------------------------------------------------------------------

select set_config('t.kitchen_id', (select id::text from public.display_links where family_id = '00000000-0000-0000-0000-0000000000f1' and label = 'Kitchen'), true);
select set_config('t.hall_id', (select id::text from public.display_links where family_id = '00000000-0000-0000-0000-0000000000f1' and label = 'Hall'), true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.revoke_display_link(current_setting('t.kitchen_id')::uuid)$$,
  'P0001', 'display_link_not_found', 'C cannot revoke a link of F1');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select throws_ok($$select public.revoke_display_link(current_setting('t.kitchen_id')::uuid)$$,
  'P0001', 'display_link_not_found', 'U cannot revoke a link of F1');
reset role;
select is((select revoked_at from public.display_links where family_id = '00000000-0000-0000-0000-0000000000f1' and label = 'Kitchen'), null, 'the link of F1 is still active');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select lives_ok($$select public.revoke_display_link(current_setting('t.kitchen_id')::uuid)$$,
  'B, who did not create it, revokes the link of A');
select throws_ok($$select public.revoke_display_link(current_setting('t.kitchen_id')::uuid)$$,
  'P0001', 'display_link_not_found', 'a revoked link cannot be revoked again');
select lives_ok($$select public.create_display_link('Fourth')$$, 'a revoke frees a slot');
reset role;

set local role anon;
select is(
  public.display_snapshot(current_setting('t.kitchen'), pg_temp.today(), pg_temp.today() + interval '8 days'),
  null, 'a revoked link returns null');
reset role;

-- ---------------------------------------------------------------------------
-- The link belongs to the family: it survives its creator leaving, and goes with the family
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select lives_ok($$select public.leave_family()$$, 'B leaves F1');
reset role;
set local role anon;
select isnt(
  public.display_snapshot(current_setting('t.sam'), pg_temp.today(), pg_temp.today() + interval '8 days'),
  null, 'the link B created still works');
reset role;
delete from public.families where id = '00000000-0000-0000-0000-0000000000f1';
select is_empty(
  $$select id from public.display_links where family_id = '00000000-0000-0000-0000-0000000000f1'$$,
  'deleting the family deletes its links');

select * from finish();
rollback;
