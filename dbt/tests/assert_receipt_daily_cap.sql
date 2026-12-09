-- No user may have more than 20 receipts counted toward trust on one upload day.
select user_id, upload_date, count(distinct receipt_id) as n_receipts
from {{ ref('int_receipt_trust') }}
where is_trusted
group by user_id, upload_date
having count(distinct receipt_id) > 20
