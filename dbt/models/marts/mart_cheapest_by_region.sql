-- Feeds the "where is it cheapest" UI: latest day per product x region, cheapest store first.
-- Single pass with window functions (no self-joins) so it stays fast as history grows.
with clean as (
    select
        *,
        coalesce(region, '??') as region_key,
        max(observed_date) over (partition by product_id, coalesce(region, '??')) as latest_date
    from {{ ref('int_price_flags') }}
    where dq_reason is null
),

today as (
    select * from clean where observed_date = latest_date
),

ranked as (
    select
        *,
        row_number() over (partition by product_id, region_key order by price, store_id) as price_rank,
        count(*) over (partition by product_id, region_key) as n_stores
    from today
),

region_median as (
    select
        product_id,
        region_key,
        percentile_cont(0.5) within group (order by price) as region_median_price
    from today
    group by product_id, region_key
)

select
    md5(r.product_id::text || '|' || r.region_key) as cheapest_id,
    r.product_id,
    dp.name as product_name,
    dp.upc,
    r.region,
    r.observed_date,
    r.store_id,
    r.chain,
    r.banner,
    r.price as cheapest_price,
    r.promo_price is not null as is_promo,
    rm.region_median_price::numeric(10, 2) as region_median_price,
    round((rm.region_median_price - r.price)::numeric, 2) as savings_vs_median,
    r.unit_price_per_base,
    r.base_unit,
    r.n_stores
from ranked as r
join region_median as rm
    on rm.product_id = r.product_id and rm.region_key = r.region_key
join {{ source('marts', 'dim_product') }} as dp on dp.id = r.product_id
where r.price_rank = 1
