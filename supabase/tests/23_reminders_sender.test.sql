-- T24 (#79): the sender. Postgres makes a one-time ticket only when something is due, and the app
-- route, which has no session, trades it for the addresses to wake.
-- `anon` may execute claim_due_reminders and forget_push_devices, so this file proves what they can
-- NOT do: nothing without a fresh unused ticket, nothing but addresses, no delete outside the
-- ticket's own devices.
--
-- People (all made up): A = alex and B = sam, adults of F1. A has two signed-in devices and one
-- signed-out device; B is on Off.
begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

-- The local database is shared: switch other runs' settings off inside this transaction only.
update public.reminder_settings set mode = 'off' where mode <> 'off';

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sam@example.test');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#1a2b3c'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000a2', 'Sam', 'adult', '#2b3c4d');
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000000a1', now(), now()),
  ('00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-0000000000a2', now(), now());
insert into private.push_devices (user_id, session_id, endpoint) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000005a1', 'https://web.push.apple.com/test-23-a1'),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000005a2', 'https://web.push.apple.com/test-23-a2'),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000005a9', 'https://web.push.apple.com/test-23-a3'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000005b1', 'https://web.push.apple.com/test-23-b');
insert into public.reminder_settings (user_id, mode) values
  ('00000000-0000-0000-0000-0000000000a1', 'each'),
  ('00000000-0000-0000-0000-0000000000a2', 'off');

-- ---------------------------------------------------------------------------
-- Structure and privileges
-- ---------------------------------------------------------------------------

select has_extension('pg_cron', 'pg_cron is installed');
select has_extension('pg_net', 'pg_net is installed');
select results_eq(
  $$select schedule, command from cron.job where jobname = 'send-reminders'$$,
  $$values ('*/5 * * * *'::text, 'select private.reminder_tick()'::text)$$,
  'one job checks every 5 minutes');
select is((select app_url from private.reminder_config), null, 'sending is off until a person sets the address');
select ok((select bool_and(relrowsecurity) from pg_class
            where oid in ('private.reminder_config'::regclass, 'private.reminder_tickets'::regclass)),
  'RLS is enabled on both private tables');
select is_empty(
  $$select policyname from pg_policies
     where schemaname = 'private' and tablename in ('reminder_config', 'reminder_tickets')$$,
  'neither private table has a policy');
select is_empty(
  $$select r.role, t.tab from (values ('anon'), ('authenticated')) r(role),
       (values ('private.reminder_config'), ('private.reminder_tickets')) t(tab)
     where has_table_privilege(r.role, t.tab, 'select, insert, update, delete, truncate')
        or has_any_column_privilege(r.role, t.tab, 'select, insert, update')$$,
  'no API role has a privilege on either private table');
select is_empty(
  $$select p.proname, r.role from pg_proc p, (values ('anon'), ('authenticated')) r(role)
     where p.pronamespace = 'private'::regnamespace and p.proname in ('new_reminder_ticket', 'reminder_tick')
       and has_function_privilege(r.role, p.oid, 'execute')$$,
  'no API role can make a ticket or run the check');
select ok(not has_schema_privilege('anon', 'cron', 'usage') and not has_schema_privilege('authenticated', 'cron', 'usage'),
  'no API role can reach the schedule');
select ok(
  has_function_privilege('anon', 'public.claim_due_reminders(text)', 'execute')
  and has_function_privilege('anon', 'public.forget_push_devices(text, text[])', 'execute')
  and not has_function_privilege('authenticated', 'public.claim_due_reminders(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.forget_push_devices(text, text[])', 'execute')
  and not has_function_privilege('public', 'public.claim_due_reminders(text)', 'execute')
  and not has_function_privilege('public', 'public.forget_push_devices(text, text[])', 'execute'),
  'only anon can execute the two ticket functions');
select is(
  (select count(*)::int from pg_proc p
    where p.oid in ('public.claim_due_reminders(text)'::regprocedure, 'public.forget_push_devices(text, text[])'::regprocedure,
                    'private.new_reminder_ticket()'::regprocedure, 'private.reminder_tick()'::regprocedure)
      and p.prosecdef and p.proconfig @> array['search_path=""']),
  4, 'the four functions are security definer and pin an empty search_path');
select function_returns('public', 'claim_due_reminders', array['text'], 'setof text', 'a claim returns addresses and nothing else');

-- The address the check may call: this app only, never a path.
create function pg_temp.refused(p_urls text[]) returns text[] language plpgsql as $$
declare
  u text;
  bad text[] := '{}';
begin
  foreach u in array p_urls loop
    begin
      update private.reminder_config set app_url = u;
    exception when check_violation then
      bad := bad || u;
    end;
  end loop;
  update private.reminder_config set app_url = null;
  return bad;
end;
$$;
select is(pg_temp.refused(array['https://family.example.test', 'http://localhost:3000', 'http://127.0.0.1:3100',
                                'http://host.docker.internal:3000']),
  '{}'::text[], 'an https site and the local addresses are accepted');
select is(pg_temp.refused(array['https://family.example.test/', 'https://family.example.test/x', 'http://family.example.test',
                                'https://user@family.example.test', 'family.example.test', '']),
  array['https://family.example.test/', 'https://family.example.test/x', 'http://family.example.test',
        'https://user@family.example.test', 'family.example.test', ''],
  'a path, plain http, credentials and an empty address are refused');
select throws_ok($$insert into private.reminder_config (id) values (false)$$, '23514', null, 'the settings stay one row');
select throws_ok($$insert into private.reminder_config (id) values (true)$$, '23505', null, 'and never two');

-- ---------------------------------------------------------------------------
-- The check: a ticket and a request only when sending is on and something is due
-- ---------------------------------------------------------------------------

create temp table seen_tickets as select id from private.reminder_tickets;
create function pg_temp.tickets() returns int language sql stable as
  $$ select count(*)::int from private.reminder_tickets where id not in (select id from seen_tickets) $$;
create function pg_temp.requests() returns int language sql stable as
  $$ select count(*)::int from net.http_request_queue where url like 'https://sender.example.test%' $$;

update private.reminder_config set app_url = 'https://sender.example.test';
select private.reminder_tick();
select is(pg_temp.tickets(), 0, 'nothing due: no ticket');
select is(pg_temp.requests(), 0, 'nothing due: no request');

insert into public.events (id, family_id, created_by, title, start_time, end_time, visibility, calendar_type) values
  ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   'SECRETTITLE', now() + interval '20 minutes', now() + interval '1 hour', 'private', 'personal');

