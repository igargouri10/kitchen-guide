-- Input constraints enforced by the database, not just by app validation (design 6 #5, 7).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, aud, role, email, raw_user_meta_data)
values ('cccccccc-0000-0000-0000-00000000000c','authenticated','authenticated','c@example.test', '{"age_13_plus":"true"}');
insert into app.cuisines (id, slug, name) values ('dddddddd-0000-0000-0000-00000000000d','test-constraints','Test Constraints');
insert into app.recipes (id, cuisine_id, slug, title)
values ('eeeeeeee-0000-0000-0000-00000000000e','dddddddd-0000-0000-0000-00000000000d','pasta','Pasta');

select throws_ok(
  $$ insert into app.pantry_items (user_id, label, qty_base, base_unit, added_via)
     values ('cccccccc-0000-0000-0000-00000000000c','x',-1,'g','typed') $$,
  '23514', null, 'qty_base = -1 rejected');

select throws_ok(
  $$ insert into app.pantry_items (user_id, label, qty_base, base_unit, added_via)
     values ('cccccccc-0000-0000-0000-00000000000c','x',0,'g','typed') $$,
  '23514', null, 'qty_base = 0 rejected');

select throws_ok(
  $$ insert into app.pantry_items (user_id, label, qty_base, base_unit, added_via)
     values ('cccccccc-0000-0000-0000-00000000000c','x',1000000,'g','typed') $$,
  '23514', null, 'absurd qty_base rejected');

select throws_ok(
  $$ insert into app.recipe_steps (recipe_id, step_no, body, photo_url)
     values ('eeeeeeee-0000-0000-0000-00000000000e',1,'Boil water','https://example.test/p.jpg') $$,
  '23514', null, 'photo without alt text rejected');

select lives_ok(
  $$ insert into app.recipe_steps (recipe_id, step_no, body, photo_url, photo_alt)
     values ('eeeeeeee-0000-0000-0000-00000000000e',2,'Boil water','https://example.test/p.jpg','A pot of boiling water') $$,
  'photo with alt text accepted');

select throws_ok(
  $$ insert into app.recipe_steps (recipe_id, step_no, body, yt_start_s)
     values ('eeeeeeee-0000-0000-0000-00000000000e',3,'Stir',-5) $$,
  '23514', null, 'negative yt_start_s rejected');

select throws_ok(
  $$ insert into app.user_prefs (user_id, unit_system)
     values ('cccccccc-0000-0000-0000-00000000000c','imperial') $$,
  '23514', null, 'unknown unit_system rejected');

select * from finish();
rollback;
