-- T09: remove the other adult, and leave the family (PRD FAM-5, FAM-6, MEM-1..3, D-05, D-15).
-- docs/plan.md section 4 "RPCs".
--
--   public.remove_member(member_id uuid) returns void
--     The family owner removes the other adult of their own family.
--
--   public.leave_family() returns void
--     Any adult leaves their own family.
--
-- D-05, in both, in one transaction: the leaving or removed adult's `private` and `shared`
-- events in that family are deleted (their assignments cascade), their `family` events stay,
-- and their adult row is deleted (assignments of that member cascade). Nothing in any other
-- family changes.
--
-- D-15, in leave_family only: if the owner leaves and another adult remains, the family's
-- `created_by` passes to that adult in the same transaction. If the leaver is the only
-- adult, the family is deleted with everything in it (children, events, assignments,
-- invitations); the app removes the family's avatar files first, as storage objects are
-- not reachable from SQL here.
--
-- Why security definer: the T04 policies let a client delete neither another adult's row
-- nor another adult's events, and the D-05 deletions, the owner rule and the D-15 handover
-- must happen together or not at all. Each function does exactly one thing for the caller,
-- takes the user from the JWT (auth.uid()), never from an argument, and looks the target up
-- only inside the caller's own family, so an id from another family is "not found" and
-- nothing leaks. The family row is locked `for update` so two calls cannot race (for
-- example both adults leaving at once).
--
-- Hardening: search_path is pinned to empty and every name is schema-qualified; execute is
-- revoked from public and anon and granted to authenticated only.
--
-- Errors (message = stable key the app maps to its own copy; never shown raw):
--   42501 not authenticated   no user in the JWT
--   42501 not_family_adult    the caller is not an adult of a family
--   42501 not_family_owner    remove_member: the caller is not the owner
--   P0001 member_not_found    remove_member: no such member in the caller's family
--   P0001 member_not_adult    remove_member: the member is a child (children are deleted
--                             through the existing RLS delete)
--   P0001 cannot_remove_self  remove_member: the caller named themself (use leave_family)

create function public.remove_member(member_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  fid uuid;
  target public.family_members%rowtype;
  owner_id uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select m.family_id into fid
    from public.family_members m
   where m.user_id = uid and m.member_type = 'adult';
  if fid is null then
    raise exception 'not_family_adult' using errcode = '42501';
  end if;

  select f.created_by into owner_id
    from public.families f
   where f.id = fid
     for update;

  select m.* into target
    from public.family_members m
   where m.id = member_id and m.family_id = fid;
  if not found then
    raise exception 'member_not_found' using errcode = 'P0001';
  end if;
  if target.member_type <> 'adult' then
    raise exception 'member_not_adult' using errcode = 'P0001';
  end if;
  if target.user_id = uid then
    raise exception 'cannot_remove_self' using errcode = 'P0001';
  end if;
  if owner_id <> uid then
    raise exception 'not_family_owner' using errcode = '42501';
  end if;

  delete from public.events e
   where e.family_id = fid
     and e.created_by = target.user_id
     and e.visibility in ('private', 'shared');

  delete from public.family_members m where m.id = target.id;
end;
$$;

revoke execute on function public.remove_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;

create function public.leave_family()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  fid uuid;
  my_member uuid;
  owner_id uuid;
  other_adult uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select m.family_id, m.id into fid, my_member
    from public.family_members m
   where m.user_id = uid and m.member_type = 'adult';
  if fid is null then
    raise exception 'not_family_adult' using errcode = '42501';
  end if;

  select f.created_by into owner_id
    from public.families f
   where f.id = fid
     for update;

  select m.user_id into other_adult
    from public.family_members m
   where m.family_id = fid and m.member_type = 'adult' and m.user_id <> uid
   limit 1;

  -- D-15: the only adult leaves, so the family goes with everything in it.
  if other_adult is null then
    delete from public.families f where f.id = fid;
    return;
  end if;

  delete from public.events e
   where e.family_id = fid
     and e.created_by = uid
     and e.visibility in ('private', 'shared');

  -- D-15: the owner leaves and the other adult stays, so ownership passes to them.
  if owner_id = uid then
    update public.families f set created_by = other_adult where f.id = fid;
  end if;

  delete from public.family_members m where m.id = my_member;
end;
$$;

revoke execute on function public.leave_family() from public, anon;
grant execute on function public.leave_family() to authenticated;
