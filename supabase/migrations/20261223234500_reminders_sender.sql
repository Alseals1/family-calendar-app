-- T24 (#79): the reminder sender (PRD D-36, D-37). docs/plan.md section 4 "Reminders".
--
--   private.reminder_tick()             run by pg_cron every 5 minutes. When something is due it
--                                       makes a one-time ticket and posts it, and nothing else, to
--                                       the app's /api/reminders/send through pg_net.
--   public.claim_due_reminders(p_ticket) returns setof text
--                                       the route trades the ticket for the push addresses to wake.
--                                       Writes the alert log first, so a crash after this loses an
--                                       alert and never repeats one.
--   public.forget_push_devices(p_ticket, p_endpoints) returns void
--                                       the route reports addresses the push service says are gone.
--
-- `anon` may execute the last two, because the route has no session: the ticket is the credential,
-- as for display_snapshot. A ticket is 32 random bytes, stored only as a SHA-256, works once and
-- expires after 5 minutes. The claim returns addresses only: no user, title, time or count. For a
-- malformed, unknown, used or expired ticket both do nothing and give no reason.
--
-- Off switch: private.reminder_config.app_url is null until a person sets it (production: README,
-- Deployment). While it is null no ticket is made, nothing is sent and nothing is marked as sent.
--
-- Hardening: search_path is pinned to empty and every name is schema-qualified; execute is revoked
-- from public, anon and authenticated, then granted per function. The private tables have RLS on,
-- with no policy and no grant.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table private.reminder_config (
  id boolean primary key default true constraint reminder_config_one_row check (id),
  app_url text null
    constraint reminder_config_app_url_origin
    check (app_url ~ '^https://[a-z0-9.-]+(:[0-9]{1,5})?$'
           or app_url ~ '^http://(localhost|127\.0\.0\.1|host\.docker\.internal)(:[0-9]{1,5})?$')
);
insert into private.reminder_config (app_url) values (null);

create table private.reminder_tickets (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null
    constraint reminder_tickets_token_hash_key unique
    constraint reminder_tickets_token_hash_format check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  claimed_at timestamptz null,
  reported_at timestamptz null
);

alter table private.reminder_config enable row level security;
alter table private.reminder_tickets enable row level security;
revoke all on private.reminder_config, private.reminder_tickets from public, anon, authenticated;

create function private.new_reminder_ticket()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- 32 random bytes as base64url without padding: 43 characters, as in create_display_link.
  ticket text := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
begin
  insert into private.reminder_tickets (token_hash)
  values (encode(sha256(convert_to(ticket, 'UTF8')), 'hex'));
  return ticket;
end;
$$;

create function private.reminder_tick()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target text;
begin
  -- Clean up first, also while sending is off, so the job's own run log never grows without end.
  delete from private.reminder_tickets t where t.created_at < now() - interval '1 day';
  delete from private.reminder_alerts a where a.kind = 'digest' and a.created_at < now() - interval '30 days';
  delete from private.push_devices d
   where d.seen_at < now() - interval '60 days'
     and not exists (select 1 from auth.sessions s where s.id = d.session_id and s.user_id = d.user_id);
  delete from cron.job_run_details r
   using cron.job j
   where j.jobname = 'send-reminders' and r.jobid = j.jobid and r.end_time < now() - interval '7 days';

  select c.app_url into target from private.reminder_config c;
  if target is null or not exists (select 1 from private.due_reminders(now())) then
    return;
  end if;

  perform net.http_post(
    url := target || '/api/reminders/send',
    body := jsonb_build_object('ticket', private.new_reminder_ticket()),
    timeout_milliseconds := 10000);
end;
$$;

create function public.claim_due_reminders(p_ticket text)
returns setof text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  tid uuid;
begin
  if p_ticket is null or p_ticket !~ '^[A-Za-z0-9_-]{43}$' then
    return;
  end if;

  -- One claim at a time: the next one reads the log this one wrote.
  perform pg_advisory_xact_lock(hashtextextended('claim_due_reminders', 0));

  update private.reminder_tickets t
     set claimed_at = now()
   where t.token_hash = encode(sha256(convert_to(p_ticket, 'UTF8')), 'hex')
     and t.claimed_at is null
     and t.created_at > now() - interval '5 minutes'
  returning t.id into tid;
  if tid is null then
    return;
  end if;

  return query
  with logged as (
    insert into private.reminder_alerts
      (user_id, member_id, kind, root_event_id, occurrence_date, local_date, due_at)
    select r.user_id, r.member_id, r.kind, r.root_event_id, r.occurrence_date, r.local_date, r.due_at
      from private.due_reminders(now()) r
    on conflict do nothing
    returning reminder_alerts.user_id
  )
  update private.push_devices d
     set last_ticket_id = tid
    from auth.sessions s
   where s.id = d.session_id
     and s.user_id = d.user_id
     and (s.not_after is null or s.not_after > now())
     and d.user_id in (select l.user_id from logged l)
  returning d.endpoint;
end;
$$;

create function public.forget_push_devices(p_ticket text, p_endpoints text[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  tid uuid;
begin
  if p_ticket is null or p_ticket !~ '^[A-Za-z0-9_-]{43}$' then
    return;
  end if;

  update private.reminder_tickets t
     set reported_at = now()
   where t.token_hash = encode(sha256(convert_to(p_ticket, 'UTF8')), 'hex')
     and t.claimed_at > now() - interval '5 minutes'
     and t.reported_at is null
  returning t.id into tid;
  if tid is null then
    return;
  end if;

  delete from private.push_devices d
   where d.last_ticket_id = tid and d.endpoint = any (p_endpoints);
end;
$$;

revoke all on function private.new_reminder_ticket(), private.reminder_tick() from public, anon, authenticated;
revoke all on function public.claim_due_reminders(text) from public, anon, authenticated;
revoke all on function public.forget_push_devices(text, text[]) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(text) to anon;
grant execute on function public.forget_push_devices(text, text[]) to anon;

-- Naming the job makes this an update when it already exists.
select cron.schedule('send-reminders', '*/5 * * * *', 'select private.reminder_tick()');
