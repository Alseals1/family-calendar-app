-- T21 (#76): RLS on recurring series and their overrides (PRD section 4, D-03, D-20).
-- Overrides carry their master's created_by, visibility and calendar_type (trigger), so the
-- existing events and event_assignments policies cover them. Proves who cannot read or write
-- a series, an edited override or a cancelled override, and that a visibility change on the
-- master hides every override at once.
--
-- People (made up): A = alex and B = sam, adults of F1; C = jordan, adult of F2; K1 = child
-- in F1.
-- Series (A's, weekly from Tuesday 2030-01-01 10:00 UTC): s1 private, s2 shared, s3 family.
-- Each has an edited override on 2030-01-08 (o1..o3) and a cancelled one on 2030-01-15
-- (x1..x3). K1 is assigned to every master and override.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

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
   '00000000-0000-0000-0000-0000000000a3', 'Jordan', 'adult', '#4d5e6f');

insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           repeat_rule, repeat_time_zone) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'S1 private', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'private', 'personal', 'weekly', 'UTC'),
  ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'S2 shared', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'shared', 'personal', 'weekly', 'UTC'),
  ('00000000-0000-0000-0000-0000000005a3', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'S3 family', '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'family', 'family', 'weekly', 'UTC');
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           series_id, occurrence_date, is_cancelled) values
  ('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'O1 private edited', '2030-01-08 12:00+00', '2030-01-08 13:00+00', 'private', 'personal',
   '00000000-0000-0000-0000-0000000005a1', '2030-01-08', false),
  ('00000000-0000-0000-0000-0000000006a2', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'O2 shared edited', '2030-01-08 12:00+00', '2030-01-08 13:00+00', 'shared', 'personal',
   '00000000-0000-0000-0000-0000000005a2', '2030-01-08', false),
  ('00000000-0000-0000-0000-0000000006a3', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'O3 family edited', '2030-01-08 12:00+00', '2030-01-08 13:00+00', 'family', 'family',
   '00000000-0000-0000-0000-0000000005a3', '2030-01-08', false),
  ('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'X1 private cancelled', '2030-01-15 10:00+00', '2030-01-15 11:00+00', 'private', 'personal',
   '00000000-0000-0000-0000-0000000005a1', '2030-01-15', true),
  ('00000000-0000-0000-0000-0000000007a2', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'X2 shared cancelled', '2030-01-15 10:00+00', '2030-01-15 11:00+00', 'shared', 'personal',
   '00000000-0000-0000-0000-0000000005a2', '2030-01-15', true),
  ('00000000-0000-0000-0000-0000000007a3', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'X3 family cancelled', '2030-01-15 10:00+00', '2030-01-15 11:00+00', 'family', 'family',
   '00000000-0000-0000-0000-0000000005a3', '2030-01-15', true);
insert into public.event_assignments (event_id, family_member_id, family_id)
select e.id, '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1'
  from public.events e
 where e.family_id = '00000000-0000-0000-0000-0000000000f1';

set local role authenticated;

-- ---------------------------------------------------------------------------
-- A sees the whole of each of A's series
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is((select count(*)::int from public.events), 9, 'A sees A''s 3 masters and 6 overrides');
select is((select count(*)::int from public.event_assignments), 9, 'A sees every assignment of them');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'wider',
            '2030-01-22 10:00+00', '2030-01-22 11:00+00', 'shared', 'personal',
            '00000000-0000-0000-0000-0000000005a1', '2030-01-22')$$,
  '23514', 'series_mismatch', 'A cannot insert an override wider than A''s private series');
select throws_ok(
  $$update public.events set visibility = 'shared' where id = '00000000-0000-0000-0000-0000000006a1'$$,
  '23514', 'series_mismatch', 'A cannot widen one override of a private series');
select throws_ok(
  $$update public.events set occurrence_date = '2030-01-22' where id = '00000000-0000-0000-0000-0000000006a1'$$,
  '23514', 'series_mismatch', 'A cannot move an override to another date key');
select throws_ok(
  $$update public.events set series_id = '00000000-0000-0000-0000-0000000005a2' where id = '00000000-0000-0000-0000-0000000006a1'$$,
  '23514', 'series_mismatch', 'A cannot move an override to another series');

