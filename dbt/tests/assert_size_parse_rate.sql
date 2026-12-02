-- Unit conversion coverage: warn if fewer than 70% of rows got a base-unit size.
{{ config(severity='warn') }}
select count(*) filter (where size_qty_base is null)::numeric / nullif(count(*), 0) as unparsed_rate
from {{ ref('stg_kroger__prices') }}
having count(*) filter (where size_qty_base is null)::numeric / nullif(count(*), 0) > 0.30
