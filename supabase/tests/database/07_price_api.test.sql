-- Price read API: anon gets prices only through app.price_products() / app.cheapest_by_region().
-- Runs after `dbt build` in CI, so marts.mart_cheapest_by_region exists.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select has_table('marts', 'mart_cheapest_by_region', 'dbt built the cheapest-by-region mart');

set local role anon;
select is(jsonb_typeof(app.price_products()), 'array', 'anon can call price_products');
select ok(jsonb_array_length(app.price_products()) > 0, 'price_products returns the fixture products');
select is(
  jsonb_typeof(app.cheapest_by_region(((app.price_products() -> 0) ->> 'product_id')::uuid)),
  'array', 'anon can call cheapest_by_region');
select ok(
  ((app.cheapest_by_region(((app.price_products() -> 0) ->> 'product_id')::uuid) -> 0) ->> 'cheapest_price')::numeric > 0,
  'cheapest_by_region returns a positive price');
select is(app.cheapest_by_region('00000000-0000-0000-0000-000000000000'), '[]'::jsonb,
  'unknown product returns an empty list');
select throws_ok($$ select * from marts.mart_cheapest_by_region $$, '42501', null,
  'anon still cannot read the mart directly');
reset role;

select * from finish();
rollback;
