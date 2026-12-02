-- Data-quality layers 2 and 3 (design 3.4):
--   semantic: price > 0 and within 0.2x-5x of the product's 30-day median
--   anomaly:  rolling 30-day z-score per product x chain, |z| > 3 with >= 5 observations
with obs as (
    select * from {{ ref('int_price_observations') }}
),

med as (
    select
        product_id,
        percentile_cont(0.5) within group (order by price) as median_price
    from obs
    where observed_date >= current_date - 30
    group by product_id
),

stats as (
    select
        o.*,
        m.median_price,
        avg(o.price) over w as rolling_mean,
        stddev_samp(o.price) over w as rolling_sd,
        count(*) over w as rolling_n
    from obs as o
    left join med as m using (product_id)
    window w as (
        partition by o.product_id, o.chain
        order by o.observed_date
        range between interval '30 days' preceding and current row
    )
)

select
    *,
    round((price / nullif(median_price, 0))::numeric, 4) as median_ratio,
    case
        when rolling_n >= 5 and rolling_sd > 0
            then round(((price - rolling_mean) / rolling_sd)::numeric, 3)
    end as zscore,
    case
        when price <= 0 then 'non_positive_price'
        when median_price > 0 and (price / median_price < 0.2 or price / median_price > 5)
            then 'outside_median_band'
        when rolling_n >= 5 and rolling_sd > 0 and abs((price - rolling_mean) / rolling_sd) > 3
            then 'zscore_gt_3'
    end as dq_reason
from stats
