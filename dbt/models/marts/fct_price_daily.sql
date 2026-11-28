-- placeholder: median price per product x chain x region x day (M1)
select price_id, source from {{ ref('int_price_observations') }}
