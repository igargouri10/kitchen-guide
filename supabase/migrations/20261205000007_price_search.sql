-- Product search for the public price explorer. app.price_products() lists at most 1000 products
-- and the mart holds more, so the UI searches by name instead of loading the whole list.
-- Same pattern as 20261204000006: plpgsql, security definer, resolves the dbt-built mart at call
-- time, returns [] when the mart is missing, and exposes only the fields the UI needs.

create or replace function app.price_search(p_query text, p_limit int default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := btrim(coalesce(p_query, ''));
  pattern text;
  result jsonb;
begin
  if length(q) < 2 or length(q) > 60 then
    return '[]'::jsonb;
  end if;
  -- escape LIKE wildcards so the query is matched literally
  pattern := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  -- products seen in the most states first, then shorter (more generic) names: "bread" finds a
  -- loaf before "breaded mozzarella sticks"
  select coalesce(jsonb_agg(p order by (p ->> 'n_regions')::int desc, length(p ->> 'name'), p ->> 'name'), '[]'::jsonb) into result
  from (
    select jsonb_build_object(
             'product_id', m.product_id,
             'name', max(m.product_name),
             'n_regions', count(*),
             'min_price', min(m.cheapest_price),
             'max_price', max(m.cheapest_price),
             'latest_date', max(m.observed_date)) as p
    from marts.mart_cheapest_by_region m
    where m.product_name ilike pattern
    group by m.product_id
    order by count(*) desc, length(max(m.product_name))
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  ) s;
  return result;
exception when undefined_table then
  return '[]'::jsonb;
end;
$$;

revoke all on function app.price_search(text, int) from public;
grant execute on function app.price_search(text, int) to anon, authenticated, service_role;