-- ---------------------------------------------------------------------------
-- B: nothing of A's private series; can read shared and family series and overrides
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';

select is_empty(
  $$select id from public.events where id = '00000000-0000-0000-0000-0000000005a1'$$,
  'B cannot read A''s private master');
select is_empty(
  $$select id from public.events where id = '00000000-0000-0000-0000-0000000006a1'$$,
  'B cannot read the edited override of A''s private series');
select is_empty(
  $$select id from public.events where id = '00000000-0000-0000-0000-0000000007a1'$$,
  'B cannot read the cancelled override of A''s private series');
select is_empty(
  $$select id from public.events where series_id = '00000000-0000-0000-0000-0000000005a1' or title like 'S1%' or title like 'O1%' or title like 'X1%'$$,
  'B finds no row of A''s private series by any filter');
select is_empty(
  $$select a.id from public.event_assignments a
     where a.event_id in ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000006a1',
                          '00000000-0000-0000-0000-0000000007a1')$$,
  'B cannot read the assignments of A''s private series');
select set_eq(
  'select id from public.events',
  array['00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000006a2', '00000000-0000-0000-0000-0000000007a2',
        '00000000-0000-0000-0000-0000000005a3', '00000000-0000-0000-0000-0000000006a3', '00000000-0000-0000-0000-0000000007a3']::uuid[],
  'B reads A''s shared and family series with their edited and cancelled overrides');

-- Direct override inserts: with created_by = A the insert policy refuses; with created_by = B
-- the trigger refuses (an override must carry its master's creator).
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'forged',
            '2030-01-22 10:00+00', '2030-01-22 11:00+00', 'private', 'personal',
            '00000000-0000-0000-0000-0000000005a1', '2030-01-22')$$,
  '23514', 'series_mismatch', 'B cannot insert an override into A''s private series as A (on-rule date)');
-- F1 (review round 1): a probe into a series B cannot read gets the same error whatever the date,
-- the length or the id, so it reveals nothing about the series (PRD section 4).
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'probe',
            '2030-01-23 10:00+00', '2030-01-23 11:00+00', 'private', 'personal',
            '00000000-0000-0000-0000-0000000005a1', '2030-01-23')$$,
  '23514', 'series_mismatch', 'B''s probe on an off-rule date of A''s private series gets the same error');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'probe',
            '2030-01-22 10:00+00', '2030-01-31 11:00+00', 'private', 'personal',
            '00000000-0000-0000-0000-0000000005a1', '2030-01-22')$$,
  '23514', 'series_mismatch', 'B''s probe with a too-long occurrence of A''s private series gets the same error');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'probe',
            '2030-01-22 10:00+00', '2030-01-22 11:00+00', 'private', 'personal',
            '00000000-0000-0000-0000-0000000005ff', '2030-01-22')$$,
  '23514', 'series_mismatch', 'B''s probe with a missing series id gets the same error');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'forged',
            '2030-01-22 10:00+00', '2030-01-22 11:00+00', 'private', 'personal',
            '00000000-0000-0000-0000-0000000005a1', '2030-01-22')$$,
  '23514', 'series_mismatch', 'B cannot insert an override into A''s private series as B');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'forged',
            '2030-01-22 10:00+00', '2030-01-22 11:00+00', 'shared', 'personal',
            '00000000-0000-0000-0000-0000000005a2', '2030-01-22')$$,
  '42501', null, 'B cannot insert an override into A''s shared series as A');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'forged',
            '2030-01-22 10:00+00', '2030-01-22 11:00+00', 'shared', 'personal',
            '00000000-0000-0000-0000-0000000005a2', '2030-01-22')$$,
  '23514', 'series_mismatch', 'B cannot insert an override into A''s shared series as B');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'forged',
            '2030-01-22 10:00+00', '2030-01-22 11:00+00', 'family', 'family',
            '00000000-0000-0000-0000-0000000005a3', '2030-01-22')$$,
  '42501', null, 'B cannot insert an override into A''s family series directly as A (the RPC does it)');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'forged',
            '2030-01-22 10:00+00', '2030-01-22 11:00+00', 'family', 'family',
            '00000000-0000-0000-0000-0000000005a3', '2030-01-22')$$,
  '23514', 'series_mismatch', 'B cannot insert an override into A''s family series as B');
