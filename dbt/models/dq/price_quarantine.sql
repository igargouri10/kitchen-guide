-- Rows excluded from marts, with the reason (design 3.4). Rebuilt every run.
select
    price_id,
    product_id,
    store_id,
    chain,
    region,
    observed_date,
    price,
    median_price,
    median_ratio,
    zscore,
    dq_reason,
    now() as flagged_at
from {{ ref('int_price_flags') }}
where dq_reason is not null
