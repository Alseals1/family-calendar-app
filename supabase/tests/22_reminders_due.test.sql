-- T24 (#79): private.due_reminders and private.adult_occurrences: who gets a wake-up, and when.
-- due_reminders reads events for several adults at once, outside RLS, so this file proves first
-- who is NOT alerted: the other adult for a private event (single, repeating, in a digest), the
-- other adult's own shared event, an event assigned only to the other adult, another family, an
-- adult with no signed-in device, an adult on Off. Then the times, the repeating dates, and that an
-- alerted event never alerts again.
--
-- People (made up): A = alex and B = sam, adults of F1; K1 = child of F1; C = jordan, adult of F2.
-- Each scenario has its own day in 2030, so scenarios never meet. January 1, 2030 is a Tuesday.
begin;
create extension if not exists pgtap with schema extensions;
select plan(75);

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

-- One signed-in device each, and everyone on "Before each event", 30 minutes, UTC.
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000000a2', now(), now()),
  ('00000000-0000-0000-0000-0000000005a3', '00000000-0000-0000-0000-0000000000a3', now(), now());
insert into private.push_devices (user_id, session_id, endpoint) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000005a1', 'https://web.push.apple.com/test-22-a'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000005a2', 'https://web.push.apple.com/test-22-b'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000005a3', 'https://web.push.apple.com/test-22-c');
insert into public.reminder_settings (user_id, mode) values
  ('00000000-0000-0000-0000-0000000000a1', 'each'),
  ('00000000-0000-0000-0000-0000000000a2', 'each'),
  ('00000000-0000-0000-0000-0000000000a3', 'each');

-- What is due for one of the test's people ('a', 'b', 'c'): "title" or "title @ date", "digest @ day".
create function pg_temp.uid(p text) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-0000000000' || case p when 'a' then 'a1' when 'b' then 'a2' else 'a3' end)::uuid $$;
create function pg_temp.due(p_who text, p_now timestamptz) returns text[] language sql stable as $$
  select coalesce(array_agg(x.line order by x.line), '{}') from (
    select case when d.kind = 'digest' then 'digest @ ' || d.local_date
                else e.title || coalesce(' @ ' || d.occurrence_date, '') end collate "C" as line
      from private.due_reminders(p_now) d left join public.events e on e.id = d.root_event_id
     where d.user_id = pg_temp.uid(p_who)) x;
$$;
-- Writes the log as the sender does.
create function pg_temp.alert(p_now timestamptz) returns void language sql as $$
  insert into private.reminder_alerts (user_id, member_id, kind, root_event_id, occurrence_date, local_date, due_at)
  select d.user_id, d.member_id, d.kind, d.root_event_id, d.occurrence_date, d.local_date, d.due_at
    from private.due_reminders(p_now) d on conflict do nothing;
$$;
create function pg_temp.set_a(p_mode text, p_lead int, p_hour int, p_tz text) returns void language sql as $$
  update public.reminder_settings set mode = p_mode, lead_minutes = p_lead, morning_hour = p_hour, time_zone = p_tz
   where user_id = '00000000-0000-0000-0000-0000000000a1';
$$;
-- An event of F1: who made it, its title, times and visibility, and who it is assigned to.
create function pg_temp.ev(p_who text, p_title text, p_start timestamptz, p_end timestamptz, p_vis text,
                           p_members text[] default '{}', p_rule text default null, p_tz text default null,
                           p_until date default null, p_all_day boolean default false) returns uuid
language plpgsql as $$
declare eid uuid;
begin
  insert into public.events (family_id, created_by, title, start_time, end_time, is_all_day, visibility, calendar_type,
                             repeat_rule, repeat_time_zone, repeat_until)
  values ('00000000-0000-0000-0000-0000000000f1', pg_temp.uid(p_who), p_title, p_start, p_end, p_all_day, p_vis,
          case p_vis when 'family' then 'family' else 'personal' end, p_rule, p_tz, p_until)
  returning id into eid;
  insert into public.event_assignments (event_id, family_member_id, family_id)
  select eid, ('00000000-0000-0000-0000-0000000000' || m)::uuid, '00000000-0000-0000-0000-0000000000f1'
    from unnest(p_members) m;
  return eid;
end;
$$;
-- By title, inside F1 only: the shared local database can hold other runs' events.
create function pg_temp.id_of(p_title text) returns uuid language sql stable as $$
  select id from public.events
   where family_id = '00000000-0000-0000-0000-0000000000f1' and title = p_title and series_id is null
$$;
-- A one-off change to one date of a series.
create function pg_temp.change(p_title text, p_date date, p_start timestamptz, p_cancelled boolean default false,
                               p_members text[] default '{}') returns void
language plpgsql as $$
declare eid uuid;
begin
  insert into public.events (family_id, created_by, title, start_time, end_time, is_all_day, visibility, calendar_type,
                             series_id, occurrence_date, is_cancelled)
  select m.family_id, m.created_by, m.title || ' (changed)', p_start, p_start + interval '1 hour', false, m.visibility,
         m.calendar_type, m.id, p_date, p_cancelled
    from public.events m where m.id = pg_temp.id_of(p_title)
  returning id into eid;
  insert into public.event_assignments (event_id, family_member_id, family_id)
  select eid, ('00000000-0000-0000-0000-0000000000' || x)::uuid, '00000000-0000-0000-0000-0000000000f1'
    from unnest(p_members) x;
end;
$$;

-- ---------------------------------------------------------------------------
-- Whose event it is (criteria 5 and 6), all at 10:00 on January 1, asked at 9:30
-- ---------------------------------------------------------------------------

select pg_temp.ev('a', v.title, '2030-01-01 10:00+00', '2030-01-01 11:00+00', v.vis, v.members)
  from (values
    ('A private', 'private', '{}'::text[]),
    ('A private for kid', 'private', '{c1}'),
    ('A private for B', 'private', '{b2}'),
    ('A shared', 'shared', '{}'),
    ('A shared for A', 'shared', '{b1}'),
    ('A shared for B', 'shared', '{b2}'),
    ('A shared for kid', 'shared', '{c1}'),
    ('A shared for A and B', 'shared', '{b1,b2}'),
    ('A shared for B and kid', 'shared', '{b2,c1}'),
    ('Family', 'family', '{}'),
    ('Family for B', 'family', '{b2}'),
    ('Family for kid', 'family', '{c1}')
  ) as v(title, vis, members);
insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type) values
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3', 'C family',
   '2030-01-01 10:00+00', '2030-01-01 11:00+00', 'family', 'family');

