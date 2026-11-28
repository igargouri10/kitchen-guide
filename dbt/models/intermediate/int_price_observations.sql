-- placeholder: union of kroger + receipt prices (M1)
select price_id, source from {{ ref('stg_kroger__prices') }}
