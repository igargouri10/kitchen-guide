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
select 'single-user receipt without Kroger match was trusted'
where exists (select 1 from staging.int_receipt_trust t join marts.dim_product p on p.id = t.product_id
              where p.name = 'Test Beans 15 oz' and t.is_trusted)
   or exists (select 1 from marts.fct_price_daily f join marts.dim_product p on p.id = f.product_id
              where p.name = 'Test Beans 15 oz')
union all
select 'two agreeing users not trusted'
where (select count(*) from staging.int_receipt_trust t join marts.dim_product p on p.id = t.product_id
       where p.name = 'Test Rice 1 lb' and t.is_trusted and t.trust_reason = 'two_users') <> 2
   or not exists (select 1 from marts.fct_price_daily f join marts.dim_product p on p.id = f.product_id
                  where p.name = 'Test Rice 1 lb' and f.n_observations = 2 and f.median_price = 2.05)
union all
select 'user + Kroger receipt not trusted'
where not exists (select 1 from staging.int_receipt_trust t
                  where t.user_id = 'f0000000-0000-0000-0000-000000000003' and t.trust_reason = 'user_plus_kroger')
union all
select 'daily cap of 20 receipts not enforced'
where (select count(*) from staging.int_receipt_trust where user_id = 'f0000000-0000-0000-0000-000000000004' and is_trusted) <> 20
   or (select count(*) from staging.int_receipt_trust where user_id = 'f0000000-0000-0000-0000-000000000004' and is_over_daily_cap) <> 1
union all
select 'receipt observations missing from the price union'
where (select count(*) from staging.int_price_observations where source = 'receipt') <> 24
union all
select 'dbt table without forced RLS: ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('marts', 'dq') and c.relkind = 'r' and not c.relforcerowsecurity;