select is(pg_temp.due('b', '2030-01-01 09:30+00'),
  array['A shared for A and B', 'A shared for B', 'A shared for B and kid', 'A shared for kid', 'Family', 'Family for B', 'Family for kid'],
  'B: never A''s private events or A''s own shared events; yes to B''s, the child''s and family events');
select is(pg_temp.due('a', '2030-01-01 09:30+00'),
  array['A private', 'A private for kid', 'A shared', 'A shared for A', 'A shared for A and B', 'A shared for B and kid',
        'A shared for kid', 'Family', 'Family for kid'],
  'A: everything of A''s, the child''s and the family''s, not what is only B''s');
select is(pg_temp.due('c', '2030-01-01 09:30+00'), array['C family'], 'C: only their own family');
select is(
  (select count(*)::int from private.due_reminders('2030-01-01 09:30+00') d
     join public.family_members m on m.id = d.member_id and m.user_id = d.user_id and m.member_type = 'adult'),
  (select count(*)::int from private.due_reminders('2030-01-01 09:30+00')),
  'every row names the adult''s own membership');

-- Who gets nothing at all.
update public.reminder_settings set mode = 'off' where user_id = pg_temp.uid('b');
select is(pg_temp.due('b', '2030-01-01 09:30+00'), '{}', 'Off: nothing');
update public.reminder_settings set mode = 'each' where user_id = pg_temp.uid('b');
delete from auth.sessions where id = '00000000-0000-0000-0000-0000000005a2';
select is(pg_temp.due('b', '2030-01-01 09:30+00'), '{}', 'signed out: nothing');
insert into auth.sessions (id, user_id, created_at, updated_at, not_after) values
  ('00000000-0000-0000-0000-0000000005a2', pg_temp.uid('b'), now(), now(), now() - interval '1 minute');
