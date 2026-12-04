-- M2 recipe read API: anon reads recipes only through public tables + app.recipe_detail().
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into app.cuisines (slug, name) values ('testcuisine', 'Test Cuisine');
insert into marts.dim_ingredient (name, density_g_per_ml, is_liquid) values ('test flour', 0.507, false);
insert into app.recipes (cuisine_id, slug, title, description, diet_tags, allergens)
select id, 'test-bread', 'Test Bread', 'A test.', array['vegetarian'], array['wheat']
from app.cuisines where slug = 'testcuisine';
insert into app.recipe_steps (recipe_id, step_no, body, timer_minutes)
select id, 1, 'Mix everything together.', 5 from app.recipes where slug = 'test-bread';
insert into app.recipe_ingredients (recipe_id, ingredient_id, qty_base, base_unit, display_unit, note)
select r.id, i.id, 236.588, 'ml', 'cup', 'sifted'
from app.recipes r, marts.dim_ingredient i where r.slug = 'test-bread' and i.name = 'test flour';

set local role anon;
select is((select count(*)::int from app.recipes where slug = 'test-bread'), 1, 'anon reads public recipes');
select is(app.recipe_detail('test-bread') ->> 'title', 'Test Bread', 'anon can call recipe_detail');
select is(app.recipe_detail('test-bread') -> 'ingredients' -> 0 ->> 'name', 'test flour', 'detail includes ingredient names from marts');
select is((app.recipe_detail('test-bread') -> 'ingredients' -> 0 ->> 'density_g_per_ml')::numeric, 0.507, 'detail includes density');
select is((app.recipe_detail('test-bread') -> 'steps' -> 0 ->> 'timer_minutes')::numeric, 5.0, 'detail includes step timer');
select is(app.recipe_detail('no-such-recipe'), null, 'unknown slug returns null');
select throws_ok($$ select * from marts.dim_ingredient $$, '42501', null, 'anon still cannot read marts.dim_ingredient');
reset role;

select throws_ok(
  $$ insert into app.recipes (cuisine_id, slug, title, diet_tags)
     select id, 'bad-tags', 'Bad', array['carnivore'] from app.cuisines where slug = 'testcuisine' $$,
  '23514', null, 'diet_tags restricted to the allowed set');

select * from finish();
rollback;
