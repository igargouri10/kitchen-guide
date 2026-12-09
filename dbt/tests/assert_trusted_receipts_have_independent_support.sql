-- Crowd trust, recomputed independently of the model: every trusted receipt line must have either
-- another user's agreeing price (same product and region, +-15%) or a Kroger price that agrees.
-- Any returned row is a failure.
select t.line_id
from {{ ref('int_receipt_trust') }} as t
where t.is_trusted
  and not exists (
      select 1 from {{ ref('stg_receipts__lines') }} as o
      where o.product_id = t.product_id
        and o.region is not distinct from t.region
        and o.user_id <> t.user_id
        and abs(o.price - t.price) <= 0.15 * least(o.price, t.price)
  )
  and not exists (
      select 1 from {{ ref('int_kroger_observations') }} as k
      where k.product_id = t.product_id
        and k.region is not distinct from t.region
        and abs(k.price - t.price) <= 0.15 * least(k.price, t.price)
  )
