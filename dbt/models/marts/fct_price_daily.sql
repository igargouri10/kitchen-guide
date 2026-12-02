-- Median price per product x chain x region x day, quarantined rows excluded.
select
    md5(product_id::text || '|' || chain || '|' || coalesce(region, '??') || '|' || observed_date::text)
        as price_day_id,
    product_id,
    chain,
    region,
    observed_date,
    percentile_cont(0.5) within group (order by price)::numeric(10, 2) as median_price,
    min(price) as min_price,
    max(price) as max_price,
    percentile_cont(0.5) within group (order by unit_price_per_base)::numeric(14, 6)
        as median_unit_price,
    max(base_unit) as base_unit,
    count(*) as n_observations,
    count(*) filter (where promo_price is not null) as n_on_promo
from {{ ref('int_price_flags') }}
where dq_reason is null
group by product_id, chain, region, observed_date