select is(pg_temp.due('b', '2030-01-01 09:30+00'), '{}', 'a session past its end: nothing');
update auth.sessions set not_after = now() + interval '1 day' where id = '00000000-0000-0000-0000-0000000005a2';
select isnt(pg_temp.due('b', '2030-01-01 09:30+00'), '{}', 'a session that still runs: alerts again');
update auth.sessions set user_id = pg_temp.uid('a') where id = '00000000-0000-0000-0000-0000000005a2';
select is(pg_temp.due('b', '2030-01-01 09:30+00'), '{}', 'a device whose session is another person''s: nothing');
update auth.sessions set user_id = pg_temp.uid('b') where id = '00000000-0000-0000-0000-0000000005a2';
delete from private.push_devices where user_id = pg_temp.uid('b');
select is(pg_temp.due('b', '2030-01-01 09:30+00'), '{}', 'no device: nothing');
insert into private.push_devices (user_id, session_id, endpoint) values
  (pg_temp.uid('b'), '00000000-0000-0000-0000-0000000005a2', 'https://web.push.apple.com/test-22-b');

-- ---------------------------------------------------------------------------
-- When (criterion 2): each lead time, and both edges of the 30-minute catch-up window
-- ---------------------------------------------------------------------------

select pg_temp.ev('a', 'Timed', '2030-01-03 10:00+00', '2030-01-03 11:00+00', 'private');
select is(pg_temp.due('a', '2030-01-03 09:29:59+00'), '{}', '30 minutes: not a second early');
select is(pg_temp.due('a', '2030-01-03 09:30+00'), array['Timed'], '30 minutes: due on the minute');
select is(pg_temp.due('a', '2030-01-03 09:59:59+00'), array['Timed'], '30 minutes: still due just before the start');
select is(pg_temp.due('a', '2030-01-03 10:00+00'), '{}', '30 minutes: never once it has started');
select pg_temp.set_a('each', 10, 7, 'UTC');
select is(pg_temp.due('a', '2030-01-03 09:49+00'), '{}', '10 minutes: not early');
select is(pg_temp.due('a', '2030-01-03 09:50+00'), array['Timed'], '10 minutes: due');
select pg_temp.set_a('each', 60, 7, 'UTC');
select is(pg_temp.due('a', '2030-01-03 09:00+00'), array['Timed'], '1 hour: due');
select is(pg_temp.due('a', '2030-01-03 09:29:59+00'), array['Timed'], '1 hour: a missed check catches up');
select is(pg_temp.due('a', '2030-01-03 09:30+00'), '{}', '1 hour: dropped after 30 minutes, not sent late');
select pg_temp.set_a('each', 1440, 7, 'UTC');
select is(pg_temp.due('a', '2030-01-02 10:00+00'), array['Timed'], '1 day: due the day before');
select is(pg_temp.due('a', '2030-01-02 09:59+00'), '{}', '1 day: not early');

-- All-day events: at the morning hour of their first day, in the adult's own zone.
select pg_temp.ev('a', 'Trip', '2030-01-05 00:00+00', '2030-01-08 00:00+00', 'private', p_all_day => true);
select pg_temp.set_a('each', 30, 7, 'America/Los_Angeles');
select is(pg_temp.due('a', '2030-01-05 14:59+00'), '{}', 'all-day, west of UTC: not before 7 AM');
select is(pg_temp.due('a', '2030-01-05 15:00+00'), array['Trip'], 'all-day, west of UTC: 7 AM local');
select is(pg_temp.due('a', '2030-01-05 15:30+00'), '{}', 'all-day: dropped after 30 minutes');
select is(pg_temp.due('a', '2030-01-06 15:00+00'), '{}', 'all-day: only on the first day');
select is(pg_temp.due('a', '2030-01-04 15:00+00'), '{}', 'all-day: not the day before');
select pg_temp.set_a('each', 30, 6, 'Pacific/Auckland');
select is(pg_temp.due('a', '2030-01-04 17:00+00'), array['Trip'], 'all-day, east of UTC: 6 AM local, still January 4 in UTC');
select is(pg_temp.due('a', '2030-01-05 17:00+00'), '{}', 'all-day, east of UTC: not the next morning');
select pg_temp.set_a('each', 30, 7, 'UTC');

-- ---------------------------------------------------------------------------
-- Repeating events (criterion 7)
-- ---------------------------------------------------------------------------

