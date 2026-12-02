-- All price observations on canonical keys. Receipt prices are unioned in M3 (crowd-trust rules).
select
    p.price_id,
    dp.id as product_id,
    ds.id as store_id,
    ds.chain,
    ds.banner,
    ds.state as region,
    p.observed_date,
    p.price,
    p.regular_price,
    p.promo_price,
    p.size_qty_base,
    p.base_unit,
    case when p.size_qty_base > 0 then round(p.price / p.size_qty_base, 6) end as unit_price_per_base,
    p.stock_level,
    'kroger_api'::text as source,
    1.0::numeric(4, 3) as confidence
from {{ ref('stg_kroger__prices') }} as p
join {{ source('marts', 'dim_store') }} as ds
    on ds.chain = 'kroger' and ds.external_id = p.location_id
join {{ source('marts', 'dim_product') }} as dp
    on dp.upc = p.upc
