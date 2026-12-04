-- T09: public.remove_member(member_id) and public.leave_family() (PRD FAM-5, FAM-6, MEM-1..3,
-- D-05, D-15). Proves both functions are security definer with a pinned search_path and are
-- callable by authenticated only; every refusal (by SQLSTATE and message) leaves the data
-- untouched; D-05 (the leaver's private and shared events and their assignments are
-- deleted, family events stay, nothing in another family changes); and D-15 (the owner
-- leaving hands the family to the other adult, the last adult leaving deletes the family).
-- After either call the person reads nothing of the family: rows, members, invitations or
-- avatar objects.
--
-- People (made up):
--   F1: alex (owner) and sam are adults, kid one is a child.
--   F2: jordan is the only adult, kid two is a child, with a pending invitation.
--   F3: casey (owner) and dana are adults.
--   F4: pat (owner) and lee are adults.
--   riley has no family.
-- Each family has an avatar object in its folder. Events of every visibility exist for
-- every adult, with assignments to adults and children.
begin;
create extension if not exists pgtap with schema extensions;
select plan(88);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sam@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'jordan@example.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'riley@example.test'),
  ('00000000-0000-0000-0000-0000000000a5', 'casey@example.test'),
  ('00000000-0000-0000-0000-0000000000a6', 'dana@example.test'),
  ('00000000-0000-0000-0000-0000000000a7', 'pat@example.test'),
  ('00000000-0000-0000-0000-0000000000a8', 'lee@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000f2', 'Example Family Two', '00000000-0000-0000-0000-0000000000a3'),
  ('00000000-0000-0000-0000-0000000000f3', 'Example Family Three', '00000000-0000-0000-0000-0000000000a5'),
  ('00000000-0000-0000-0000-0000000000f4', 'Example Family Four', '00000000-0000-0000-0000-0000000000a7');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult', '#16a34a'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f1', null, 'Kid One', 'child', '#ea580c'),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3', 'Jordan', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000f2', null, 'Kid Two', 'child', '#ea580c'),
  ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a5', 'Casey', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a6', 'Dana', 'adult', '#16a34a'),
  ('00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000a7', 'Pat', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000a8', 'Lee', 'adult', '#16a34a');

-- Events, per adult: a private, a shared and a family event. Ids e00xx are F1, e001x F2, e002x F3, e003x F4.
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Alex private', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'private', 'personal'),
  ('00000000-0000-0000-0000-0000000e0002', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Alex shared', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'shared', 'personal'),
  ('00000000-0000-0000-0000-0000000e0003', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Alex family', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'family', 'family'),
  ('00000000-0000-0000-0000-0000000e0004', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'Sam private', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'private', 'personal'),
  ('00000000-0000-0000-0000-0000000e0005', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'Sam shared', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'shared', 'personal'),
  ('00000000-0000-0000-0000-0000000e0006', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'Sam family', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'family', 'family'),
  ('00000000-0000-0000-0000-0000000e0011', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3', 'Jordan private', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'private', 'personal'),
  ('00000000-0000-0000-0000-0000000e0012', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3', 'Jordan shared', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'shared', 'personal'),
  ('00000000-0000-0000-0000-0000000e0013', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3', 'Jordan family', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'family', 'family'),
  ('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a5', 'Casey private', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'private', 'personal'),
  ('00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a5', 'Casey shared', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'shared', 'personal'),
  ('00000000-0000-0000-0000-0000000e0023', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a5', 'Casey family', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'family', 'family'),
  ('00000000-0000-0000-0000-0000000e0024', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a6', 'Dana private', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'private', 'personal'),
  ('00000000-0000-0000-0000-0000000e0025', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a6', 'Dana shared', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'shared', 'personal'),
  ('00000000-0000-0000-0000-0000000e0026', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a6', 'Dana family', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'family', 'family'),
  ('00000000-0000-0000-0000-0000000e0031', '00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000a7', 'Pat private', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'private', 'personal'),
  ('00000000-0000-0000-0000-0000000e0032', '00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000a7', 'Pat shared', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'shared', 'personal'),
  ('00000000-0000-0000-0000-0000000e0033', '00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000a7', 'Pat family', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'family', 'family'),
  ('00000000-0000-0000-0000-0000000e0034', '00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000a8', 'Lee private', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'private', 'personal'),
  ('00000000-0000-0000-0000-0000000e0035', '00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000a8', 'Lee shared', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'shared', 'personal'),
  ('00000000-0000-0000-0000-0000000e0036', '00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000a8', 'Lee family', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'family', 'family');

insert into public.event_assignments (event_id, family_member_id, family_id) values
  -- Sam's private and shared events are assigned to the child; Sam's family event too.
  ('00000000-0000-0000-0000-0000000e0004', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000e0005', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000e0006', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f1'),
  -- Alex's family event is assigned to Sam and to the child.
  ('00000000-0000-0000-0000-0000000e0003', '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000e0003', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000f1'),
  -- Alex's own events keep their assignments.
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1'),
  -- F2.
  ('00000000-0000-0000-0000-0000000e0013', '00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000f2'),
  ('00000000-0000-0000-0000-0000000e0011', '00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000f2'),
  -- F3 and F4.
  ('00000000-0000-0000-0000-0000000e0024', '00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000f3'),
  ('00000000-0000-0000-0000-0000000e0023', '00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000f3'),
  ('00000000-0000-0000-0000-0000000e0031', '00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000f4'),
  ('00000000-0000-0000-0000-0000000e0033', '00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000f4');

insert into public.family_invitations (family_id, invited_email, invited_by, invitation_token_hash) values
  ('00000000-0000-0000-0000-0000000000f2', 'riley@example.test', '00000000-0000-0000-0000-0000000000a3', repeat('a', 64)),
  ('00000000-0000-0000-0000-0000000000f1', 'riley@example.test', '00000000-0000-0000-0000-0000000000a1', repeat('b', 64));

insert into storage.objects (bucket_id, name, owner_id) values
  ('avatars', '00000000-0000-0000-0000-0000000000f1/one.png', '00000000-0000-0000-0000-0000000000a1'),
  ('avatars', '00000000-0000-0000-0000-0000000000f2/two.png', '00000000-0000-0000-0000-0000000000a3'),
  ('avatars', '00000000-0000-0000-0000-0000000000f3/three.png', '00000000-0000-0000-0000-0000000000a5'),
  ('avatars', '00000000-0000-0000-0000-0000000000f4/four.png', '00000000-0000-0000-0000-0000000000a7');

-- ---------------------------------------------------------------------------
-- Shape and privileges
-- ---------------------------------------------------------------------------
select has_function('public', 'remove_member', array['uuid'], 'remove_member exists');
select function_returns('public', 'remove_member', array['uuid'], 'void', 'remove_member returns void');
select has_function('public', 'leave_family', array[]::name[], 'leave_family exists');
select function_returns('public', 'leave_family', array[]::name[], 'void', 'leave_family returns void');
select is(
  (select bool_and(prosecdef) from pg_proc
    where oid in ('public.remove_member(uuid)'::regprocedure, 'public.leave_family()'::regprocedure)),
  true, 'both functions are security definer');
select ok(
  (select bool_and(proconfig @> array['search_path=""']) from pg_proc
    where oid in ('public.remove_member(uuid)'::regprocedure, 'public.leave_family()'::regprocedure)),
  'both functions pin search_path to empty');
select is(has_function_privilege('authenticated', 'public.remove_member(uuid)', 'execute'),
  true, 'authenticated can execute remove_member');
select is(has_function_privilege('authenticated', 'public.leave_family()', 'execute'),
  true, 'authenticated can execute leave_family');
select is(has_function_privilege('anon', 'public.remove_member(uuid)', 'execute'),
  false, 'anon cannot execute remove_member');
select is(has_function_privilege('anon', 'public.leave_family()', 'execute'),
  false, 'anon cannot execute leave_family');
select is(
  (select exists (
     select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid in ('public.remove_member(uuid)'::regprocedure, 'public.leave_family()'::regprocedure)
       and a.grantee = 0)),
  false, 'PUBLIC cannot execute either function');

-- A snapshot of everything the RPCs could touch, taken as the table owner.
select set_config('t.before', (
  select (select count(*) from public.families) || '/' || (select count(*) from public.family_members)
      || '/' || (select count(*) from public.events) || '/' || (select count(*) from public.event_assignments)
      || '/' || (select count(*) from public.family_invitations)
      || '/' || (select count(*) from storage.objects where bucket_id = 'avatars')
      || '/' || (select string_agg(created_by::text, ',' order by id) from public.families)), true);

-- ---------------------------------------------------------------------------
-- remove_member: who cannot
-- ---------------------------------------------------------------------------
set local role authenticated;

-- sam (not the owner) cannot remove alex.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b1')$$,
  '42501', 'not_family_owner', 'a non-owner cannot remove the owner');

-- alex (the owner) cannot remove himself, a child, or a member of another family.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b1')$$,
  'P0001', 'cannot_remove_self', 'the owner cannot remove themself (use leave_family)');
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b3')$$,
  'P0001', 'member_not_adult', 'a child is not removed by remove_member');
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b4')$$,
  'P0001', 'member_not_found', 'an adult of another family is not found');
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b5')$$,
  'P0001', 'member_not_found', 'a child of another family is not found');
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000ff')$$,
  'P0001', 'member_not_found', 'an unknown id is not found, with the same error');
select throws_ok($$select public.remove_member(null)$$,
  'P0001', 'member_not_found', 'a null id is not found');

-- jordan owns F2 and cannot remove sam of F1: the same error as an unknown id.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b2')$$,
  'P0001', 'member_not_found', 'an owner cannot remove an adult of another family');

-- riley has no family.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b2')$$,
  '42501', 'not_family_adult', 'someone in no family cannot remove anyone');

-- No user in the token, and anon.
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b2')$$,
  '42501', 'not authenticated', 'a token with no sub cannot remove anyone');
reset role;
set local role anon;
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b2')$$,
  '42501', null, 'anon cannot call remove_member');
reset role;

select is(
  (select (select count(*) from public.families) || '/' || (select count(*) from public.family_members)
      || '/' || (select count(*) from public.events) || '/' || (select count(*) from public.event_assignments)
      || '/' || (select count(*) from public.family_invitations)
      || '/' || (select count(*) from storage.objects where bucket_id = 'avatars')
      || '/' || (select string_agg(created_by::text, ',' order by id) from public.families)),
  current_setting('t.before'), 'every refused remove_member changed nothing');

-- ---------------------------------------------------------------------------
-- leave_family: who cannot
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select throws_ok($$select public.leave_family()$$, '42501', 'not_family_adult',
  'someone in no family cannot leave');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$select public.leave_family()$$, '42501', 'not authenticated',
  'a token with no sub cannot leave');
reset role;
set local role anon;
select throws_ok($$select public.leave_family()$$, '42501', null, 'anon cannot call leave_family');
reset role;
select is(
  (select (select count(*) from public.families) || '/' || (select count(*) from public.family_members)
      || '/' || (select count(*) from public.events) || '/' || (select count(*) from public.event_assignments)
      || '/' || (select count(*) from public.family_invitations)
      || '/' || (select count(*) from storage.objects where bucket_id = 'avatars')
      || '/' || (select string_agg(created_by::text, ',' order by id) from public.families)),
  current_setting('t.before'), 'every refused leave_family changed nothing');

-- ---------------------------------------------------------------------------
-- remove_member: alex removes sam (D-05)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b2')$$, 'alex removes sam');
reset role;

select is((select count(*)::int from public.family_members where id = '00000000-0000-0000-0000-0000000000b2'),
  0, 'sam''s member row is gone');
select is(
  (select count(*)::int from public.events where created_by = '00000000-0000-0000-0000-0000000000a2'
     and visibility in ('private', 'shared')),
  0, 'sam''s private and shared events are gone');
select is(
  (select count(*)::int from public.event_assignments
    where event_id in ('00000000-0000-0000-0000-0000000e0004', '00000000-0000-0000-0000-0000000e0005')),
  0, 'the assignments on sam''s deleted events are gone');
select is(
  (select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000e0006'),
  1, 'sam''s family event stays');
select is(
  (select count(*)::int from public.event_assignments where event_id = '00000000-0000-0000-0000-0000000e0006'),
  1, 'the assignment on sam''s family event (to the child) stays');
select is(
  (select count(*)::int from public.event_assignments where family_member_id = '00000000-0000-0000-0000-0000000000b2'),
  0, 'sam''s own assignment on alex''s family event is gone');
select is(
  (select count(*)::int from public.event_assignments where event_id = '00000000-0000-0000-0000-0000000e0003'),
  1, 'the child''s assignment on alex''s family event stays');
select is(
  (select count(*)::int from public.events where created_by = '00000000-0000-0000-0000-0000000000a1'),
  3, 'alex''s three events are untouched');
select is(
  (select count(*)::int from public.event_assignments where event_id = '00000000-0000-0000-0000-0000000e0001'),
  1, 'alex''s own assignment is untouched');
select is((select created_by from public.families where id = '00000000-0000-0000-0000-0000000000f1'),
  '00000000-0000-0000-0000-0000000000a1'::uuid, 'alex still owns F1');
select is((select count(*)::int from public.family_members where family_id = '00000000-0000-0000-0000-0000000000f1'),
  2, 'F1 keeps alex and the child');
select is(
  (select count(*)::int from public.events where family_id in
     ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000f4')),
  15, 'no event of another family changed');
select is(
  (select count(*)::int from public.family_members where family_id in
     ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000f4')),
  6, 'no member of another family changed');

-- sam now reads nothing of F1.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is(private.is_family_adult('00000000-0000-0000-0000-0000000000f1'), false, 'sam is no longer an adult of F1');
select is(private.my_family_id(), null::uuid, 'sam has no family');
select is((select count(*)::int from public.events), 0, 'sam reads no events');
select is((select count(*)::int from public.family_members), 0, 'sam reads no members');
select is((select count(*)::int from public.family_invitations), 0, 'sam reads no invitations');
select is((select count(*)::int from public.families), 0, 'sam reads no family');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0, 'sam reads no avatar objects');
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('avatars', '00000000-0000-0000-0000-0000000000f1/x.png', '00000000-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'sam cannot upload to F1''s folder');
-- And alex no longer sees sam.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.family_members where user_id = '00000000-0000-0000-0000-0000000000a2'),
  0, 'alex no longer sees sam');
reset role;

-- sam, now in no family, cannot call remove_member either.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select throws_ok($$select public.remove_member('00000000-0000-0000-0000-0000000000b1')$$,
  '42501', 'not_family_adult', 'a removed adult can no longer call remove_member');
reset role;

-- ---------------------------------------------------------------------------
-- leave_family: a non-owner leaves (dana leaves F3, casey owns it)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}';
select lives_ok($$select public.leave_family()$$, 'dana leaves F3');
reset role;

select is((select count(*)::int from public.family_members where user_id = '00000000-0000-0000-0000-0000000000a6'),
  0, 'dana''s member row is gone');
select is(
  (select count(*)::int from public.events where created_by = '00000000-0000-0000-0000-0000000000a6'
     and visibility in ('private', 'shared')),
  0, 'dana''s private and shared events are gone');
select is((select count(*)::int from public.event_assignments where event_id = '00000000-0000-0000-0000-0000000e0024'),
  0, 'the assignments on dana''s deleted events are gone');
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000e0026'),
  1, 'dana''s family event stays');
