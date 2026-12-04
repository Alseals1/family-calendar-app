-- T08: public.create_invitation(email) and public.accept_invitation(token, display_name, color)
-- (PRD FAM-2, FAM-3, FAM-6, D-02, D-06). Proves both functions are security definer with a
-- pinned search_path and are callable by authenticated only; that only the SHA-256 hash of
-- the token is stored; every refusal (by SQLSTATE and message); that a re-invite rotates
-- the link; and that a successful accept adds the caller as an adult and marks the
-- invitation accepted. The RLS cases already in 07_rls_family_tables are not repeated;
-- this file adds who cannot see or revoke invitations made through the RPC.
--
-- People (made up): alex owns F1 and is its only adult; casey and dana are the two
-- adults of F2; sam, jordan and riley have no family.
--
-- Raw tokens are kept in transaction-local settings (`t.*`) so later steps can use them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(60);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'alex@example.test', '{"full_name":"Alex Example"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'casey@example.test', '{"full_name":"Casey Example"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'dana@example.test', '{"full_name":"Dana Example"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'sam@example.test', '{"full_name":"Sam Example"}'),
  ('00000000-0000-0000-0000-0000000000a5', 'jordan@example.test', '{"full_name":"Jordan Example"}'),
  ('00000000-0000-0000-0000-0000000000a6', 'riley@example.test', '{"full_name":"Riley Example"}');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000f1', 'Example Family One', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000f2', 'Example Family Two', '00000000-0000-0000-0000-0000000000a2');
