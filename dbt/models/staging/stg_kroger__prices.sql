-- Flatten raw Kroger product JSON into one typed price row per (store, UPC, day).
-- Size strings ("1 gal", "1/2 gal", "16.9 fl oz", "12 ct") are converted to base units (g, ml, each).
with src as (
    select
        id as raw_id,
        ingest_date as observed_date,
        location_id,
        upc,
        search_term,
        payload ->> 'description' as description,
        payload -> 'items' -> 0 as item
    from {{ source('raw', 'kroger_products') }}
),

typed as (
    select
        md5(location_id || '|' || upc || '|' || observed_date::text) as price_id,
        raw_id,
        observed_date,
        location_id,
        upc,
        search_term,
        description,
        (item -> 'price' ->> 'regular')::numeric(10, 2) as regular_price,
        nullif((item -> 'price' ->> 'promo')::numeric(10, 2), 0) as promo_raw,
        item -> 'inventory' ->> 'stockLevel' as stock_level,
        item ->> 'size' as size_text,
        item ->> 'soldBy' as sold_by,
        regexp_match(
            lower(coalesce(item ->> 'size', '')),
            '^\s*(\d+(?:\.\d+)?)(?:\s*/\s*(\d+))?\s*(fl\.?\s?oz|oz|lbs?|gal|qt|pt|ml|ltr|lt|l|kg|g|ct|count|each|dozen|dz)\y'
        ) as m
    from src
),

units as (
    select
        *,
        -- a promo only counts when it is actually below the regular price
        case when promo_raw > 0 and promo_raw < regular_price then promo_raw end as promo_price,
        case
            when m is null then null
            else m[1]::numeric / coalesce(nullif(m[2], '')::numeric, 1)
        end as size_qty,
        case
            when m is null then null
            when m[3] ~ '^fl' then 29.5735
            when m[3] = 'oz' then 28.3495
            when m[3] in ('lb', 'lbs') then 453.592
            when m[3] = 'gal' then 3785.41
            when m[3] = 'qt' then 946.353
            when m[3] = 'pt' then 473.176
            when m[3] = 'ml' then 1
            when m[3] in ('l', 'lt', 'ltr') then 1000
            when m[3] = 'g' then 1
            when m[3] = 'kg' then 1000
            when m[3] in ('dozen', 'dz') then 12
            else 1
        end as unit_factor,
        case
            when m is null then null
            when m[3] ~ '^fl' or m[3] in ('gal', 'qt', 'pt', 'ml', 'l', 'lt', 'ltr') then 'ml'
            when m[3] in ('oz', 'lb', 'lbs', 'g', 'kg') then 'g'
            else 'each'
        end as base_unit
    from typed
)

select
    price_id,
    raw_id,
    observed_date,
    location_id,
    upc,
    search_term,
    description,
    regular_price,
    promo_price,
    coalesce(promo_price, regular_price) as price,
    stock_level,
    sold_by,
    size_text,
    round(size_qty * unit_factor, 3) as size_qty_base,
    base_unit
from units
