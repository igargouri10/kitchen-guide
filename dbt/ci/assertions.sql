-- Post-build expectations on the fixture. Any returned row = failure.
select 'outlier not quarantined' as failure
where not exists (select 1 from dq.price_quarantine where price = 99.00 and dq_reason = 'outside_median_band')
union all
select 'outlier leaked into marts'
where exists (select 1 from marts.fct_price_daily where max_price >= 99)
union all
select 'gallon not converted to ml'
where not exists (select 1 from staging.stg_kroger__prices where size_text = '1 gal' and base_unit = 'ml' and size_qty_base = 3785.410)
union all
select 'promo not applied'
where not exists (select 1 from staging.stg_kroger__prices where promo_price = 3.99 and price = 3.99)
union all
select 'cheapest mart missing a region'
where (select count(distinct region) from marts.mart_cheapest_by_region) <> 2
union all
select 'dbt table without forced RLS: ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('marts', 'dq') and c.relkind = 'r' and not c.relforcerowsecurity;
