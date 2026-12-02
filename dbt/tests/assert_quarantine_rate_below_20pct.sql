-- DQ circuit breaker: if more than 20% of the latest day's prices are quarantined,
-- the source likely changed shape; fail loudly instead of publishing thin marts.
{{ config(severity='error') }}
with latest as (
    select max(observed_date) as d from {{ ref('int_price_flags') }}
)
select
    count(*) filter (where f.dq_reason is not null)::numeric / nullif(count(*), 0) as quarantine_rate
from {{ ref('int_price_flags') }} as f, latest
where f.observed_date = latest.d
having count(*) filter (where f.dq_reason is not null)::numeric / nullif(count(*), 0) > 0.20