update private.reminder_config set app_url = null;
select private.reminder_tick();
select is(pg_temp.tickets(), 0, 'no address: no ticket');
select is(pg_temp.requests(), 0, 'no address: no request');
select is_empty(
  $$select id from private.reminder_alerts where user_id = '00000000-0000-0000-0000-0000000000a1'$$,
  'no address: nothing is marked as sent');

update private.reminder_config set app_url = 'https://sender.example.test';
select private.reminder_tick();
select is(pg_temp.tickets(), 1, 'due: one ticket');
select results_eq(
  $$select method::text, url, (select array_agg(k) from jsonb_object_keys(convert_from(body, 'UTF8')::jsonb) k)
      from net.http_request_queue where url like 'https://sender.example.test%'$$,
  $$values ('POST'::text, 'https://sender.example.test/api/reminders/send'::text, array['ticket'])$$,
  'due: one POST to the send route, holding only the ticket');
create temp table t as
  select convert_from(body, 'UTF8')::jsonb ->> 'ticket' as ticket
    from net.http_request_queue where url like 'https://sender.example.test%';
grant select on t to anon;
select matches((select ticket from t), '^[A-Za-z0-9_-]{43}$', 'the ticket is 32 random bytes as base64url');
select is(
  (select token_hash from private.reminder_tickets where id not in (select id from seen_tickets)),
  (select encode(sha256(convert_to(ticket, 'UTF8')), 'hex') from t),
  'only the ticket''s hash is stored');
select is_empty(
  $$select id from private.reminder_alerts where user_id = '00000000-0000-0000-0000-0000000000a1'$$,
  'the check itself marks nothing as sent');

-- ---------------------------------------------------------------------------
-- The claim, as the route makes it
-- ---------------------------------------------------------------------------

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select is_empty($$select * from public.claim_due_reminders(null)$$, 'no ticket: nothing');
select is_empty($$select * from public.claim_due_reminders('short')$$, 'a malformed ticket: nothing');
select is_empty($$select * from public.claim_due_reminders(repeat('A', 43))$$, 'an unknown ticket: nothing');
select is_empty(
  $$select * from public.claim_due_reminders((select encode(sha256(convert_to(ticket, 'UTF8')), 'hex') from t))$$,
  'the stored hash is not a ticket');
