-- Confirmed receipt lines, one row per line, with the store's chain and region.
-- Only lines the user confirmed and matched to a canonical product; purchases older than 30 days
-- are stale and ignored. Prices reach this table only through the server's confirm step.
select
    l.id as line_id,
    l.receipt_id,
    l.user_id,
    l.product_id,
    r.store_id,
    ds.chain,
    ds.banner,
    ds.state as region,
    r.purchased_on as observed_date,
    r.created_at as receipt_created_at,
    (r.created_at at time zone 'utc')::date as upload_date,
    l.unit_price as price,
    l.qty,
    l.confidence
from {{ source('app', 'receipt_lines') }} as l
join {{ source('app', 'receipts') }} as r
    on r.id = l.receipt_id and r.user_id = l.user_id
join {{ source('marts', 'dim_store') }} as ds
    on ds.id = r.store_id
where r.status = 'confirmed'
    and l.product_id is not null
    and l.unit_price > 0
    and r.purchased_on between current_date - 30 and current_date + 1
