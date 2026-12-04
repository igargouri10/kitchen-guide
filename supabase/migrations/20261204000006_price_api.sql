-- Read-only price API for the public demo ("where is it cheapest").
-- marts stays unexposed: anon reads prices only through these two functions, which return the
-- fields the UI needs. They are plpgsql so they resolve marts.mart_cheapest_by_region at call
-- time: dbt drops and recreates that table on every build, and a missing table returns [].

create or replace function app.price_products()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare result jsonb;
begin
  select coalesce(jsonb_agg(p order by p ->> 'name'), '[]'::jsonb) into result
  from (
    select jsonb_build_object(
             'product_id', m.product_id,
             'name', max(m.product_name),
             'n_regions', count(*),
             'min_price', min(m.cheapest_price),
             'max_price', max(m.cheapest_price),
             'latest_date', max(m.observed_date)) as p
    from marts.mart_cheapest_by_region m
    group by m.product_id
    limit 1000
  ) s;
  return result;
exception when undefined_table then
  return '[]'::jsonb;
end;
$$;

create or replace function app.cheapest_by_region(p_product_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
           'region', m.region,
           'chain', m.chain,
           'banner', m.banner,
           'city', s.city,
           'cheapest_price', m.cheapest_price,
           'region_median_price', m.region_median_price,
           'savings_vs_median', m.savings_vs_median,
           'is_promo', m.is_promo,
           'n_stores', m.n_stores,
           'observed_date', m.observed_date,
           'unit_price_per_base', m.unit_price_per_base,
           'base_unit', m.base_unit)
         order by m.cheapest_price, m.region), '[]'::jsonb)
    into result
  from marts.mart_cheapest_by_region m
  left join marts.dim_store s on s.id = m.store_id
  where m.product_id = p_product_id;
  return result;
exception when undefined_table then
  return '[]'::jsonb;
end;
$$;

revoke all on function app.price_products() from public;
revoke all on function app.cheapest_by_region(uuid) from public;
grant execute on function app.price_products() to anon, authenticated, service_role;
grant execute on function app.cheapest_by_region(uuid) to anon, authenticated, service_role;