-- Weekly, Tuesdays 17:00 New York from March 5; the clocks go forward on March 10, 2030.
select pg_temp.ev('a', 'Practice', '2030-03-05 22:00+00', '2030-03-05 23:00+00', 'shared', '{c1}', 'weekly', 'America/New_York', '2030-04-30');
select is(pg_temp.due('a', '2030-03-05 21:30+00'), array['Practice @ 2030-03-05'], 'weekly: the first date');
select is(pg_temp.due('a', '2030-03-12 20:30+00'), array['Practice @ 2030-03-12'], 'weekly: 17:00 stays 17:00 after the clocks change');
select is(pg_temp.due('a', '2030-03-12 21:30+00'), '{}', 'weekly: not at the old UTC time');
select is(pg_temp.due('a', '2030-03-13 20:30+00'), '{}', 'weekly: not on another weekday');
select is(pg_temp.due('a', '2030-05-07 20:30+00'), '{}', 'weekly: not after the series ends');

select pg_temp.change('Practice', '2030-03-19', '2030-03-19 21:00+00', p_cancelled => true, p_members => '{c1}');
select is(pg_temp.due('a', '2030-03-19 20:30+00'), '{}', 'a cancelled date never alerts');
select pg_temp.change('Practice', '2030-03-26', '2030-03-27 15:00+00', p_members => '{c1}');
select is(pg_temp.due('a', '2030-03-26 20:30+00'), '{}', 'a moved date does not alert at the old time');
select is(pg_temp.due('a', '2030-03-27 14:30+00'), array['Practice @ 2030-03-26'], 'a moved date alerts at the new time');
select pg_temp.change('Practice', '2030-04-02', '2030-04-02 21:00+00', p_members => '{b2}');
select is(pg_temp.due('a', '2030-04-02 20:30+00'), '{}', 'a date handed to B alone does not alert A, nor does the rule bring it back');
select is(pg_temp.due('b', '2030-04-02 20:30+00'), array['Practice @ 2030-04-02'], 'a date handed to B alone alerts B');

select pg_temp.ev('a', 'Secret weekly', '2030-05-14 10:00+00', '2030-05-14 11:00+00', 'private', '{}', 'weekly', 'UTC', '2030-05-28');
select pg_temp.change('Secret weekly', '2030-05-28', '2030-05-28 12:00+00');
select is(pg_temp.due('a', '2030-05-21 09:30+00'), array['Secret weekly @ 2030-05-21'], 'A''s private series alerts A');
select is(pg_temp.due('b', '2030-05-21 09:30+00'), '{}', 'A''s private series never alerts B');
select is(pg_temp.due('b', '2030-05-28 11:30+00'), '{}', 'nor does a changed date of it');

select pg_temp.ev('a', 'Rent', '2030-05-31 10:00+00', '2030-05-31 11:00+00', 'private', '{}', 'monthly', 'UTC', '2030-08-31');
select is(pg_temp.due('a', '2030-06-30 09:30+00'), '{}', 'monthly on the 31st: a 30-day month is skipped');
select is(pg_temp.due('a', '2030-07-01 09:30+00'), '{}', 'monthly on the 31st: it does not roll over');
select is(pg_temp.due('a', '2030-07-31 09:30+00'), array['Rent @ 2030-07-31'], 'monthly on the 31st: the next one alerts');

-- ---------------------------------------------------------------------------
-- Imported events (criterion 8): not when the feed is more than 7 days stale
-- ---------------------------------------------------------------------------

insert into public.calendar_feeds (id, family_id, created_by, name, last_refreshed_at) values
  ('00000000-0000-0000-0000-00000000fe01', '00000000-0000-0000-0000-0000000000f1', pg_temp.uid('a'), 'Example School',
   '2030-06-05 09:30+00');
insert into public.events (family_id, created_by, title, start_time, end_time, visibility, calendar_type, feed_id, external_uid, external_recurrence_id)
select '00000000-0000-0000-0000-0000000000f1', pg_temp.uid('a'), v.title, v.s::timestamptz, v.s::timestamptz + interval '1 hour',
       'family', 'family', '00000000-0000-0000-0000-00000000fe01', v.title, ''
  from (values ('Open house', '2030-06-11 10:00+00'), ('Concert', '2030-06-13 10:00+00')) as v(title, s);
select is(pg_temp.due('b', '2030-06-11 09:30+00'), array['Open house'], 'a feed refreshed 6 days ago alerts');
select is(pg_temp.due('b', '2030-06-13 09:30+00'), '{}', 'a feed refreshed 8 days ago does not');
update public.calendar_feeds set last_refreshed_at = null where id = '00000000-0000-0000-0000-00000000fe01';
select is(pg_temp.due('b', '2030-06-11 09:30+00'), '{}', 'a feed that never refreshed does not');

