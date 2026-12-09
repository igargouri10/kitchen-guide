-- M4 receipts: signup rules, closed client write path, server-only functions, matching,
-- confirm transaction, image retention, private bucket.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- ------------------------------------------------------------ signup: 13+ check and allow-list
select throws_ok(
  $$ insert into auth.users (id, aud, role, email)
     values ('99999999-0000-0000-0000-000000000001','authenticated','authenticated','kid@example.test') $$,
  'P0001', 'age_confirmation_required', 'signup without the 13+ confirmation is refused');

select throws_ok(
  $$ insert into auth.users (id, aud, role, email, raw_user_meta_data)
     values ('99999999-0000-0000-0000-000000000002','authenticated','authenticated','kid2@example.test','{"age_13_plus":"false"}') $$,
  'P0001', 'age_confirmation_required', 'signup with the check set to false is refused');

insert into auth.users (id, aud, role, email, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-0000000000a1','authenticated','authenticated','a1@example.test',
  '{"age_13_plus":"true","role":"admin","is_admin":true,"x":"y"}'),
 ('bbbbbbbb-0000-0000-0000-0000000000b1','authenticated','authenticated','b1@example.test','{"age_13_plus":"true"}');

select is((select raw_user_meta_data from auth.users where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'),
          '{"age_13_plus":"true"}'::jsonb, 'signup payload is allow-listed: role/is_admin/x dropped');
select is((select role from auth.users where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'),
          'authenticated', 'role stays what the server assigned');

-- ------------------------------------------------------------ fixtures
insert into marts.dim_product (id, upc, name, size_text) values
 ('cccccccc-0000-0000-0000-0000000000c1','0000000000101','Zephyr Oat Beverage Gallon','1 gal'),
 ('cccccccc-0000-0000-0000-0000000000c2','0000000000102','Zephyr Quail Eggs Dozen','12 ct');

insert into app.receipts (id, user_id, image_sha256, status, image_path, created_at) values
 ('dddddddd-0000-0000-0000-0000000000d1','aaaaaaaa-0000-0000-0000-0000000000a1', repeat('a',64), 'pending',
  'aaaaaaaa-0000-0000-0000-0000000000a1/d1.jpg', now() - interval '13 hours'),
 ('dddddddd-0000-0000-0000-0000000000d2','bbbbbbbb-0000-0000-0000-0000000000b1', repeat('b',64), 'pending',
  'bbbbbbbb-0000-0000-0000-0000000000b1/d2.jpg', now());

select throws_ok(
  $$ insert into app.receipts (user_id, image_sha256) values ('bbbbbbbb-0000-0000-0000-0000000000b1', repeat('a',64)) $$,
  '23505', null, 'the same image hash is rejected even from a different user');

-- ------------------------------------------------------------ client write path is closed
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-0000000000a1', true);

select throws_ok(
  $$ insert into app.receipts (user_id, image_sha256, status) values ('aaaaaaaa-0000-0000-0000-0000000000a1', repeat('c',64), 'confirmed') $$,
  '42501', null, 'a user cannot insert a receipt through the Data API');
select throws_ok(
  $$ update app.receipts set status = 'confirmed' where id = 'dddddddd-0000-0000-0000-0000000000d1' $$,
  '42501', null, 'a user cannot update a receipt (status is server-controlled)');
select throws_ok(
  $$ insert into app.receipt_lines (receipt_id, user_id, raw_text, qty, unit_price, total)
     values ('dddddddd-0000-0000-0000-0000000000d1','aaaaaaaa-0000-0000-0000-0000000000a1','MILK',1,0.01,0.01) $$,
  '42501', null, 'a user cannot insert receipt lines (prices come only from a confirmed receipt)');
select is((select count(*)::int from app.receipts), 1, 'user A sees only own receipts');
select throws_ok($$ select app.match_receipt_lines(array['milk']) $$, '42501', null, 'user cannot call match_receipt_lines');
select throws_ok($$ select app.expired_receipt_images(10) $$, '42501', null, 'user cannot list expired images');
select throws_ok(
  $$ select app.confirm_receipt('aaaaaaaa-0000-0000-0000-0000000000a1','dddddddd-0000-0000-0000-0000000000d1','kroger','Kroger','Columbus','OH', current_date, '[]'::jsonb) $$,
  '42501', null, 'user cannot call confirm_receipt directly');
select lives_ok($$ select app.product_search('oat', 5) $$, 'signed-in user can search products');
select is(jsonb_array_length(app.product_search('oat beverage', 5)), 1, 'product_search finds the fixture product');

set local role anon;
select throws_ok($$ select * from app.receipts $$, '42501', null, 'anon denied on receipts');
select throws_ok($$ select * from app.receipt_lines $$, '42501', null, 'anon denied on receipt_lines');
select throws_ok($$ select app.product_search('oat', 5) $$, '42501', null, 'anon cannot call product_search');
select throws_ok($$ select app.match_receipt_lines(array['milk']) $$, '42501', null, 'anon cannot call match_receipt_lines');
reset role;

-- ------------------------------------------------------------ server-side confirm (service_role)
set local role service_role;
select throws_ok(
  $$ select app.confirm_receipt('bbbbbbbb-0000-0000-0000-0000000000b1','dddddddd-0000-0000-0000-0000000000d1','kroger','Kroger','Columbus','OH', current_date,
       '[{"raw_text":"MILK","product_id":"cccccccc-0000-0000-0000-0000000000c1","qty":1,"unit_price":3.5,"total":3.5,"confidence":0.9}]'::jsonb) $$,
  'P0001', 'receipt_not_pending', 'cannot confirm another user''s receipt');
select throws_ok(
  $$ select app.confirm_receipt('aaaaaaaa-0000-0000-0000-0000000000a1','dddddddd-0000-0000-0000-0000000000d1','kroger','Kroger','Columbus','Ohio', current_date,
       '[{"raw_text":"MILK","product_id":"cccccccc-0000-0000-0000-0000000000c1","qty":1,"unit_price":3.5,"total":3.5}]'::jsonb) $$,
  'P0001', 'state_required', 'state must be a two-letter code');
select throws_ok(
  $$ select app.confirm_receipt('aaaaaaaa-0000-0000-0000-0000000000a1','dddddddd-0000-0000-0000-0000000000d1','kroger','Kroger','Columbus','OH', current_date,
       '[{"raw_text":"MILK","product_id":null,"qty":1,"unit_price":3.5,"total":3.5}]'::jsonb) $$,
  'P0001', 'no_matched_lines', 'a receipt with no matched line is refused');
select throws_ok(
  $$ select app.confirm_receipt('aaaaaaaa-0000-0000-0000-0000000000a1','dddddddd-0000-0000-0000-0000000000d1','kroger','Kroger','Columbus','OH', current_date,
       '[{"raw_text":"MILK","product_id":"cccccccc-0000-0000-0000-0000000000c1","qty":1,"unit_price":-3.5,"total":3.5}]'::jsonb) $$,
  '23514', null, 'negative price is rejected by the table constraint');
select is(
  app.confirm_receipt('aaaaaaaa-0000-0000-0000-0000000000a1','dddddddd-0000-0000-0000-0000000000d1','Kroger','Kroger','Columbus','OH', current_date,
    '[{"raw_text":"KR WHL MLK GAL","product_id":"cccccccc-0000-0000-0000-0000000000c1","qty":1,"unit_price":3.5,"total":3.5,"confidence":0.7}]'::jsonb),
  1, 'confirm_receipt stores the matched line');
select throws_ok(
  $$ select app.confirm_receipt('aaaaaaaa-0000-0000-0000-0000000000a1','dddddddd-0000-0000-0000-0000000000d1','kroger','Kroger','Columbus','OH', current_date,
       '[{"raw_text":"MILK","product_id":"cccccccc-0000-0000-0000-0000000000c1","qty":1,"unit_price":3.5,"total":3.5}]'::jsonb) $$,
  'P0001', 'receipt_not_pending', 'a receipt cannot be confirmed twice');

-- ------------------------------------------------------------ matching
select is((app.match_receipt_lines(array['KR WHL MLK GAL','   ','zzzzqqq']) -> 0 ->> 'method'), 'alias',
          'a text seen on a confirmed line matches by alias');
select is((app.match_receipt_lines(array['Zephyr Oat Beverage Gallon']) -> 0 ->> 'method'), 'fuzzy', 'a close name matches by trigram');
select is((app.match_receipt_lines(array['zephyr quail eggs']) -> 0 ->> 'product_id'), 'cccccccc-0000-0000-0000-0000000000c2',
          'fuzzy match points at the right product');
select is((app.match_receipt_lines(array['zzzzqqq']) -> 0 ->> 'method'), null, 'garbage text has no match');
reset role;

select is((select count(*)::int from marts.dim_store where chain = 'kroger' and external_id like 'receipt:%' and state = 'OH'), 1,
          'confirm created the store row on first sight');
select is((select status from app.receipts where id = 'dddddddd-0000-0000-0000-0000000000d1'), 'confirmed', 'receipt is confirmed');

-- ------------------------------------------------------------ retention
set local role service_role;
select is(jsonb_array_length(app.expired_receipt_images(10)), 1, 'only the 13-hour-old image is listed as expired');
select is(app.mark_receipt_images_deleted(array['dddddddd-0000-0000-0000-0000000000d1']::uuid[]), 1, 'image marked deleted');
select is(jsonb_array_length(app.expired_receipt_images(10)), 0, 'nothing left to delete');
reset role;
select is((select image_path from app.receipts where id = 'dddddddd-0000-0000-0000-0000000000d1'), null, 'path cleared, hash kept');

-- ------------------------------------------------------------ private bucket, no client policies
select is((select public from storage.buckets where id = 'receipts'), false, 'receipts bucket is private');
select is_empty(
  $$ select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects'
       and (coalesce(qual,'') ilike '%receipts%' or coalesce(with_check,'') ilike '%receipts%') $$,
  'no storage policy opens the receipts bucket to API roles');

-- every remaining policy on the receipt tables is keyed on auth.uid()
select is_empty(
  $$ select policyname from pg_policies where schemaname = 'app' and tablename in ('receipts','receipt_lines')
       and coalesce(qual, with_check) not like '%auth.uid()%' $$,
  'receipt policies are all keyed on auth.uid()');

select * from finish();
rollback;
