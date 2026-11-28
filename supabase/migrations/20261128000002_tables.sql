-- M0 tables. Every table: RLS enabled AND forced. Policies in the next migration.

-- ---------------------------------------------------------------- marts (dbt takes over in M1)
create table marts.dim_ingredient (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) > 0),
  fdc_id bigint
);

create table marts.dim_product (
  id uuid primary key default gen_random_uuid(),
  upc text unique,
  name text not null check (length(btrim(name)) > 0),
  ingredient_id uuid references marts.dim_ingredient(id),
  fdc_id bigint,
  dietary_flags text[] not null default '{}'
);

create table marts.dim_store (
  id uuid primary key default gen_random_uuid(),
  chain text not null,
  banner text,
  city text,
  state char(2) check (state ~ '^[A-Z]{2}$'),
  lat numeric(9,6) check (lat between -90 and 90),
  lon numeric(9,6) check (lon between -180 and 180),
  external_id text
);

-- ---------------------------------------------------------------- raw
create table raw.price_observations (
  id bigint generated always as identity primary key,
  product_id uuid not null references marts.dim_product(id),
  store_id uuid not null references marts.dim_store(id),
  price numeric(10,2) not null check (price > 0 and price < 100000),
  source text not null check (source in ('kroger_api','receipt')),
  confidence numeric(4,3) not null default 1 check (confidence between 0 and 1),
  observed_at timestamptz not null default now()
);
create index on raw.price_observations (product_id, store_id, observed_at desc);

-- ---------------------------------------------------------------- dq
create table dq.price_quarantine (
  id bigint generated always as identity primary key,
  observation_id bigint,
  reason text not null,
  flagged_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- app: reference (public read)
create table app.cuisines (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null
);

create table app.recipes (
  id uuid primary key default gen_random_uuid(),
  cuisine_id uuid not null references app.cuisines(id),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title text not null,
  description text,
  servings int not null default 4 check (servings > 0 and servings <= 100),
  prep_minutes int check (prep_minutes >= 0),
  cook_minutes int check (cook_minutes >= 0),
  created_at timestamptz not null default now()
);
create index on app.recipes (cuisine_id);

create table app.recipe_steps (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references app.recipes(id) on delete cascade,
  step_no int not null check (step_no > 0),
  body text not null check (length(btrim(body)) > 0),
  photo_url text check (photo_url is null or photo_url ~ '^https://'),
  photo_alt text check (photo_alt is null or length(btrim(photo_alt)) > 0),
  yt_video_id text check (yt_video_id is null or yt_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  yt_start_s int not null default 0 check (yt_start_s >= 0),
  unique (recipe_id, step_no),
  -- accessibility: alt text is mandatory whenever a photo exists
  constraint recipe_steps_photo_requires_alt check (photo_url is null or photo_alt is not null)
);

create table app.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references app.recipes(id) on delete cascade,
  ingredient_id uuid not null references marts.dim_ingredient(id),
  qty_base numeric(12,3) not null check (qty_base > 0 and qty_base <= 100000),
  base_unit text not null check (base_unit in ('g','ml','each')),
  unique (recipe_id, ingredient_id)
);
create index on app.recipe_ingredients (ingredient_id);

-- ---------------------------------------------------------------- app: user-owned
create table app.user_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  unit_system text not null default 'metric' check (unit_system in ('metric','us','mixed')),
  diets text[] not null default '{}',
  allergens text[] not null default '{}',
  home_state char(2) check (home_state ~ '^[A-Z]{2}$')
);

create table app.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references marts.dim_product(id),
  label text check (label is null or length(btrim(label)) between 1 and 200),
  qty_base numeric(12,3) not null check (qty_base > 0 and qty_base <= 100000),
  base_unit text not null check (base_unit in ('g','ml','each')),
  expires_on date,
  added_via text not null check (added_via in ('typed','barcode','receipt')),
  created_at timestamptz not null default now(),
  constraint pantry_items_has_identity check (product_id is not null or label is not null)
);
create index on app.pantry_items (user_id);

create table app.receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  store_id uuid references marts.dim_store(id),
  purchased_on date,
  image_sha256 text not null check (image_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending','confirmed','rejected')),
  created_at timestamptz not null default now(),
  unique (user_id, image_sha256),
  unique (id, user_id)
);
create index on app.receipts (user_id);

create table app.receipt_lines (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null,
  user_id uuid not null,
  raw_text text not null check (length(raw_text) <= 500),
  product_id uuid references marts.dim_product(id),
  qty numeric(10,3) not null default 1 check (qty > 0 and qty <= 1000),
  unit_price numeric(10,2) not null check (unit_price > 0 and unit_price < 100000),
  total numeric(10,2) not null check (total > 0 and total < 1000000),
  confidence numeric(4,3) check (confidence between 0 and 1),
  -- a line can only point at a receipt owned by the same user
  foreign key (receipt_id, user_id) references app.receipts(id, user_id) on delete cascade
);
create index on app.receipt_lines (user_id);
create index on app.receipt_lines (receipt_id);

-- ---------------------------------------------------------------- app: kill switch counter (7b)
create table app.api_call_counter (
  provider text not null check (length(btrim(provider)) > 0),
  day date not null,
  calls int not null default 0 check (calls >= 0),
  primary key (provider, day)
);

-- ---------------------------------------------------------------- RLS on EVERY table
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
