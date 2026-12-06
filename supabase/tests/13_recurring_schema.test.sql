-- T21 (#76): the recurring-events schema (docs/plan.md section 4 "Recurring events"; D-20,
-- D-24, D-27). Columns, every new check, the unique and cascading series key, both triggers,
-- helper privileges, and the occurrence-date vectors shared with
-- src/lib/events/recurrence.test.ts.
--
-- People (made up): A = alex, adult of F1. Rows are inserted as postgres; RLS is covered by
-- 14_recurring_rls.
begin;
create extension if not exists pgtap with schema extensions;
select plan(66);

-- ---------------------------------------------------------------------------
-- Columns, keys and indexes
-- ---------------------------------------------------------------------------

select col_type_is('public', 'events', 'repeat_rule', 'text', 'events.repeat_rule is text');
select col_is_null('public', 'events', 'repeat_rule', 'repeat_rule is nullable');
select col_type_is('public', 'events', 'repeat_until', 'date', 'events.repeat_until is date');
select col_type_is('public', 'events', 'repeat_time_zone', 'text', 'events.repeat_time_zone is text');
select col_type_is('public', 'events', 'series_id', 'uuid', 'events.series_id is uuid');
select col_type_is('public', 'events', 'occurrence_date', 'date', 'events.occurrence_date is date');
select col_type_is('public', 'events', 'is_cancelled', 'boolean', 'events.is_cancelled is boolean');
select col_not_null('public', 'events', 'is_cancelled', 'is_cancelled is not null');
select col_default_is('public', 'events', 'is_cancelled', 'false', 'is_cancelled defaults to false');
select fk_ok('public', 'events', array['series_id', 'family_id'],
             'public', 'events', array['id', 'family_id'],
  'events (series_id, family_id) references events (id, family_id)');
select col_is_unique('public', 'events', array['series_id', 'occurrence_date'],
  'one override per series and date');
select has_index('public', 'events', 'events_family_series_idx', 'events_family_series_idx exists');
select has_index('public', 'events', 'events_family_repeat_idx', 'events_family_repeat_idx exists');
select has_trigger('public', 'events', 'events_check_series', 'events has the series check trigger');
select has_trigger('public', 'events', 'events_sync_series_visibility',
  'events has the series visibility sync trigger');

-- ---------------------------------------------------------------------------
-- Helper privileges: private, security invoker or definer as planned, run by nobody
-- ---------------------------------------------------------------------------

