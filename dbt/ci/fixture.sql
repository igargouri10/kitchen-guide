-- Synthetic data for CI (no real Kroger data is committed: ToS).
-- 6 stores; product A priced normally at 5 stores + one 30x outlier (must be quarantined);
-- product B at 4 stores with one promo. Sizes exercise the unit parser.
insert into raw.kroger_locations (location_id, payload)
select 'T' || g, jsonb_build_object('locationId', 'T' || g)
from generate_series(1, 6) g;

insert into marts.dim_store (chain, banner, city, state, external_id)
select 'kroger', 'Kroger', 'Testville', case when g <= 3 then 'OH' else 'GA' end, 'T' || g
from generate_series(1, 6) g;

insert into marts.dim_product (upc, name, size_text) values
  ('0000000000011', 'Test Milk Gallon', '1 gal'),
  ('0000000000022', 'Test Eggs 12ct', '12 ct');

insert into raw.kroger_products (ingest_date, location_id, upc, search_term, payload)
select current_date, 'T' || g, '0000000000011', 'milk',
       jsonb_build_object('upc', '0000000000011', 'description', 'Test Milk Gallon',
         'items', jsonb_build_array(jsonb_build_object(
           'price', jsonb_build_object('regular', case when g = 6 then 99.00 else 3.19 + g * 0.05 end),
           'inventory', jsonb_build_object('stockLevel', 'HIGH'),
           'size', '1 gal', 'soldBy', 'UNIT')))
from generate_series(1, 6) g;

insert into raw.kroger_products (ingest_date, location_id, upc, search_term, payload)
select current_date, 'T' || g, '0000000000022', 'eggs',
       jsonb_build_object('upc', '0000000000022', 'description', 'Test Eggs 12ct',
         'items', jsonb_build_array(jsonb_build_object(
           'price', jsonb_build_object('regular', 4.49,
                                       'promo', case when g = 2 then 3.99 else 0 end),
           'inventory', jsonb_build_object('stockLevel', 'LOW'),
           'size', '12 ct', 'soldBy', 'UNIT')))
from generate_series(1, 4) g;

-- ---------------------------------------------------------------- receipts (M4 crowd trust)
-- Users U1..U5, three extra products, two receipt-created stores in OH.
insert into auth.users (id, aud, role, email, raw_user_meta_data)
select ('f0000000-0000-0000-0000-00000000000' || g)::uuid, 'authenticated', 'authenticated',
       'fixture' || g || '@example.test', '{"age_13_plus":"true"}'::jsonb
from generate_series(1, 5) g;

insert into marts.dim_product (id, upc, name, size_text) values
  ('f1000000-0000-0000-0000-000000000001', '0000000000033', 'Test Rice 1 lb', '1 lb'),
  ('f1000000-0000-0000-0000-000000000002', '0000000000044', 'Test Beans 15 oz', '15 oz'),
  ('f1000000-0000-0000-0000-000000000003', '0000000000055', 'Test Salt 26 oz', '26 oz');

insert into marts.dim_store (id, chain, banner, city, state, external_id) values
  ('f2000000-0000-0000-0000-000000000001', 'testmart', 'Test Mart', 'Testville', 'OH', 'receipt:s1'),
  ('f2000000-0000-0000-0000-000000000002', 'testmart', 'Test Mart', 'Otherville', 'OH', 'receipt:s2');

create function pg_temp.fx_receipt(n int, uid int, prod text, store text, price numeric, at timestamptz)
returns void language sql as $$
  with r as (
    insert into app.receipts (user_id, store_id, purchased_on, image_sha256, status, created_at)
    values (('f0000000-0000-0000-0000-00000000000' || uid)::uuid,
            ('f2000000-0000-0000-0000-00000000000' || store)::uuid, current_date,
            md5(n::text) || md5(n::text || 'x'), 'confirmed', at)
    returning id, user_id)
  insert into app.receipt_lines (receipt_id, user_id, raw_text, product_id, qty, unit_price, total, confidence)
  select id, user_id, 'FIXTURE ' || prod, prod::uuid, 1, price, price, 0.9 from r;
$$;

-- rice: two users agree (2.00 vs 2.10) -> both trusted
select pg_temp.fx_receipt(1, 1, 'f1000000-0000-0000-0000-000000000001', '1', 2.00, now());
select pg_temp.fx_receipt(2, 2, 'f1000000-0000-0000-0000-000000000001', '2', 2.10, now());
-- beans: one user, no Kroger price -> not trusted
select pg_temp.fx_receipt(3, 1, 'f1000000-0000-0000-0000-000000000002', '1', 1.00, now());
-- eggs: one user, Kroger OH eggs 4.49/3.99/4.49 within 15% of 4.30 -> trusted (user + Kroger)
select pg_temp.fx_receipt(4, 3, (select id::text from marts.dim_product where upc = '0000000000022'), '1', 4.30, now());
-- salt: U4 uploads 21 receipts on one UTC day, U5 one agreeing price; U4's 21st is over the cap
select pg_temp.fx_receipt(100 + g, 4, 'f1000000-0000-0000-0000-000000000003', '1', 1.00,
       (date_trunc('day', now() at time zone 'utc') at time zone 'utc') + g * interval '1 minute')
from generate_series(1, 21) g;
select pg_temp.fx_receipt(200, 5, 'f1000000-0000-0000-0000-000000000003', '2', 1.05, now());
