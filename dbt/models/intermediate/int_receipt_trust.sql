-- Crowd trust (design 3.4). A receipt price counts toward the marts only when:
--   * the uploader is within the 20-receipts-per-day limit (counted per user per upload day), and
--   * at least 2 independent users agree: another user has a price for the same product in the
--     same region within 14 days and within +-15% (symmetric), OR
--   * 1 user + Kroger: a Kroger price for the same product, region and window agrees within +-15%.
-- The image-hash duplicate rule is enforced by a unique index in Postgres, not here.
with ranked as (
    select
        *,
        dense_rank() over (
            partition by user_id, upload_date order by receipt_created_at, receipt_id
        ) as receipt_rank_today
    from {{ ref('stg_receipts__lines') }}
),

in_cap as (
    select * from ranked where receipt_rank_today <= 20
),

other_users as (
    select a.line_id, count(distinct b.user_id) as n_other_users
    from in_cap as a
    join in_cap as b
        on b.product_id = a.product_id
        and b.region is not distinct from a.region
        and b.user_id <> a.user_id
        and abs(b.observed_date - a.observed_date) <= 14
        and abs(a.price - b.price) <= 0.15 * least(a.price, b.price)
    group by a.line_id
),

kroger as (
    select a.line_id, count(*) as n_kroger
    from in_cap as a
    join {{ ref('int_kroger_observations') }} as k
        on k.product_id = a.product_id
        and k.region is not distinct from a.region
        and abs(k.observed_date - a.observed_date) <= 14
        and abs(a.price - k.price) <= 0.15 * least(a.price, k.price)
    group by a.line_id
),

scored as (
    select
        r.*,
        r.receipt_rank_today > 20 as is_over_daily_cap,
        coalesce(o.n_other_users, 0) as n_other_users,
        coalesce(k.n_kroger, 0) as n_kroger
    from ranked as r
    left join other_users as o using (line_id)
    left join kroger as k using (line_id)
)

select
    *,
    case
        when is_over_daily_cap then null
        when n_other_users >= 1 then 'two_users'
        when n_kroger >= 1 then 'user_plus_kroger'
    end as trust_reason,
    (not is_over_daily_cap and (n_other_users >= 1 or n_kroger >= 1)) as is_trusted
from scored