insert into public.family_members (family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', 'Alex', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a2', 'Casey', 'adult', '#2563eb'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a3', 'Dana', 'adult', '#16a34a');

-- Made-up tokens for rows inserted directly (expired, or in a full family).
select set_config('t.expired', repeat('e', 64), true);
select set_config('t.expired_status', repeat('d', 64), true);
select set_config('t.full', repeat('f', 64), true);
insert into public.family_invitations (family_id, invited_email, invited_by, invitation_token_hash, status, expires_at) values
  ('00000000-0000-0000-0000-0000000000f1', 'riley@example.test', '00000000-0000-0000-0000-0000000000a1',
   encode(sha256(convert_to(current_setting('t.expired'), 'UTF8')), 'hex'), 'pending', now() - interval '1 minute'),
  ('00000000-0000-0000-0000-0000000000f1', 'riley@example.test', '00000000-0000-0000-0000-0000000000a1',
   encode(sha256(convert_to(current_setting('t.expired_status'), 'UTF8')), 'hex'), 'expired', now() + interval '1 day'),
  ('00000000-0000-0000-0000-0000000000f2', 'jordan@example.test', '00000000-0000-0000-0000-0000000000a2',
   encode(sha256(convert_to(current_setting('t.full'), 'UTF8')), 'hex'), 'pending', now() + interval '1 day');

-- Decoys: unrelated rows like the ones E2E and integration runs leave on the shared stack.
-- Assertions run as postgres must ignore them.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000de0a1', 'decoy@example.test', '{"full_name":"Decoy Example"}');
insert into public.families (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000de0f1', 'Decoy Family', '00000000-0000-0000-0000-0000000de0a1');
insert into public.family_members (id, family_id, user_id, member_name, member_type, calendar_color) values
  ('00000000-0000-0000-0000-0000000de0b1', '00000000-0000-0000-0000-0000000de0f1', '00000000-0000-0000-0000-0000000de0a1', 'Decoy', 'adult', '#0d0d0d');
insert into public.family_invitations (id, family_id, invited_email, invited_by, invitation_token_hash, status, expires_at) values
  ('00000000-0000-0000-0000-0000000de0d1', '00000000-0000-0000-0000-0000000de0f1', 'sam@example.test', '00000000-0000-0000-0000-0000000de0a1', repeat('7', 64), 'pending',
   now() + interval '1 day');

-- ---------------------------------------------------------------------------
-- Shape and privileges
-- ---------------------------------------------------------------------------
select has_function('public', 'create_invitation', array['text'], 'create_invitation exists');
select function_returns('public', 'create_invitation', array['text'], 'text', 'create_invitation returns text');
select has_function('public', 'accept_invitation', array['text', 'text', 'text'], 'accept_invitation exists');
select function_returns('public', 'accept_invitation', array['text', 'text', 'text'], 'uuid',
  'accept_invitation returns a uuid');
select is(
  (select bool_and(prosecdef) from pg_proc
    where oid in ('public.create_invitation(text)'::regprocedure,
                  'public.accept_invitation(text,text,text)'::regprocedure)),
  true, 'both functions are security definer');
select ok(
  (select bool_and(proconfig @> array['search_path=""']) from pg_proc
    where oid in ('public.create_invitation(text)'::regprocedure,
                  'public.accept_invitation(text,text,text)'::regprocedure)),
  'both functions pin search_path to empty');
select is(has_function_privilege('authenticated', 'public.create_invitation(text)', 'execute'),
  true, 'authenticated can execute create_invitation');
select is(has_function_privilege('authenticated', 'public.accept_invitation(text,text,text)', 'execute'),
  true, 'authenticated can execute accept_invitation');
select is(has_function_privilege('anon', 'public.create_invitation(text)', 'execute'),
  false, 'anon cannot execute create_invitation');
select is(has_function_privilege('anon', 'public.accept_invitation(text,text,text)', 'execute'),
  false, 'anon cannot execute accept_invitation');
select is(
  (select exists (
     select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
     where p.oid in ('public.create_invitation(text)'::regprocedure,
                     'public.accept_invitation(text,text,text)'::regprocedure)
       and a.grantee = 0)),
  false, 'PUBLIC cannot execute either function');

-- ---------------------------------------------------------------------------
-- alex invites sam: a raw token comes back, only its hash is stored
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$select set_config('t.sam1', public.create_invitation('  Sam@Example.test '), true)$$,
  'alex invites sam');
select matches(current_setting('t.sam1'), '^[0-9a-f]{64}$', 'the token is 64 lowercase hex characters');

reset role;
select results_eq(
  $$select family_id, invited_email::text, invited_by, status, accepted_at is null
    from public.family_invitations where invited_email = 'sam@example.test'
      and family_id = '00000000-0000-0000-0000-0000000000f1'$$,
  $$values ('00000000-0000-0000-0000-0000000000f1'::uuid, 'sam@example.test'::text,
            '00000000-0000-0000-0000-0000000000a1'::uuid, 'pending'::text, true)$$,
  'the invitation is pending in F1, from alex, for the trimmed lowercase email');
select ok(
  (select expires_at between now() + interval '7 days' - interval '1 minute'
                         and now() + interval '7 days' + interval '1 minute'
    from public.family_invitations where invited_email = 'sam@example.test' and family_id = '00000000-0000-0000-0000-0000000000f1'),
  'the invitation expires in 7 days');
select is(
  (select invitation_token_hash from public.family_invitations
    where invited_email = 'sam@example.test' and family_id = '00000000-0000-0000-0000-0000000000f1'),
  encode(sha256(convert_to(current_setting('t.sam1'), 'UTF8')), 'hex'),
  'the stored hash is the lowercase hex SHA-256 of the token');
select ok(
  not exists (select 1 from public.family_invitations i
               where row_to_json(i)::text like '%' || current_setting('t.sam1') || '%'),
  'the raw token is stored in no column');

-- ---------------------------------------------------------------------------
-- A re-invite rotates the link
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$select set_config('t.sam2', public.create_invitation('sam@example.test'), true)$$,
  'alex invites sam again');
select isnt(current_setting('t.sam2'), current_setting('t.sam1'), 'the second link has a new token');
reset role;
select results_eq(
  $$select status, invitation_token_hash = encode(sha256(convert_to(current_setting('t.sam2'), 'UTF8')), 'hex')
    from public.family_invitations where invited_email = 'sam@example.test' and family_id = '00000000-0000-0000-0000-0000000000f1'
    order by created_at, status$$,
  $$values ('pending'::text, true), ('revoked'::text, false)$$,
  'the old invitation is revoked and only the new one is pending');

