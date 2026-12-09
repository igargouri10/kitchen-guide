-- All price observations on canonical keys: Kroger prices plus receipt prices that passed the
-- crowd-trust rules (int_receipt_trust). Untrusted receipt lines never reach this model.
with latest_size as (
    select distinct on (product_id) product_id, size_qty_base, base_unit
    from {{ ref('int_kroger_observations') }}
    where size_qty_base > 0
    order by product_id, observed_date desc
),

receipts as (
    select
        md5('receipt|' || t.line_id::text) as price_id,
        t.product_id,
        t.store_id,
        t.chain,
        t.banner,
        t.region,
        t.observed_date,
        t.price::numeric(10, 2) as price,
        null::numeric(10, 2) as regular_price,
        null::numeric(10, 2) as promo_price,
        s.size_qty_base,
        s.base_unit,
        case when s.size_qty_base > 0 then round(t.price / s.size_qty_base, 6) end as unit_price_per_base,
        null::text as stock_level,
        'receipt'::text as source,
        t.confidence::numeric(4, 3) as confidence
    from {{ ref('int_receipt_trust') }} as t
    left join latest_size as s on s.product_id = t.product_id
    where t.is_trusted
)

select
    price_id, product_id, store_id, chain, banner, region, observed_date, price, regular_price,
    promo_price, size_qty_base, base_unit, unit_price_per_base, stock_level, source, confidence
from {{ ref('int_kroger_observations') }}
union all
select
    price_id, product_id, store_id, chain, banner, region, observed_date, price, regular_price,
    promo_price, size_qty_base, base_unit, unit_price_per_base, stock_level, source, confidence
from receipts
