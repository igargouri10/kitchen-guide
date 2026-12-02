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