-- ---------------------------------------------------------------------------
-- create_invitation refusals
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.create_invitation('')$$, '22023', 'invalid_email',
  'an empty email is refused');
select throws_ok($$select public.create_invitation('   ')$$, '22023', 'invalid_email',
  'a blank email is refused');
select throws_ok($$select public.create_invitation('not-an-email')$$, '22023', 'invalid_email',
  'a malformed email is refused');
select throws_ok($$select public.create_invitation(null)$$, '22023', 'invalid_email',
  'a null email is refused');
select throws_ok($$select public.create_invitation('ALEX@example.test')$$, 'P0001', 'already_member',
  'alex cannot invite his own email, in any case');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select throws_ok($$select public.create_invitation('riley@example.test')$$, 'P0001', 'family_full',
  'casey cannot invite: F2 already has 2 adults');
select throws_ok($$select public.create_invitation('dana@example.test')$$, 'P0001', 'family_full',
  'casey cannot re-invite dana: F2 is full (checked before membership)');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}';
select throws_ok($$select public.create_invitation('riley@example.test')$$, '42501', 'not_family_adult',
  'jordan, in no family, cannot invite');

set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$select public.create_invitation('riley@example.test')$$, '42501', 'not authenticated',
  'a token with no sub cannot invite');
reset role;

set local role anon;
select throws_ok($$select public.create_invitation('riley@example.test')$$, '42501', null,
  'anon cannot invite');
reset role;

select is(
  (select count(*)::int from public.family_invitations
    where status = 'pending' and family_id in ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f2')),
  3, 'the refused calls created no invitation (sam, the expired riley row and jordan''s F2 row)');

-- ---------------------------------------------------------------------------
-- Who cannot see or revoke invitations made through the RPC
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is_empty(
  $$select id from public.family_invitations where family_id = '00000000-0000-0000-0000-0000000000f1'$$,
  'casey (F2) sees none of F1''s invitations');
select is_empty(
  $$update public.family_invitations set status = 'revoked'
    where invited_email = 'sam@example.test' returning id$$,
  'casey (F2) cannot revoke sam''s F1 invitation');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select is_empty('select id from public.family_invitations',
  'sam, the invitee, cannot read invitations (not yet an adult of F1)');
select throws_ok(
  $$insert into public.family_invitations (family_id, invited_email, invited_by, invitation_token_hash)
    values ('00000000-0000-0000-0000-0000000000f1', 'sam2@example.test',
            '00000000-0000-0000-0000-0000000000a4', repeat('a', 64))$$,
  '42501', null, 'sam cannot insert an invitation directly');
reset role;

-- ---------------------------------------------------------------------------
-- accept_invitation refusals, in the order the function checks them
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select throws_ok($$select public.accept_invitation(repeat('0', 64), 'Sam', '#16a34a')$$,
  'P0001', 'invitation_not_found', 'an unknown token is refused');
select throws_ok($$select public.accept_invitation('not-a-token', 'Sam', '#16a34a')$$,
  'P0001', 'invitation_not_found', 'a malformed token is refused');
select throws_ok($$select public.accept_invitation(null, 'Sam', '#16a34a')$$,
  'P0001', 'invitation_not_found', 'a null token is refused');
select throws_ok($$select public.accept_invitation(current_setting('t.sam1'), 'Sam', '#16a34a')$$,
  'P0001', 'invitation_revoked', 'the rotated (revoked) link is refused');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}';
select throws_ok($$select public.accept_invitation(current_setting('t.sam2'), 'Jordan', '#16a34a')$$,
  'P0001', 'invitation_wrong_email', 'jordan cannot accept sam''s invitation');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated"}';
select throws_ok($$select public.accept_invitation(current_setting('t.expired'), 'Riley', '#16a34a')$$,
  'P0001', 'invitation_expired', 'a pending invitation past expires_at is refused');