-- ---------------------------------------------------------------------------
-- Morning digest (criterion 9)
-- ---------------------------------------------------------------------------

select pg_temp.set_a('digest', 30, 8, 'America/New_York');
update public.reminder_settings set mode = 'digest', morning_hour = 8, time_zone = 'America/New_York' where user_id = pg_temp.uid('b');
select pg_temp.ev('a', 'Digest private', '2030-09-04 18:00+00', '2030-09-04 19:00+00', 'private');
select is(pg_temp.due('a', '2030-09-04 11:59+00'), '{}', 'digest: not before the hour');
select is(pg_temp.due('a', '2030-09-04 12:00+00'), array['digest @ 2030-09-04'], 'digest: at 8 AM New York');
select is(pg_temp.due('a', '2030-09-04 12:30+00'), '{}', 'digest: dropped after 30 minutes');
select is(pg_temp.due('a', '2030-09-04 17:30+00'), '{}', 'digest: no alert before the event as well');
select is(pg_temp.due('b', '2030-09-04 12:00+00'), '{}', 'digest: a day with only A''s private event is empty for B');
select is(pg_temp.due('a', '2030-09-05 12:00+00'), '{}', 'digest: nothing on an empty day');
select pg_temp.ev('a', 'Early', '2030-09-06 10:00+00', '2030-09-06 11:00+00', 'private');
select is(pg_temp.due('a', '2030-09-06 12:00+00'), '{}', 'digest: an event that is already over does not count');
select pg_temp.ev('a', 'Late', '2030-09-08 03:30+00', '2030-09-08 03:45+00', 'private');
select is(pg_temp.due('a', '2030-09-07 12:00+00'), array['digest @ 2030-09-07'], 'digest: 11:30 PM local is today, though tomorrow in UTC');
select is(pg_temp.due('a', '2030-09-08 12:00+00'), '{}', 'digest: and not tomorrow');
select pg_temp.ev('a', 'Fair', '2030-09-10 00:00+00', '2030-09-12 00:00+00', 'family', p_all_day => true);
select is(pg_temp.due('b', '2030-09-09 12:00+00'), '{}', 'digest: an all-day event does not count the day before');
select is(pg_temp.due('b', '2030-09-11 12:00+00'), array['digest @ 2030-09-11'], 'digest: an all-day event counts on each of its days');
select is(pg_temp.due('b', '2030-09-12 12:00+00'), '{}', 'digest: and not after its last day');
select pg_temp.alert('2030-09-11 12:00+00');
select is(pg_temp.due('b', '2030-09-11 12:05+00'), '{}', 'digest: once a day');
update public.reminder_settings set morning_hour = 9 where user_id = pg_temp.uid('b');
select is(pg_temp.due('b', '2030-09-11 13:00+00'), '{}', 'digest: a later hour does not bring a second one');
update public.reminder_settings set mode = 'each', morning_hour = 7, time_zone = 'UTC' where user_id = pg_temp.uid('b');
select pg_temp.set_a('each', 30, 7, 'UTC');

-- ---------------------------------------------------------------------------
-- Once, ever (criterion 7)
-- ---------------------------------------------------------------------------

select pg_temp.alert('2030-01-03 09:30+00');
select is(pg_temp.due('a', '2030-01-03 09:35+00'), '{}', 'an alerted event does not alert at the next check');
update public.events set start_time = '2030-01-04 10:00+00', end_time = '2030-01-04 11:00+00' where id = pg_temp.id_of('Timed');
select is(pg_temp.due('a', '2030-01-04 09:30+00'), '{}', 'nor after it moves');
update public.events set repeat_rule = 'weekly', repeat_time_zone = 'UTC', repeat_until = '2030-01-11' where id = pg_temp.id_of('Timed');
select is(pg_temp.due('a', '2030-01-04 09:30+00'), '{}', 'nor on its first date when it is made repeating');
select is(pg_temp.due('a', '2030-01-11 09:30+00'), array['Timed @ 2030-01-11'], 'its later dates still alert');

