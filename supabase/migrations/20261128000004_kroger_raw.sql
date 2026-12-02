-- M1: landing tables for the Kroger ingestion job.
-- Ownership split:
--   * marts.dim_store / marts.dim_product stay migration-owned (app tables hold FKs to them);
--     the ingestion job upserts them.
--   * dbt owns the derived tables (marts.fct_*, marts.mart_*, dq.price_quarantine).

-- ---------------------------------------------------------------- dims: natural keys for upserts
alter table marts.dim_store
  add constraint dim_store_chain_external_id_key unique (chain, external_id);

alter table marts.dim_product
  add column if not exists brand text,
  add column if not exists size_text text check (size_text is null or length(size_text) <= 100);

-- ---------------------------------------------------------------- raw landing
create table raw.kroger_locations (
  location_id text primary key check (location_id ~ '^[0-9A-Za-z]{1,20}$'),
  payload jsonb not null,
  ingested_at timestamptz not null default now()
);

create table raw.kroger_products (
  id bigint generated always as identity primary key,
  ingest_date date not null,
  location_id text not null references raw.kroger_locations(location_id),
  upc text not null check (upc ~ '^[0-9]{8,14}$'),
  search_term text not null,
  payload jsonb not null,
  ingested_at timestamptz not null default now(),
  -- idempotent daily load (design 3.1)
  unique (location_id, upc, ingest_date)
);
create index on raw.kroger_products (ingest_date);

create table raw.ingest_runs (
  id bigint generated always as identity primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  api_calls int not null default 0 check (api_calls >= 0),
  rows_written int not null default 0 check (rows_written >= 0),
  status text not null default 'running' check (status in ('running','ok','capped','failed')),
  error text check (error is null or length(error) <= 2000)
);

-- dbt rebuilds the quarantine as a model; drop the empty M0 placeholder.
drop table if exists dq.price_quarantine;

-- ---------------------------------------------------------------- RLS on every new table
do $$
declare t record;
begin
  for t in
    select n.nspname, c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('app','raw','staging','marts','dq') and c.relkind in ('r','p')
  loop
    execute format('alter table %I.%I enable row level security', t.nspname, t.relname);
    execute format('alter table %I.%I force row level security',  t.nspname, t.relname);
  end loop;
end $$;