select throws_ok($$select public.accept_invitation(current_setting('t.expired_status'), 'Riley', '#16a34a')$$,
  'P0001', 'invitation_expired', 'an invitation with status expired is refused');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}';
select throws_ok($$select public.accept_invitation(current_setting('t.full'), 'Jordan', '#16a34a')$$,
  'P0001', 'family_full', 'jordan cannot join F2: it already has 2 adults');

-- alex invites dana, who is already in F2.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$select set_config('t.dana', public.create_invitation('dana@example.test'), true)$$,
  'alex can invite dana, who belongs to another family');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.accept_invitation(current_setting('t.dana'), 'Dana', '#16a34a')$$,
  'P0001', 'already_in_family', 'dana cannot accept: she is already in a family');

-- alex revokes dana's invitation through the column-limited RLS update.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select isnt_empty(
  $$update public.family_invitations set status = 'revoked'
    where invited_email = 'dana@example.test' and status = 'pending' returning id$$,
  'alex can revoke dana''s pending invitation');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.accept_invitation(current_setting('t.dana'), 'Dana', '#16a34a')$$,
  'P0001', 'invitation_revoked', 'a revoked link is refused');

-- Bad input from the right person is refused by the table checks and changes nothing.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select throws_ok($$select public.accept_invitation(current_setting('t.sam2'), '   ', '#16a34a')$$,
  '23514', null, 'a blank display name is refused');
select throws_ok($$select public.accept_invitation(current_setting('t.sam2'), 'Sam', '#ZZZZZZ')$$,
  '23514', null, 'a color that is not hex is refused');

set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$select public.accept_invitation(current_setting('t.sam2'), 'Sam', '#16a34a')$$,
  '42501', 'not authenticated', 'a token with no sub cannot accept');
reset role;

set local role anon;
select throws_ok($$select public.accept_invitation(current_setting('t.sam2'), 'Sam', '#16a34a')$$,
  '42501', null, 'anon cannot accept');
reset role;

select is(
  (select status from public.family_invitations
    where invitation_token_hash = encode(sha256(convert_to(current_setting('t.sam2'), 'UTF8')), 'hex')),
  'pending', 'sam''s invitation is still pending after the refused calls');

-- ---------------------------------------------------------------------------
-- sam accepts
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select is(
  public.accept_invitation(current_setting('t.sam2'), '  Sam  ', '#16a34a'),
  '00000000-0000-0000-0000-0000000000f1'::uuid,
  'sam accepts and gets F1''s id back');
reset role;

select results_eq(
  $$select family_id, member_type, member_name, calendar_color
    from public.family_members where user_id = '00000000-0000-0000-0000-0000000000a4'$$,
  $$values ('00000000-0000-0000-0000-0000000000f1'::uuid, 'adult'::text, 'Sam'::text, '#16a34a'::text)$$,
  'sam is an adult of F1 with the trimmed name and chosen color');
select results_eq(
  $$select status, accepted_at is not null from public.family_invitations
    where invitation_token_hash = encode(sha256(convert_to(current_setting('t.sam2'), 'UTF8')), 'hex')$$,
  $$values ('accepted'::text, true)$$,
  'the invitation is accepted with accepted_at set');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select throws_ok($$select public.accept_invitation(current_setting('t.sam2'), 'Sam', '#16a34a')$$,
  'P0001', 'invitation_used', 'the link cannot be used twice');
select is(
  (select count(*)::int from public.family_members
    where family_id = '00000000-0000-0000-0000-0000000000f1' and member_type = 'adult'),
  2, 'sam now sees both adults of F1');

-- F1 is now full.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.create_invitation('riley@example.test')$$, 'P0001', 'family_full',
  'alex cannot invite a third adult');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}';
select throws_ok($$select public.create_invitation('alex@example.test')$$, 'P0001', 'family_full',
  'sam, now an adult of a full family, cannot invite');
reset role;

select is(
  (select count(*)::int from public.family_members where user_id in
    ('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000a6')),
  0, 'jordan and riley joined no family');

select * from finish();
rollback;
