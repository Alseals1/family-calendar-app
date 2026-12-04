-- T17: profiles.week_starts_on and profiles.default_view (PRD UI-5, D-16), and
-- public.get_my_preferences(). docs/plan.md section 3 and 4.
--
-- Two calendar preferences live on the user's own `profiles` row: the first day of the week
-- (0 Sunday, 1 Monday) and the view `/calendar` opens in when nothing else says (month,
-- week or agenda). Existing rows take the defaults, Sunday and Month.
--
-- Why SELECT is limited by column: `profiles_select_self_or_family` lets the other adult of
-- a family read my row (they need my name and photo), and a row policy decides by row, not
-- by column. Preferences are mine alone, so table-level SELECT is revoked and `authenticated`
-- gets SELECT on the shared columns only. From now on `select *` and `profiles(*)` fail with
-- 42501: always name the columns (id, full_name, avatar_url, created_at, updated_at).
--
-- Why a security definer RPC: with no SELECT on the preference columns, I read my own
-- through `get_my_preferences()`. It does exactly one thing: it returns the caller's own row,
-- found through auth.uid() in the JWT, never an argument. search_path is pinned to empty and
-- every name is schema-qualified; execute is revoked from public and anon and granted to
-- authenticated only (the hardening of create_family).
--
-- Writes need no new policy: `profiles_update_self` already limits an update to my own row,
-- and the column-level UPDATE grant is extended to the two new columns.

alter table public.profiles
  add column week_starts_on smallint not null default 0,
  add column default_view text not null default 'month';

alter table public.profiles
  add constraint profiles_week_starts_on_valid check (week_starts_on in (0, 1)),
  add constraint profiles_default_view_valid check (default_view in ('month', 'week', 'agenda'));

grant update (week_starts_on, default_view) on public.profiles to authenticated;

revoke select on public.profiles from anon, authenticated;
grant select (id, full_name, avatar_url, created_at, updated_at) on public.profiles to authenticated;

create function public.get_my_preferences()
returns table (week_starts_on smallint, default_view text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.week_starts_on, p.default_view
  from public.profiles p
  where p.id = (select auth.uid());
$$;

revoke execute on function public.get_my_preferences() from public, anon;
grant execute on function public.get_my_preferences() to authenticated;