select ok(
  not has_function_privilege('authenticated', 'private.series_anchor(timestamptz, boolean, text)', 'execute')
  and not has_function_privilege('authenticated', 'private.is_series_date(text, date, date, date)', 'execute')
  and not has_function_privilege('authenticated', 'private.first_series_date_on_or_after(text, date, date, date)', 'execute')
  and not has_function_privilege('authenticated', 'private.shift_days(timestamptz, integer, text, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'private.check_series_row()', 'execute')
  and not has_function_privilege('authenticated', 'private.sync_series_visibility()', 'execute')
  and not has_function_privilege('authenticated', 'private.lock_series_for_caller(uuid, date)', 'execute')
  and not has_function_privilege('authenticated', 'private.move_override(uuid, public.events)', 'execute'),
  'authenticated cannot execute any recurring helper');
select ok(
  not has_function_privilege('anon', 'private.is_series_date(text, date, date, date)', 'execute')
  and not has_function_privilege('public', 'private.is_series_date(text, date, date, date)', 'execute'),
  'anon and public cannot execute the recurring helpers');
select is_definer('private', 'check_series_row', array[]::name[], 'check_series_row is security definer');
select is_definer('private', 'sync_series_visibility', array[]::name[],
  'sync_series_visibility is security definer');
select ok(
  (select bool_and('search_path=""' = any(proconfig)) from pg_proc
    where pronamespace = 'private'::regnamespace
      and proname in ('series_anchor', 'is_series_date', 'first_series_date_on_or_after', 'shift_days',
                      'check_series_row', 'sync_series_visibility', 'lock_series_for_caller', 'move_override')),
  'every recurring helper pins search_path to empty');

-- ---------------------------------------------------------------------------
-- Occurrence-date vectors (same as recurrence.test.ts)
-- ---------------------------------------------------------------------------

select ok(private.is_series_date('weekly', '2027-01-05', null, '2027-01-05'), 'weekly: the anchor is an occurrence');
select ok(private.is_series_date('weekly', '2027-01-05', null, '2027-01-19'), 'weekly: two weeks on');
select ok(not private.is_series_date('weekly', '2027-01-05', null, '2027-01-06'), 'weekly: the next day is not');
select ok(not private.is_series_date('weekly', '2027-01-05', null, '2026-12-29'), 'weekly: a week before the anchor is not');
select ok(private.is_series_date('weekly', '2027-01-05', '2027-01-19', '2027-01-19'), 'weekly: until is inclusive');
select ok(not private.is_series_date('weekly', '2027-01-05', '2027-01-18', '2027-01-19'), 'weekly: after until is not');
select ok(private.is_series_date('monthly', '2027-01-15', null, '2027-02-15'), 'monthly: same day next month');
select ok(not private.is_series_date('monthly', '2027-01-15', null, '2027-02-14'), 'monthly: another day is not');
select ok(private.is_series_date('monthly', '2027-01-31', null, '2027-03-31'), 'monthly 31st: March 31');
select ok(not private.is_series_date('monthly', '2027-01-31', null, '2027-02-28'), 'monthly 31st: February is skipped (D-27)');
select ok(not private.is_series_date('monthly', '2027-01-31', null, '2027-04-30'), 'monthly 31st: April 30 is not (skipped)');
select ok(private.is_series_date('monthly', '2027-01-29', null, '2028-02-29'), 'monthly 29th: leap-year February 29');
select ok(not private.is_series_date('monthly', '2027-01-29', null, '2027-02-28'), 'monthly 29th: non-leap February is skipped');
select ok(not private.is_series_date(null, '2027-01-05', null, '2027-01-05'), 'no rule: never an occurrence');

select is(private.first_series_date_on_or_after('weekly', '2027-01-05', null, '2027-01-06'), '2027-01-12'::date,
  'weekly first on or after: next week');
select is(private.first_series_date_on_or_after('weekly', '2027-01-05', null, '2026-12-01'), '2027-01-05'::date,
  'weekly first on or after a date before the anchor: the anchor');
select is(private.first_series_date_on_or_after('weekly', '2027-01-05', '2027-01-10', '2027-01-06'), null::date,
  'weekly first on or after: null past until');
select is(private.first_series_date_on_or_after('monthly', '2027-01-31', null, '2027-02-01'), '2027-03-31'::date,
  'monthly 31st first on or after Feb 1: March 31 (February skipped)');
select is(private.first_series_date_on_or_after('monthly', '2027-01-15', null, '2027-01-15'), '2027-01-15'::date,
  'monthly first on or after the anchor itself: the anchor');

select is(private.series_anchor('2027-01-06 03:00+00', false, 'America/New_York'), '2027-01-05'::date,
  'anchor is the local date in the series zone');
select is(private.series_anchor('2027-01-06 00:00+00', true, 'America/New_York'), '2027-01-06'::date,
  'all-day anchor is the UTC date');
select is(private.shift_days('2027-03-09 22:00+00', 7, 'America/New_York', false), '2027-03-16 21:00+00'::timestamptz,
  'shift keeps 17:00 New York across the March DST change');
select is(private.shift_days('2027-03-09 00:00+00', 7, 'America/New_York', true), '2027-03-16 00:00+00'::timestamptz,
  'all-day shift stays at midnight UTC across DST');

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#1a2b3c');
-- s1: weekly master, Tuesdays from 2027-01-05, 17:00 New York.
insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                           repeat_rule, repeat_time_zone) values
  ('00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Practice', '2027-01-05 22:00+00', '2027-01-05 23:00+00',
   'shared', 'personal', 'weekly', 'America/New_York');

-- ---------------------------------------------------------------------------
-- Checks: each refuses its bad row
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, repeat_rule, repeat_time_zone)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-05 10:00+00', '2027-01-05 11:00+00', 'shared', 'personal', 'daily', 'UTC')$$,
  '23514', null, 'repeat_rule only weekly or monthly (D-24: no daily)');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, repeat_rule)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-05 10:00+00', '2027-01-05 11:00+00', 'shared', 'personal', 'weekly')$$,
  '23514', null, 'a repeating event needs a time zone');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, repeat_time_zone)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-05 10:00+00', '2027-01-05 11:00+00', 'shared', 'personal', 'UTC')$$,
  '23514', null, 'a time zone without a rule is refused');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, repeat_until)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-05 10:00+00', '2027-01-05 11:00+00', 'shared', 'personal', '2027-02-01')$$,
  '23514', null, 'an end date without a rule is refused');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-05 10:00+00', '2027-01-05 11:00+00', 'shared', 'personal', '2027-01-05')$$,
  '23514', null, 'an occurrence date without a series is refused');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, is_cancelled)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-05 10:00+00', '2027-01-05 11:00+00', 'shared', 'personal', true)$$,
  '23514', null, 'only an override can be cancelled');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type,
                               series_id, occurrence_date, repeat_rule, repeat_time_zone)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-12 22:00+00', '2027-01-12 23:00+00', 'shared', 'personal',
            '00000000-0000-0000-0000-0000000005e1', '2027-01-12', 'weekly', 'UTC')$$,
  '23514', null, 'an override never repeats');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, repeat_rule, repeat_time_zone)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-05 10:00+00', '2027-01-12 11:00+00', 'shared', 'personal', 'weekly', 'UTC')$$,
  '23514', null, 'a weekly occurrence lasts at most 7 days');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, repeat_rule, repeat_time_zone)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-01 00:00+00', '2027-01-30 00:00+00', 'shared', 'personal', 'monthly', 'UTC')$$,
  '23514', null, 'a monthly occurrence lasts at most 28 days');
