-- T17: profiles.week_starts_on and profiles.default_view (PRD UI-5, D-16) and
-- public.get_my_preferences(). The other adult of a family may read my profiles row (name and
-- photo) but never my preferences, so table-level SELECT on profiles is replaced by a column
-- SELECT grant, and each user reads their own preferences through the security definer RPC.
-- Proves the defaults and checks, who can read and write what, and who cannot.
--
-- People (all made up): A = alex and B = sam are adults of F1, C = jordan is an adult of F2.
-- Their preferences are set to different values by postgres, so a leak would show.
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test', '{"full_name":"Alex Example"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'sam@example.test', '{"full_name":"Sam Example"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'jordan@example.test', '{"full_name":"Jordan Example"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'riley@example.test', '{"full_name":"Riley Example"}');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000f2', 'Example Family Two', '00000000-0000-0000-0000-0000000000a3');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#1a2b3c'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult', '#2b3c4d'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f2',
   '00000000-0000-0000-0000-0000000000a3', 'Jordan', 'adult', '#3c4d5e');

-- ---------------------------------------------------------------------------
-- Structure, as postgres
-- ---------------------------------------------------------------------------

select has_column('public', 'profiles', 'week_starts_on', 'profiles.week_starts_on exists');
select has_column('public', 'profiles', 'default_view', 'profiles.default_view exists');
select col_type_is('public', 'profiles', 'week_starts_on', 'smallint', 'week_starts_on is a smallint');
select col_type_is('public', 'profiles', 'default_view', 'text', 'default_view is text');
select col_not_null('public', 'profiles', 'week_starts_on', 'week_starts_on is not null');
select col_not_null('public', 'profiles', 'default_view', 'default_view is not null');
select results_eq(
  $$select week_starts_on, default_view from public.profiles where id = '00000000-0000-0000-0000-0000000000a4'$$,
  $$values (0::smallint, 'month'::text)$$,
  'a new profile defaults to Sunday and the Month view');

select has_function('public', 'get_my_preferences', 'get_my_preferences exists');
select is(
  (select prosecdef from pg_proc where oid = 'public.get_my_preferences()'::regprocedure),
  true, 'get_my_preferences is security definer');
select ok(
  (select proconfig @> array['search_path=""'] from pg_proc where oid = 'public.get_my_preferences()'::regprocedure),
  'get_my_preferences pins an empty search_path');
select is(has_function_privilege('authenticated', 'public.get_my_preferences()', 'execute'),
  true, 'authenticated can execute get_my_preferences');
select is(has_function_privilege('anon', 'public.get_my_preferences()', 'execute'),
  false, 'anon cannot execute get_my_preferences');
select is(
  (select exists (
     select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid = 'public.get_my_preferences()'::regprocedure and a.grantee = 0)),
  false, 'PUBLIC cannot execute get_my_preferences');

select throws_ok(
  $$update public.profiles set week_starts_on = 2 where id = '00000000-0000-0000-0000-0000000000a4'$$,
  '23514', null, 'week_starts_on must be 0 or 1');
select throws_ok(
  $$update public.profiles set default_view = 'day' where id = '00000000-0000-0000-0000-0000000000a4'$$,
  '23514', null, 'default_view must be month, week or agenda');

-- Privileges: the preference columns cannot be selected directly by anyone but through the RPC.
select ok(
  not has_column_privilege('authenticated', 'public.profiles', 'week_starts_on', 'select')
  and not has_column_privilege('authenticated', 'public.profiles', 'default_view', 'select')
  and not has_table_privilege('authenticated', 'public.profiles', 'select'),
  'authenticated cannot select the preference columns, nor the whole profiles table');
select ok(
  has_column_privilege('authenticated', 'public.profiles', 'id', 'select')
  and has_column_privilege('authenticated', 'public.profiles', 'full_name', 'select')
  and has_column_privilege('authenticated', 'public.profiles', 'avatar_url', 'select')
  and has_column_privilege('authenticated', 'public.profiles', 'created_at', 'select')
  and has_column_privilege('authenticated', 'public.profiles', 'updated_at', 'select'),
  'authenticated can still select id, full_name, avatar_url, created_at and updated_at');
select ok(
  not has_any_column_privilege('anon', 'public.profiles', 'select')
  and not has_table_privilege('anon', 'public.profiles', 'select'),
  'anon cannot select any column of profiles');
select ok(
  has_column_privilege('authenticated', 'public.profiles', 'week_starts_on', 'update')
  and has_column_privilege('authenticated', 'public.profiles', 'default_view', 'update')
  and not has_column_privilege('authenticated', 'public.profiles', 'id', 'update')
  and not has_column_privilege('authenticated', 'public.profiles', 'created_at', 'update'),
  'authenticated may update the preference columns, but not id or created_at');