-- An alerted date, changed on its own.
select pg_temp.alert('2030-04-09 20:30+00');
select pg_temp.change('Practice', '2030-04-09', '2030-04-10 15:00+00', p_members => '{c1}');
select is(pg_temp.due('a', '2030-04-10 14:30+00'), '{}', 'an alerted date moved on its own does not alert again');

-- Edits through the RPC, as A. "following" from an alerted date makes a new series.
create function pg_temp.edit(p_title text, p_date date, p_scope text, p_new text, p_start timestamptz, p_rule text) returns void
language plpgsql as $$
declare eid uuid := pg_temp.id_of(p_title);
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
  perform public.edit_event_occurrence(eid, p_date, p_scope, p_new, null, null, p_start, p_start + interval '1 hour',
                                       false, 'private', p_rule, null, 'UTC', '{}');
  perform set_config('request.jwt.claims', '', true);
end;
$$;

select pg_temp.ev('a', 'Swim', '2030-10-01 10:00+00', '2030-10-01 11:00+00', 'private', '{}', 'weekly', 'UTC');
select pg_temp.alert('2030-10-08 09:30+00');
select pg_temp.edit('Swim', '2030-10-08', 'following', 'Swim later', '2030-10-08 12:00+00', 'weekly');
select is(pg_temp.due('a', '2030-10-08 11:30+00'), '{}', '"following" on an alerted date does not alert it again');
select is(pg_temp.due('a', '2030-10-15 11:30+00'), array['Swim later @ 2030-10-15'], '"following": the next date alerts');

-- "following" that also moves the day: the alerted Tuesday becomes a Thursday.
select pg_temp.edit('Swim later', '2030-10-15', 'following', 'Swim moved', '2030-10-17 12:00+00', 'weekly');
select is(pg_temp.due('a', '2030-10-17 11:30+00'), array['Swim moved @ 2030-10-17'], 'a date that was not alerted still alerts on its new day');
select pg_temp.alert('2030-10-24 11:30+00');
select pg_temp.edit('Swim moved', '2030-10-24', 'following', 'Swim last', '2030-10-25 12:00+00', 'weekly');
select is(pg_temp.due('a', '2030-10-25 11:30+00'), '{}', 'an alerted date moved to another day by "following" does not alert again');

-- "following" that stops repeating leaves one event.
select pg_temp.alert('2030-11-01 11:30+00');
select pg_temp.edit('Swim last', '2030-11-01', 'following', 'Swim once', '2030-11-01 13:00+00', null);
select is(pg_temp.due('a', '2030-11-01 12:30+00'), '{}', 'an alerted date turned into a single event does not alert again');

-- "all" on a series that has not started is changed in place; on a running one it splits at the next date.
select pg_temp.ev('a', 'Choir', '2030-12-03 10:00+00', '2030-12-03 11:00+00', 'private', '{}', 'weekly', 'UTC');
select pg_temp.alert('2030-12-03 09:30+00');
select pg_temp.edit('Choir', '2030-12-03', 'all', 'Choir moved', '2030-12-04 10:00+00', 'weekly');
select is(pg_temp.due('a', '2030-12-04 09:30+00'), '{}', '"all" in place, moved a day: no second alert');
select is(pg_temp.due('a', '2030-12-11 09:30+00'), array['Choir moved @ 2030-12-11'], '"all" in place: the next date alerts');

select pg_temp.ev('a', 'Band', date_trunc('day', now()) - interval '20 days' + interval '10 hours',
                  date_trunc('day', now()) - interval '20 days' + interval '11 hours', 'private', '{}', 'weekly', 'UTC');
select pg_temp.alert(date_trunc('day', now()) + interval '1 day 9 hours 30 minutes');
select pg_temp.edit('Band', (now() at time zone 'UTC')::date + 1, 'all', 'Band later',
                    date_trunc('day', now()) + interval '1 day 12 hours', 'weekly');
select is(
  array(select x from unnest(pg_temp.due('a', date_trunc('day', now()) + interval '1 day 11 hours 30 minutes')) x where x like 'Band%'),
  '{}', '"all" on a running series: the alerted next date does not alert again');
select is(
  array(select x from unnest(pg_temp.due('a', date_trunc('day', now()) + interval '8 days 11 hours 30 minutes')) x where x like 'Band%'),
  array['Band later @ ' || ((now() at time zone 'UTC')::date + 8)], '"all" on a running series: the one after does');

select * from finish();
rollback;
