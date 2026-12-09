-- Receipt-sourced observations in the marts input must all come from trusted lines.
select o.price_id
from {{ ref('int_price_observations') }} as o
where o.source = 'receipt'
  and not exists (
      select 1 from {{ ref('int_receipt_trust') }} as t
      where md5('receipt|' || t.line_id::text) = o.price_id and t.is_trusted
  )
