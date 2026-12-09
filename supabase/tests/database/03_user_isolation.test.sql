-- User A must not read or modify user B's pantry_items.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, aud, role, email, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-00000000000a','authenticated','authenticated','a@example.test', '{"age_13_plus":"true"}'),
 ('bbbbbbbb-0000-0000-0000-00000000000b','authenticated','authenticated','b@example.test', '{"age_13_plus":"true"}');
insert into app.pantry_items (id, user_id, label, qty_base, base_unit, added_via) values
 ('11111111-0000-0000-0000-00000000000a','aaaaaaaa-0000-0000-0000-00000000000a','rice',500,'g','typed'),
 ('22222222-0000-0000-0000-00000000000b','bbbbbbbb-0000-0000-0000-00000000000b','flour',1000,'g','typed');

-- act as user A
set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-00000000000a', true);
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is((select count(*)::int from app.pantry_items), 1, 'A sees only own pantry rows');
select is((select count(*)::int from app.pantry_items where user_id = 'bbbbbbbb-0000-0000-0000-00000000000b'), 0,
          'A cannot read B rows');

with u as (update app.pantry_items set qty_base = 1 where id = '22222222-0000-0000-0000-00000000000b' returning 1)
select is((select count(*)::int from u), 0, 'A update of B row affects 0 rows');

with d as (delete from app.pantry_items where id = '22222222-0000-0000-0000-00000000000b' returning 1)
select is((select count(*)::int from d), 0, 'A delete of B row affects 0 rows');

select throws_ok(
  $$ insert into app.pantry_items (user_id, label, qty_base, base_unit, added_via)
     values ('bbbbbbbb-0000-0000-0000-00000000000b','evil',1,'g','typed') $$,
  '42501', null, 'A cannot insert a row owned by B');

select throws_ok(
  $$ update app.pantry_items set user_id = 'bbbbbbbb-0000-0000-0000-00000000000b'
     where id = '11111111-0000-0000-0000-00000000000a' $$,
  '42501', null, 'A cannot hand own row to B');

reset role;
select is((select qty_base from app.pantry_items where id = '22222222-0000-0000-0000-00000000000b'), 1000.000,
          'B row unchanged');

select * from finish();
rollback;