reset role;

update private.reminder_tickets set created_at = now() - interval '6 minutes' where id not in (select id from seen_tickets);
set local role anon;
select is_empty($$select * from public.claim_due_reminders((select ticket from t))$$, 'an expired ticket: nothing');
reset role;
update private.reminder_tickets set created_at = now() - interval '4 minutes' where id not in (select id from seen_tickets);

set local role anon;
select set_eq(
  $$select * from public.claim_due_reminders((select ticket from t))$$,
  array['https://web.push.apple.com/test-23-a1', 'https://web.push.apple.com/test-23-a2'],
  'the claim returns both signed-in devices of A: not the signed-out one, not B''s');
select is_empty($$select * from public.claim_due_reminders((select ticket from t))$$, 'a ticket works once');
reset role;
select results_eq(
  $$select kind, root_event_id from private.reminder_alerts where user_id = '00000000-0000-0000-0000-0000000000a1'$$,
  $$values ('event'::text, '00000000-0000-0000-0000-000000000e01'::uuid)$$,
  'the claim writes the alert log, once for two devices');

select private.reminder_tick();
select is(pg_temp.tickets(), 1, 'nothing left to send: no second ticket');

-- ---------------------------------------------------------------------------
-- Forgetting addresses the push service reports as gone
-- ---------------------------------------------------------------------------

-- A second ticket that was never claimed, and one that belongs to another send.
create temp table u as select private.new_reminder_ticket() as unclaimed;
grant select on u to anon;
set local role anon;
select public.forget_push_devices((select unclaimed from u), array['https://web.push.apple.com/test-23-a1']);
reset role;
select is((select count(*)::int from private.push_devices where endpoint like '%/test-23-a%'), 3,
  'a ticket that was not claimed deletes nothing');

set local role anon;
select public.forget_push_devices((select ticket from t),
  array['https://web.push.apple.com/test-23-a1', 'https://web.push.apple.com/test-23-a3', 'https://web.push.apple.com/test-23-b']);
reset role;
select set_eq($$select endpoint from private.push_devices where endpoint like '%/test-23-%'$$,
  array['https://web.push.apple.com/test-23-a2', 'https://web.push.apple.com/test-23-a3', 'https://web.push.apple.com/test-23-b'],
  'only devices this ticket woke are deleted');
set local role anon;
select public.forget_push_devices((select ticket from t), array['https://web.push.apple.com/test-23-a2']);
reset role;
select is((select count(*)::int from private.push_devices where endpoint = 'https://web.push.apple.com/test-23-a2'), 1,
  'and only once per ticket');

-- ---------------------------------------------------------------------------
-- Clean-up
-- ---------------------------------------------------------------------------

update private.reminder_tickets set created_at = now() - interval '25 hours' where id not in (select id from seen_tickets);
insert into private.reminder_alerts (user_id, member_id, kind, local_date, due_at, created_at) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'digest', current_date - 31, now(), now() - interval '31 days'),
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'digest', current_date - 1, now(), now() - interval '1 day');
update private.reminder_alerts set created_at = now() - interval '90 days'
 where user_id = '00000000-0000-0000-0000-0000000000a1' and kind = 'event';
update private.push_devices set seen_at = now() - interval '61 days' where endpoint like '%/test-23-a%';
select private.reminder_tick();
select is(pg_temp.tickets(), 0, 'tickets go after a day');
select results_eq(
  $$select kind, local_date from private.reminder_alerts where user_id = '00000000-0000-0000-0000-0000000000a1' order by kind$$,
  $$values ('digest'::text, current_date - 1), ('event'::text, (now() at time zone 'UTC')::date)$$,
  'digest alerts go after 30 days; event alerts stay, because an event alerts once, ever');
select set_eq($$select endpoint from private.push_devices where endpoint like '%/test-23-a%'$$,
  array['https://web.push.apple.com/test-23-a2'],
  'a device not seen for 60 days goes only when its session is gone');
select lives_ok($$select private.reminder_tick()$$, 'the check can run again');

select * from finish();
rollback;
