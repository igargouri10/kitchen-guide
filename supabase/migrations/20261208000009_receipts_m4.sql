-- M4: receipts (sign-in, upload, Gemini parse, user confirms, crowd prices).
-- Tables app.receipts / app.receipt_lines already exist (M0, RLS enabled + forced). This migration:
--   * closes the write path: users can no longer insert or update receipts/lines through the
--     Data API (a client could otherwise invent a "confirmed" receipt with any price). Writes go
--     through the server, which uses SECURITY DEFINER functions callable by service_role only.
--   * adds the columns the flow needs (image path, consent timestamp, parsed JSON, ...).
--   * enforces "13 or older" and an allow-listed signup payload on auth.users, server-side.
--   * creates the private receipts bucket (no client policies on storage.objects).

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------- receipts: columns
alter table app.receipts
  add column if not exists store_name text check (store_name is null or length(btrim(store_name)) between 1 and 120),
  add column if not exists store_address text check (store_address is null or length(store_address) <= 200),
  add column if not exists image_path text check (image_path is null or length(image_path) <= 200),
  add column if not exists image_deleted_at timestamptz,
  add column if not exists gemini_consent_at timestamptz,
  add column if not exists parsed jsonb check (parsed is null or length(parsed::text) <= 100000);

-- Duplicate images are rejected across ALL users (one photo cannot count as two independent users).
create unique index if not exists receipts_image_sha256_key on app.receipts (image_sha256);
create index if not exists receipts_image_cleanup_idx on app.receipts (created_at)
  where image_path is not null and image_deleted_at is null;
create index if not exists receipts_user_day_idx on app.receipts (user_id, created_at);

-- ---------------------------------------------------------------- close the client write path
revoke insert, update on app.receipts      from authenticated;
revoke insert, update on app.receipt_lines from authenticated;
drop policy if exists receipts_insert_own      on app.receipts;
drop policy if exists receipts_update_own      on app.receipts;
drop policy if exists receipt_lines_insert_own on app.receipt_lines;
drop policy if exists receipt_lines_update_own on app.receipt_lines;
-- Remaining for users: select own, delete own (policies from M0).
-- The server (service role, bypasses RLS) reads, creates and deletes receipt rows itself.
-- Lines are written only inside app.confirm_receipt, so it gets no direct grant on receipt_lines.
grant select, insert, delete on app.receipts to service_role;

-- ---------------------------------------------------------------- text matching helpers
create or replace function app.norm_receipt_text(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]+', ' ', 'g'));
$$;

create index if not exists receipt_lines_norm_text_idx on app.receipt_lines (app.norm_receipt_text(raw_text))
  where product_id is not null;
create index if not exists dim_product_name_trgm_idx on marts.dim_product
  using gin (lower(name) extensions.gin_trgm_ops);

-- ---------------------------------------------------------------- age check + allow-listed signup
-- Runs inside the auth service's insert, so it cannot be skipped by calling the auth API directly.
create or replace function app.enforce_signup_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.raw_user_meta_data ->> 'age_13_plus', '') <> 'true' then
    raise exception 'age_confirmation_required' using errcode = 'P0001';
  end if;
  -- Allow-list the client-supplied profile data. Roles live in app_metadata/role, never here.
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
    into new.raw_user_meta_data
  from jsonb_each(new.raw_user_meta_data) as e
  where e.key in ('age_13_plus', 'email', 'email_verified', 'phone_verified', 'sub');
  return new;
end;
$$;

revoke all on function app.enforce_signup_rules() from public, anon, authenticated;

drop trigger if exists enforce_signup_rules on auth.users;
create trigger enforce_signup_rules
  before insert on auth.users
  for each row execute function app.enforce_signup_rules();