select is((select count(*)::int from public.events where created_by = '00000000-0000-0000-0000-0000000000a5'),
  3, 'casey''s events are untouched');
select is((select created_by from public.families where id = '00000000-0000-0000-0000-0000000000f3'),
  '00000000-0000-0000-0000-0000000000a5'::uuid, 'casey still owns F3');
select is((select count(*)::int from public.family_members where family_id = '00000000-0000-0000-0000-0000000000f3'),
  1, 'F3 keeps casey');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}';
select is((select count(*)::int from public.events), 0, 'dana reads no events');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0, 'dana reads no avatar objects');
select is(private.my_family_id(), null::uuid, 'dana has no family');
reset role;

-- ---------------------------------------------------------------------------
-- leave_family: the owner leaves while the other adult stays (D-15, pat leaves F4)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a7","role":"authenticated"}';
select lives_ok($$select public.leave_family()$$, 'pat, the owner, leaves F4');
reset role;

select is((select created_by from public.families where id = '00000000-0000-0000-0000-0000000000f4'),
  '00000000-0000-0000-0000-0000000000a8'::uuid, 'ownership of F4 passed to lee');
select is((select count(*)::int from public.family_members where user_id = '00000000-0000-0000-0000-0000000000a7'),
  0, 'pat''s member row is gone');