select lives_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, is_all_day, visibility, calendar_type, repeat_rule, repeat_time_zone)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-01 00:00+00', '2027-01-29 00:00+00', true, 'shared', 'personal', 'monthly', 'UTC')$$,
  'a 28-day monthly all-day occurrence is allowed');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, repeat_rule, repeat_time_zone)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-05 10:00+00', '2027-01-05 11:00+00', 'shared', 'personal', 'weekly', 'Mars/Olympus')$$,
  '23514', 'invalid_time_zone', 'repeat_time_zone must be an IANA zone');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, repeat_rule, repeat_time_zone, repeat_until)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-05 10:00+00', '2027-01-05 11:00+00', 'shared', 'personal', 'weekly', 'UTC', '2027-01-04')$$,
  '23514', 'repeat_until_before_start', 'the end date is on or after the start date');

-- ---------------------------------------------------------------------------
-- Override trigger
-- ---------------------------------------------------------------------------

select lives_ok(
  $$insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000006e1', '00000000-0000-0000-0000-0000000000f1',
            '00000000-0000-0000-0000-0000000000a1', 'Practice moved', '2027-01-13 22:00+00', '2027-01-13 23:00+00',
            'shared', 'personal', '00000000-0000-0000-0000-0000000005e1', '2027-01-12')$$,
  'an override on a series date, matching its master, is accepted');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'dup',
            '2027-01-12 22:00+00', '2027-01-12 23:00+00', 'shared', 'personal',
            '00000000-0000-0000-0000-0000000005e1', '2027-01-12')$$,
  '23505', null, 'a second override for the same date is refused');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-13 22:00+00', '2027-01-13 23:00+00', 'shared', 'personal',
            '00000000-0000-0000-0000-0000000005e1', '2027-01-13')$$,
  '23514', 'not_an_occurrence', 'an override on a date the rule does not produce is refused');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-19 22:00+00', '2027-01-19 23:00+00', 'family', 'family',
            '00000000-0000-0000-0000-0000000005e1', '2027-01-19')$$,
  '23514', 'series_mismatch', 'an override with another visibility than its master is refused');
select throws_ok(
  $$insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, series_id, occurrence_date)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'x',
            '2027-01-19 22:00+00', '2027-01-27 23:00+00', 'shared', 'personal',
            '00000000-0000-0000-0000-0000000005e1', '2027-01-19')$$,
  '23514', 'occurrence_too_long', 'an override longer than its rule allows is refused');
select throws_ok(
  $$update public.events set occurrence_date = '2027-01-19' where id = '00000000-0000-0000-0000-0000000006e1'$$,
  '23514', 'series_mismatch', 'an override''s occurrence date never changes');
select throws_ok(
  $$update public.events set series_id = null, occurrence_date = null where id = '00000000-0000-0000-0000-0000000006e1'$$,
  '23514', 'series_mismatch', 'an override never leaves its series');
select throws_ok(
  $$update public.events set start_time = '2027-01-06 22:00+00', end_time = '2027-01-06 23:00+00'
     where id = '00000000-0000-0000-0000-0000000005e1'$$,
  '23514', 'series_mismatch', 'a master change that leaves an override off the rule is refused');
select throws_ok(
  $$update public.events set repeat_rule = null, repeat_time_zone = null
     where id = '00000000-0000-0000-0000-0000000005e1'$$,
  '23514', 'series_mismatch', 'a master with overrides cannot stop repeating');

-- Visibility sync and cascade
update public.events set visibility = 'family', calendar_type = 'family'
 where id = '00000000-0000-0000-0000-0000000005e1';
select is(
  (select visibility || '/' || calendar_type from public.events where id = '00000000-0000-0000-0000-0000000006e1'),
  'family/family', 'a visibility change on the master is copied to its override in the same statement');
delete from public.events where id = '00000000-0000-0000-0000-0000000005e1';
select is_empty(
  $$select id from public.events where id = '00000000-0000-0000-0000-0000000006e1'$$,
  'deleting the master deletes its overrides');

select * from finish();
rollback;