select throws_ok(
  $$insert into public.event_assignments (event_id, family_member_id, family_id)
    values ('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1')$$,
  '42501', null, 'B cannot add an assignment to an override of A''s private series');

-- Updates and deletes
select is_empty(
  $$update public.events set title = 'hijack'
     where id in ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000007a1')
     returning id$$,
  'B cannot update any row of A''s private series');
select is_empty(
  $$update public.events set title = 'hijack'
     where id in ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000006a2', '00000000-0000-0000-0000-0000000007a2')
     returning id$$,
  'B cannot update any row of A''s shared series');
select is_empty(
  $$delete from public.events
     where id in ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000006a1',
                  '00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000006a2', '00000000-0000-0000-0000-0000000007a2')
     returning id$$,
  'B cannot delete any row of A''s private or shared series');
select throws_ok(
  $$update public.events set visibility = 'shared', calendar_type = 'personal' where id = '00000000-0000-0000-0000-0000000006a3'$$,
  '23514', 'series_mismatch', 'B cannot change the visibility of one override of A''s family series');
select isnt_empty(
  $$update public.events set title = 'B edits family override' where id = '00000000-0000-0000-0000-0000000006a3' returning id$$,
  'B can edit an override of A''s family series (D-03)');

-- ---------------------------------------------------------------------------
-- C (another family) and anon see and change nothing
-- ---------------------------------------------------------------------------

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';

select is_empty(
  $$select id from public.events where family_id = '00000000-0000-0000-0000-0000000000f1'$$,
  'C reads no series or override of F1');
select is_empty(
  $$select id from public.event_assignments where family_id = '00000000-0000-0000-0000-0000000000f1'$$,
  'C reads no assignment of F1''s series');
select is_empty(
  $$update public.events set title = 'x' where id = '00000000-0000-0000-0000-0000000006a3' returning id$$,
  'C cannot update an override of F1''s family series');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'probe',
            '2030-01-22 10:00+00', '2030-01-22 11:00+00', 'shared', 'personal',
            '00000000-0000-0000-0000-0000000005a2', '2030-01-22')$$,
  '23514', 'series_mismatch', 'C''s probe on an on-rule date of F1''s shared series reveals nothing');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'probe',
            '2030-01-23 10:00+00', '2030-01-23 11:00+00', 'shared', 'personal',
            '00000000-0000-0000-0000-0000000005a2', '2030-01-23')$$,
  '23514', 'series_mismatch', 'C''s probe on an off-rule date of F1''s shared series gets the same error');

reset role;
set local role anon;
select is_empty(
  $$select id from public.events where family_id = '00000000-0000-0000-0000-0000000000f1'$$,
  'anon reads no series or override');
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'probe',
            '2030-01-23 10:00+00', '2030-01-23 11:00+00', 'family', 'family',
            '00000000-0000-0000-0000-0000000005a3', '2030-01-23')$$,
  '23514', 'series_mismatch', 'anon''s probe on an off-rule date of F1''s family series reveals nothing');

-- ---------------------------------------------------------------------------
-- A makes the family series private: every override is hidden from B at once
-- ---------------------------------------------------------------------------

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
update public.events set visibility = 'private', calendar_type = 'personal'
 where id = '00000000-0000-0000-0000-0000000005a3';
select is(
  (select count(*)::int from public.events
    where series_id = '00000000-0000-0000-0000-0000000005a3' and visibility = 'private'),
  2, 'both overrides of the series became private in the same statement');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is_empty(
  $$select id from public.events
     where id in ('00000000-0000-0000-0000-0000000005a3', '00000000-0000-0000-0000-0000000006a3', '00000000-0000-0000-0000-0000000007a3')$$,
  'B no longer reads the series or any of its overrides');
select is_empty(
  $$select a.id from public.event_assignments a
     where a.event_id in ('00000000-0000-0000-0000-0000000005a3', '00000000-0000-0000-0000-0000000006a3', '00000000-0000-0000-0000-0000000007a3')$$,
  'B no longer reads their assignments');
select is_empty(
  $$update public.events set title = 'late' where series_id = '00000000-0000-0000-0000-0000000005a3' returning id$$,
  'B can no longer edit its overrides');

select * from finish();
rollback;