select is(
  (select count(*)::int from public.events where created_by = '00000000-0000-0000-0000-0000000000a7'
     and visibility in ('private', 'shared')),
  0, 'pat''s private and shared events are gone');
select is((select count(*)::int from public.events where id = '00000000-0000-0000-0000-0000000e0033'),
  1, 'pat''s family event stays');
select is((select count(*)::int from public.events where created_by = '00000000-0000-0000-0000-0000000000a8'),
  3, 'lee''s events are untouched');
select is((select count(*)::int from public.event_assignments where family_member_id = '00000000-0000-0000-0000-0000000000b9'),
  1, 'lee''s assignment is untouched');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated"}';
select is(private.is_family_owner('00000000-0000-0000-0000-0000000000f4'), true, 'lee is now the owner of F4');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a7","role":"authenticated"}';
select is(private.is_family_owner('00000000-0000-0000-0000-0000000000f4'), false, 'pat is no longer the owner of F4');
select is(private.is_family_adult('00000000-0000-0000-0000-0000000000f4'), false, 'pat is no longer an adult of F4');
select is((select count(*)::int from public.events), 0, 'pat reads no events');
select is((select count(*)::int from public.family_members), 0, 'pat reads no members');
select is((select count(*)::int from public.families), 0, 'pat reads no family');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0, 'pat reads no avatar objects');
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id)
    values ('avatars', '00000000-0000-0000-0000-0000000000f4/x.png', '00000000-0000-0000-0000-0000000000a7')$$,
  '42501', null, 'pat cannot upload to F4''s folder');
