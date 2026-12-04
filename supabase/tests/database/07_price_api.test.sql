-- Price read API: anon gets prices only through app.price_products() / app.cheapest_by_region().
-- CI runs this file twice: before dbt (no mart yet: the functions must return []) and after
-- `dbt build` on the fixture (mart exists: the functions must return real rows).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create temp table built on commit drop as
  select to_regclass('marts.mart_cheapest_by_region') is not null as yes;
grant select on built to anon;

set local role anon;
select is(jsonb_typeof(app.price_products()), 'array', 'anon can call price_products');
select is(app.cheapest_by_region('00000000-0000-0000-0000-000000000000'), '[]'::jsonb,
  'unknown product returns an empty list');

select case when (select yes from built) then
  ok(jsonb_array_length(app.price_products()) > 0, 'price_products returns the fixture products')
else
  is(app.price_products(), '[]'::jsonb, 'price_products returns [] before the mart is built')
end;

select case when (select yes from built) then
  ok(((app.cheapest_by_region(((app.price_products() -> 0) ->> 'product_id')::uuid) -> 0)
       ->> 'cheapest_price')::numeric > 0, 'cheapest_by_region returns a positive price')
else
  skip('mart not built yet', 1)
end;

select case when (select yes from built) then
  ok(((app.cheapest_by_region(((app.price_products() -> 0) ->> 'product_id')::uuid) -> 0)
       ->> 'region') is not null, 'cheapest_by_region rows carry a region')
else
  skip('mart not built yet', 1)
end;
select is(app.price_search('m'), '[]'::jsonb, 'price_search ignores one-letter queries');
select is(app.price_search('%%'), '[]'::jsonb, 'price_search treats % literally');
select case when (select yes from built) then
  is((app.price_search('milk') -> 0) ->> 'name', 'Test Milk Gallon', 'price_search finds a product by name')
else
  is(app.price_search('milk'), '[]'::jsonb, 'price_search returns [] before the mart is built')
end;
select case when (select yes from built) then
  is(jsonb_array_length(app.price_search('test', 1)), 1, 'price_search honors the limit')
else
  skip('mart not built yet', 1)
end;
select case when (select yes from built) then
  throws_ok('select * from marts.mart_cheapest_by_region', '42501', null,
            'anon still cannot read the mart directly')
else
  skip('mart not built yet', 1)
end;
reset role;

select * from finish();
rollback;