-- ---------------------------------------------------------------- matching (server only)
-- For each receipt line text: (a) exact alias seen before on confirmed lines, (b) trigram match on
-- product names, else candidates for the LLM guess. Returns [] entries in input order.
create or replace function app.match_receipt_lines(p_texts text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb := '[]'::jsonb;
  n int := coalesce(cardinality(p_texts), 0);
  i int;
  norm text;
  alias_hit record;
  fuzzy_hit record;
  cands jsonb;
begin
  if n = 0 or n > 200 then
    return '[]'::jsonb;
  end if;
  for i in 1..n loop
    norm := app.norm_receipt_text(left(p_texts[i], 200));
    alias_hit := null;
    fuzzy_hit := null;
    if length(norm) < 2 then
      result := result || jsonb_build_array(jsonb_build_object('method', null, 'candidates', '[]'::jsonb));
      continue;
    end if;

    select l.product_id, p.name, count(distinct l.user_id) as n_users
      into alias_hit
    from app.receipt_lines l
    join marts.dim_product p on p.id = l.product_id
    where l.product_id is not null and app.norm_receipt_text(l.raw_text) = norm
    group by l.product_id, p.name
    order by count(distinct l.user_id) desc, count(*) desc
    limit 1;
    if found then
      result := result || jsonb_build_array(jsonb_build_object(
        'method', 'alias', 'product_id', alias_hit.product_id, 'product_name', alias_hit.name,
        'score', 0.95, 'candidates', '[]'::jsonb));
      continue;
    end if;

    select p.id, p.name, extensions.similarity(lower(p.name), norm) as s
      into fuzzy_hit
    from marts.dim_product p
    where extensions.similarity(lower(p.name), norm) >= 0.45
    order by extensions.similarity(lower(p.name), norm) desc, length(p.name)
    limit 1;
    if found then
      result := result || jsonb_build_array(jsonb_build_object(
        'method', 'fuzzy', 'product_id', fuzzy_hit.id, 'product_name', fuzzy_hit.name,
        'score', round(fuzzy_hit.s::numeric, 3), 'candidates', '[]'::jsonb));
      continue;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object('product_id', c.id, 'name', c.name)), '[]'::jsonb)
      into cands
    from (
      select p.id, p.name
      from marts.dim_product p
      where extensions.similarity(lower(p.name), norm) >= 0.1
      order by extensions.similarity(lower(p.name), norm) desc, length(p.name)
      limit 6
    ) c;
    result := result || jsonb_build_array(jsonb_build_object('method', null, 'candidates', cands));
  end loop;
  return result;
end;
$$;

-- Product picker for the confirm screen (signed-in users only).
create or replace function app.product_search(p_query text, p_limit int default 10)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  q text := app.norm_receipt_text(left(coalesce(p_query, ''), 80));
  result jsonb;
begin
  if (select auth.uid()) is null or length(q) < 2 then
    return '[]'::jsonb;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('product_id', s.id, 'name', s.name, 'size', s.size_text)), '[]'::jsonb)
    into result
  from (
    select p.id, p.name, p.size_text
    from marts.dim_product p
    where lower(p.name) like '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or extensions.similarity(lower(p.name), q) >= 0.3
    order by extensions.similarity(lower(p.name), q) desc, length(p.name)
    limit least(greatest(coalesce(p_limit, 10), 1), 25)
  ) s;
  return result;
end;
$$;