reset role;

-- ---------------------------------------------------------------------------
-- leave_family: the only adult leaves (D-15, jordan leaves F2): the family is deleted
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select lives_ok($$select public.leave_family()$$, 'jordan, the only adult, leaves F2');
reset role;

select is((select count(*)::int from public.families where id = '00000000-0000-0000-0000-0000000000f2'),
  0, 'F2 is deleted');
select is((select count(*)::int from public.family_members where family_id = '00000000-0000-0000-0000-0000000000f2'),
  0, 'F2''s members and children are deleted');
select is((select count(*)::int from public.events where family_id = '00000000-0000-0000-0000-0000000000f2'),
  0, 'F2''s events are deleted, family events too');
select is((select count(*)::int from public.event_assignments where family_id = '00000000-0000-0000-0000-0000000000f2'),
  0, 'F2''s assignments are deleted');
select is((select count(*)::int from public.family_invitations where family_id = '00000000-0000-0000-0000-0000000000f2'),
  0, 'F2''s invitations are deleted');
select is((select count(*)::int from public.families where id in
    ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000f4')),
  3, 'F1, F3 and F4 are untouched');
select is((select count(*)::int from public.events where family_id = '00000000-0000-0000-0000-0000000000f1'),
  4, 'F1 keeps its four remaining events');
select is((select count(*)::int from public.family_invitations where family_id = '00000000-0000-0000-0000-0000000000f1'),
  1, 'F1''s invitation is untouched');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0,
  'jordan reads no avatar objects of the deleted family');
select is(private.my_family_id(), null::uuid, 'jordan has no family');
reset role;

select * from finish();
rollback;