-- Different values per person, so a leak between them shows.
update public.profiles set week_starts_on = 1, default_view = 'agenda' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set week_starts_on = 0, default_view = 'week'   where id = '00000000-0000-0000-0000-0000000000a2';
update public.profiles set week_starts_on = 1, default_view = 'week'   where id = '00000000-0000-0000-0000-0000000000a3';

set local role authenticated;

-- ---------------------------------------------------------------------------
-- A: my own preferences
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select results_eq(
  $$select week_starts_on, default_view from public.get_my_preferences()$$,
  $$values (1::smallint, 'agenda'::text)$$,
  'A: the RPC returns A''s preferences');
select isnt_empty(
  $$update public.profiles set week_starts_on = 0, default_view = 'week'
    where id = '00000000-0000-0000-0000-0000000000a1' returning id$$,
  'A: can update their own preferences');
select results_eq(
  $$select week_starts_on, default_view from public.get_my_preferences()$$,
  $$values (0::smallint, 'week'::text)$$,
  'A: the RPC shows the new values');
select set_eq('select id from public.profiles',
  array['00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2']::uuid[],
  'A: still sees the rows of A and B (id and full_name stay readable)');
select throws_ok(
  $$update public.profiles set week_starts_on = 2 where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'A: a bad week start is refused by the check');
select throws_ok(
  $$update public.profiles set created_at = now() where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'A: created_at cannot be updated');
select throws_ok(
  $$select * from public.profiles$$,
  '42501', null, 'A: select * on profiles is refused (name the columns)');

-- ---------------------------------------------------------------------------
-- B, A's spouse: can see A's name, never A's preferences
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select isnt_empty(
  $$select id, full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'B: can still read A''s name');
select throws_ok(
  $$select week_starts_on from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'B: cannot read A''s week start');
select throws_ok(
  $$select default_view from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'B: cannot read A''s default view');
select throws_ok(
  $$select id from public.profiles where default_view = 'week'$$,
  '42501', null, 'B: cannot probe preferences through a filter either');
select results_eq(
  $$select week_starts_on, default_view from public.get_my_preferences()$$,
  $$values (0::smallint, 'week'::text)$$,
  'B: the RPC returns only B''s own preferences');
select is(
  (select count(*)::int from public.get_my_preferences()), 1, 'B: the RPC returns exactly one row');
select is_empty(
  $$update public.profiles set week_starts_on = 1, default_view = 'month'
    where id = '00000000-0000-0000-0000-0000000000a1' returning id$$,
  'B: cannot update A''s preferences (0 rows)');

-- ---------------------------------------------------------------------------
-- C, another family
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select is_empty(
  $$select id from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'C: cannot see A''s profile row at all');
select throws_ok(
  $$select week_starts_on from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'C: cannot read A''s preferences');
select is_empty(
  $$update public.profiles set week_starts_on = 1, default_view = 'month'
    where id = '00000000-0000-0000-0000-0000000000a1' returning id$$,
  'C: cannot update A''s preferences (0 rows)');
select results_eq(
  $$select week_starts_on, default_view from public.get_my_preferences()$$,
  $$values (1::smallint, 'week'::text)$$,
  'C: the RPC returns only C''s own preferences');

-- ---------------------------------------------------------------------------
-- anon
-- ---------------------------------------------------------------------------

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$update public.profiles set week_starts_on = 1 where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'anon: cannot update preferences');
select throws_ok(
  $$select * from public.get_my_preferences()$$,
  '42501', null, 'anon: cannot execute get_my_preferences');
select throws_ok(
  $$select id from public.profiles$$,
  '42501', null, 'anon: cannot read profiles');

-- ---------------------------------------------------------------------------
-- A's values were not changed by B, C or anon
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select results_eq(
  $$select week_starts_on, default_view from public.get_my_preferences()$$,
  $$values (0::smallint, 'week'::text)$$,
  'A: preferences are unchanged by anyone else');

-- A user with no profile row (a signed-in token with an unknown sub) gets nothing from the RPC.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000ff","role":"authenticated"}';
select is_empty($$select * from public.get_my_preferences()$$, 'an unknown user gets no row from the RPC');
select is_empty(
  $$update public.profiles set week_starts_on = 1 where id = '00000000-0000-0000-0000-0000000000a1' returning id$$,
  'an unknown user cannot update A''s preferences (0 rows)');

select * from finish();
rollback;