-- ---------------------------------------------------------------- confirm (one transaction)
-- p_lines: [{raw_text, qty, unit_price, total, product_id, confidence}]. p_user comes from the
-- verified session on the server, never from the client body.
create or replace function app.confirm_receipt(
  p_user uuid, p_receipt uuid, p_chain text, p_banner text, p_city text, p_state text,
  p_date date, p_lines jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec app.receipts%rowtype;
  chain_key text := left(btrim(lower(coalesce(p_chain, ''))), 40);
  store uuid;
  n int;
begin
  if p_user is null then raise exception 'not_signed_in'; end if;
  if chain_key = '' then raise exception 'store_required'; end if;
  if p_state is null or p_state !~ '^[A-Z]{2}$' then raise exception 'state_required'; end if;
  if p_date is null or p_date > current_date + 1 or p_date < current_date - 90 then
    raise exception 'date_out_of_range';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 100 then
    raise exception 'lines_out_of_range';
  end if;

  select * into rec from app.receipts
  where id = p_receipt and user_id = p_user and status = 'pending'
  for update;
  if not found then raise exception 'receipt_not_pending'; end if;

  select s.id into store from marts.dim_store s
  where s.chain = chain_key and s.state = p_state
    and (nullif(btrim(p_city), '') is null or lower(s.city) = lower(btrim(p_city)))
  order by (s.external_id like 'receipt:%'), s.external_id
  limit 1;
  if store is null then
    insert into marts.dim_store (chain, banner, city, state, external_id)
    values (chain_key, left(nullif(btrim(p_banner), ''), 80), left(nullif(btrim(p_city), ''), 80), p_state,
            'receipt:' || md5(chain_key || '|' || lower(coalesce(btrim(p_city), '')) || '|' || p_state))
    on conflict (chain, external_id) do update set chain = excluded.chain
    returning id into store;
  end if;

  insert into app.receipt_lines (receipt_id, user_id, raw_text, product_id, qty, unit_price, total, confidence)
  select p_receipt, p_user, left(btrim(l.raw_text), 500), l.product_id, l.qty, l.unit_price, l.total,
         least(greatest(coalesce(l.confidence, 0.5), 0), 1)
  from jsonb_to_recordset(p_lines) as l(raw_text text, product_id uuid, qty numeric, unit_price numeric,
                                        total numeric, confidence numeric)
  where l.product_id is not null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'no_matched_lines'; end if;

  update app.receipts
  set status = 'confirmed', store_id = store, purchased_on = p_date,
      store_name = left(nullif(btrim(p_banner), ''), 120), parsed = null
  where id = p_receipt;
  return n;
end;
$$;

-- ---------------------------------------------------------------- image retention (design 3.2 / 7)
create or replace function app.expired_receipt_images(p_limit int default 200)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'image_path', r.image_path)), '[]'::jsonb)
  from (
    select id, image_path from app.receipts
    where image_path is not null and image_deleted_at is null
      and created_at < now() - interval '12 hours'
    order by created_at
    limit least(greatest(coalesce(p_limit, 200), 1), 500)
  ) r;
$$;

create or replace function app.mark_receipt_images_deleted(p_ids uuid[])
returns int
language sql
volatile
security definer
set search_path = ''
as $$
  with u as (
    update app.receipts set image_path = null, image_deleted_at = now()
    where id = any (p_ids) and image_path is not null
    returning 1
  )
  select count(*)::int from u;
$$;

-- Receipts never confirmed within 24 h are discarded (their parsed text is not kept).
create or replace function app.purge_stale_pending_receipts()
returns int
language sql
volatile
security definer
set search_path = ''
as $$
  with d as (
    delete from app.receipts
    where status = 'pending' and image_path is null and created_at < now() - interval '24 hours'
    returning 1
  )
  select count(*)::int from d;
$$;

-- ---------------------------------------------------------------- privileges for the new functions
revoke all on function app.norm_receipt_text(text) from public, anon, authenticated;
revoke all on function app.match_receipt_lines(text[]) from public, anon, authenticated;
revoke all on function app.confirm_receipt(uuid, uuid, text, text, text, text, date, jsonb) from public, anon, authenticated;
revoke all on function app.expired_receipt_images(int) from public, anon, authenticated;
revoke all on function app.mark_receipt_images_deleted(uuid[]) from public, anon, authenticated;
revoke all on function app.purge_stale_pending_receipts() from public, anon, authenticated;
revoke all on function app.product_search(text, int) from public, anon;

grant execute on function app.norm_receipt_text(text) to service_role;
grant execute on function app.match_receipt_lines(text[]) to service_role;
grant execute on function app.confirm_receipt(uuid, uuid, text, text, text, text, date, jsonb) to service_role;
grant execute on function app.expired_receipt_images(int) to service_role;
grant execute on function app.mark_receipt_images_deleted(uuid[]) to service_role;
grant execute on function app.purge_stale_pending_receipts() to service_role;
grant execute on function app.product_search(text, int) to authenticated, service_role;

-- ---------------------------------------------------------------- private bucket
-- No policies on storage.objects for API roles: only the server (service role) reads or writes it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg'];

-- ---------------------------------------------------------------- RLS on every table (idempotent)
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
